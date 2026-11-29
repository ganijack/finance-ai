import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  downloadWhatsAppMedia,
  normalizePhoneNumber,
  sendWhatsAppInteractiveMessage,
  sendWhatsAppMessage,
  sendWhatsAppReplyButtons,
} from "./whatsapp";
import { generateMidtransPayment } from "./midtrans";
import { formatRupiah } from "./mdr";
import { isPrismaUniqueViolation } from "./ai-bridge";
import {
  buildStoreCode,
  getStoreDisplayName,
  matchStoreQuery,
} from "./store-code";
import {
  clearCustomerStoreSession,
  clearPendingProduct,
  getCustomerWaSession,
  MAX_ORDER_QUANTITY,
  MIN_ORDER_QUANTITY,
  parseQuantityInput,
  setActiveCustomerStore,
  setPendingProductForQuantity,
} from "./wa-customer-session";
import { multimodalAIService } from "@/services/ai/multimodal-service";
import { ledgerAndAdvisorService } from "@/services/ai/weekly-advisor";
import {
  answerMerchantFinancialQuestion,
  isFinancialQuestion,
} from "@/services/ai/wa-qa";
import type { ExtractedBookkeepingResult } from "@/types/contracts";

const DRAFT_EXPIRY_MS = 30 * 60 * 1000;

type MerchantWithSettings = Prisma.UserGetPayload<{
  include: { settings: true };
}>;

function formatDraftPreview(
  draft: ExtractedBookkeepingResult,
  pendingId: string
): string {
  const lines: string[] = [];

  if (draft.storeName) {
    lines.push(`Toko/Supplier: *${draft.storeName}*`);
  }
  if (draft.transcript) {
    const snippet =
      draft.transcript.length > 120
        ? `${draft.transcript.slice(0, 117)}...`
        : draft.transcript;
    lines.push(`Transkrip: _"${snippet}"_`);
  }

  lines.push("");
  draft.items.slice(0, 8).forEach((item, idx) => {
    const sign = item.type === "INCOME" ? "+" : "-";
    const tag =
      item.accountingGroup === "COGS"
        ? "HPP"
        : item.accountingGroup === "SALES"
        ? "Penjualan"
        : item.entityType === "PERSONAL"
        ? "Pribadi"
        : "Operasional";
    lines.push(
      `${idx + 1}. *${item.title}* (${item.quantity} ${item.unit})\n   ${sign}${formatRupiah(item.amount)} | ${tag}`
    );
  });

  if (draft.items.length > 8) {
    lines.push(`...dan ${draft.items.length - 8} item lainnya.`);
  }

  lines.push("");
  lines.push(`*Total: ${formatRupiah(draft.grandTotal)}*`);
  lines.push(
    `Akurasi AI: ${Math.round(draft.overallConfidence * 100)}% | Ref: #${pendingId.slice(-6)}`
  );
  lines.push("\nPeriksa data di atas sebelum disimpan ke pembukuan:");

  return lines.join("\n");
}

async function sendDraftApprovalCard(
  to: string,
  draft: ExtractedBookkeepingResult,
  pendingId: string
) {
  const headerMap: Record<ExtractedBookkeepingResult["channel"], string> = {
    WA_RECEIPT: "Preview Struk Belanja",
    WA_VOICE: "Preview Catatan Suara",
    WA_TEXT: "Preview Catatan Transaksi",
  };

  return sendWhatsAppReplyButtons(
    to,
    formatDraftPreview(draft, pendingId),
    [
      { id: `APPROVE_TX_${pendingId}`, title: "Konfirmasi & Simpan" },
      { id: `EDIT_TX_${pendingId}`, title: "Edit Data" },
      { id: `CANCEL_TX_${pendingId}`, title: "Batal" },
    ],
    headerMap[draft.channel],
    "Human-in-the-Loop FinanceAI"
  );
}

function parseAmountToken(raw: string): number {
  const cleaned = raw.toLowerCase().replace(/\s+/g, "");
  if (cleaned.endsWith("k") || cleaned.endsWith("rb")) {
    const num = parseFloat(cleaned.replace(/(k|rb)$/i, "").replace(",", "."));
    return Number.isFinite(num) ? Math.round(num * 1000) : 0;
  }
  const digitsOnly = cleaned.replace(/[.,]/g, "");
  const parsed = parseInt(digitsOnly, 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

async function handleMerchantApprove(
  merchant: MerchantWithSettings,
  pendingId: string,
  from: string
) {
  const pending = await prisma.pendingTransaction.findUnique({
    where: { id: pendingId },
  });

  if (!pending || pending.userId !== merchant.id) {
    return sendWhatsAppMessage(from, "Draft transaksi tidak ditemukan.");
  }

  if (pending.status === "APPROVED") {
    return sendWhatsAppMessage(
      from,
      `Draft #${pendingId.slice(-6)} sudah tersimpan sebelumnya.`
    );
  }

  if (pending.status === "REJECTED" || pending.status === "EXPIRED") {
    return sendWhatsAppMessage(
      from,
      "Draft ini sudah dibatalkan atau kedaluwarsa. Silakan kirim ulang."
    );
  }

  const draft = pending.parsedPayload as unknown as ExtractedBookkeepingResult;
  if (!draft?.items?.length) {
    return sendWhatsAppMessage(from, "Draft kosong, tidak ada item disimpan.");
  }

  const savedReceiptId = await prisma.$transaction(async (tx) => {
    const updated = await tx.pendingTransaction.updateMany({
      where: {
        id: pendingId,
        status: { in: ["PENDING_APPROVAL", "EDITING"] },
      },
      data: { status: "APPROVED" },
    });

    if (updated.count === 0) {
      return null;
    }

    let receiptId: string | null = null;
    if (pending.inputChannel === "WA_RECEIPT") {
      const receipt = await tx.receipt.create({
        data: {
          userId: merchant.id,
          store: draft.storeName || "Supplier",
          date: new Date(draft.items[0]?.date || Date.now()),
          total: draft.grandTotal,
          status: "PROCESSED",
        },
      });
      receiptId = receipt.id;
    }

    await tx.expense.createMany({
      data: draft.items.map((item) => ({
        userId: merchant.id,
        title: item.title,
        amount: item.amount,
        currency: merchant.settings?.currency || "IDR",
        category: item.category,
        date: new Date(item.date),
        notes: item.notes || (draft.storeName ? `Toko: ${draft.storeName}` : null),
        receiptId,
        source: pending.inputChannel,
        type: item.type,
        entityType: item.entityType,
        accountingGroup: item.accountingGroup,
        quantity: item.quantity,
        unit: item.unit,
        unitPrice: item.unitPrice,
      })),
    });

    return receiptId ?? "COMMITTED";
  });

  if (!savedReceiptId) {
    return sendWhatsAppMessage(
      from,
      `Draft #${pendingId.slice(-6)} sudah diproses sebelumnya.`
    );
  }

  const cogsAlerts = await multimodalAIService.checkAndRecordCogsHikes(
    merchant.id,
    draft.items,
    draft.storeName,
    savedReceiptId === "COMMITTED" ? undefined : savedReceiptId
  );

  await sendWhatsAppMessage(
    from,
    `✅ *Tersimpan ke pembukuan!*\n${draft.items.length} transaksi senilai *${formatRupiah(draft.grandTotal)}* berhasil dicatat (Ref #${pendingId.slice(-6)}).`
  );

  for (const alert of cogsAlerts) {
    await sendWhatsAppMessage(from, alert.alertMessage);
  }

  return true;
}

async function handleMerchantSummaryCommand(
  merchant: MerchantWithSettings,
  from: string
) {
  const endDate = new Date();
  const startDate = new Date(endDate.getTime() - 7 * 24 * 60 * 60 * 1000);
  const stmt = await ledgerAndAdvisorService.getDeterministicStatement({
    userId: merchant.id,
    startDate,
    endDate,
    entityType: "BUSINESS",
  });

  const shopName = merchant.businessName || merchant.name || "Usaha Anda";

  const summaryMsg = [
    `📊 *Ringkasan 7 Hari Terakhir - ${shopName}*`,
    `(Kalkulasi Deterministik FinanceAI)`,
    "",
    `• Penjualan Kotor: ${formatRupiah(stmt.grossSales)}`,
    `• Potongan MDR Gateway: -${formatRupiah(stmt.totalMdrFees)}`,
    `• *Penjualan Bersih (Bank): ${formatRupiah(stmt.netSales)}*`,
    `• Pemasukan Lainnya: ${formatRupiah(stmt.otherIncome)}`,
    `• HPP / Bahan Baku: -${formatRupiah(stmt.totalCogs)}`,
    `• Laba Kotor: ${formatRupiah(stmt.grossProfit)} (${stmt.grossMarginPercent.toFixed(1)}%)`,
    `• Biaya Operasional: -${formatRupiah(stmt.operationalExpenses)}`,
    "",
    `💰 *Laba Bersih: ${formatRupiah(stmt.netProfit)}*`,
    `Total tercatat: ${stmt.transactionCount} transaksi bisnis.`,
    "",
    `Ketik *advisor* untuk mendapatkan ringkasan & saran AI mingguan.`,
  ].join("\n");

  return sendWhatsAppMessage(from, summaryMsg);
}

async function handleMerchantWeeklyAdvisorCommand(
  merchant: MerchantWithSettings,
  from: string
) {
  await sendWhatsAppMessage(
    from,
    "🧠 Sedang menyusun analisis mingguan deterministik + saran AI..."
  );
  try {
    const report = await ledgerAndAdvisorService.generateWeeklyAdvisorReport(
      merchant.id
    );
    return sendWhatsAppMessage(from, report.aiSummaryMarkdown);
  } catch (error) {
    console.error("Failed generating weekly advisor report:", error);
    return sendWhatsAppMessage(
      from,
      "Maaf, gagal menyusun laporan advisor mingguan saat ini. Ketik *laporan* untuk ringkasan cepat."
    );
  }
}

async function handleMerchantBillingCommand(
  merchant: MerchantWithSettings,
  from: string,
  targetRawPhone: string,
  amountToken: string,
  description: string
) {
  const customerPhone = normalizePhoneNumber(targetRawPhone);
  const amount = parseAmountToken(amountToken);
  const cleanDesc = description.trim();

  if (customerPhone.length < 10 || amount < 1000) {
    return sendWhatsAppMessage(
      from,
      `Format tagihan tidak valid.\nGunakan: *tagih 08123456789 50000 Kopi Susu 2* (minimal Rp 1.000).`
    );
  }

  const order = await prisma.order.create({
    data: {
      userId: merchant.id,
      customerPhone,
      customerName: cleanDesc.slice(0, 60),
      totalAmount: amount,
      status: "PENDING",
    },
  });

  const paymentLink = await generateMidtransPayment(
    order.id,
    amount,
    { first_name: "Pelanggan", phone: customerPhone },
    [
      {
        id: `INV-${order.id.slice(-6)}`,
        price: amount,
        quantity: 1,
        name: cleanDesc,
      },
    ]
  );

  if (!paymentLink) {
    await prisma.order.update({
      where: { id: order.id },
      data: { status: "CANCELED" },
    });
    return sendWhatsAppMessage(
      from,
      "Maaf, gagal membuat link pembayaran Midtrans. Periksa konfigurasi Midtrans."
    );
  }

  await prisma.order.update({
    where: { id: order.id },
    data: { paymentLink },
  });

  const shopName = merchant.businessName || merchant.name || "FinanceAI Store";
  const expiredAt = new Date(Date.now() + 30 * 60 * 1000);
  const expiredTime = expiredAt.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  });

  const customerSent = await sendWhatsAppMessage(
    customerPhone,
    `🧾 *Tagihan Pembayaran - ${shopName}*\nKode: #${order.id.slice(-8)}\nItem: *${cleanDesc}*\nTotal: *${formatRupiah(amount)}*\n\nBayar instan via QRIS, Virtual Account, atau E-Wallet:\n${paymentLink}\n\n⏰ Berlaku sampai *${expiredTime} WIB (30 menit)*. Konfirmasi lunas dikirim otomatis.`
  );

  return sendWhatsAppMessage(
    from,
    `✅ *Tagihan berhasil dibuat (#${order.id.slice(-8)})*\nPelanggan: +${customerPhone} (${customerSent ? "terkirim ke WA" : "kirim manual link di bawah"})\nItem: ${cleanDesc}\nTotal: ${formatRupiah(amount)}\nLink: ${paymentLink}`
  );
}

async function handleMerchantMessage(
  merchant: MerchantWithSettings,
  messageData: any,
  from: string
) {
  const type = messageData.type;
  const waMessageId: string | undefined = messageData.id;

  // 1. Interactive Reply Buttons (HITL Approve / Edit / Cancel)
  if (type === "interactive" && messageData.interactive?.type === "button_reply") {
    const buttonId: string = messageData.interactive.button_reply.id || "";

    if (buttonId.startsWith("APPROVE_TX_")) {
      const pendingId = buttonId.replace("APPROVE_TX_", "");
      return handleMerchantApprove(merchant, pendingId, from);
    }

    if (buttonId.startsWith("EDIT_TX_")) {
      const pendingId = buttonId.replace("EDIT_TX_", "");
      const updated = await prisma.pendingTransaction.updateMany({
        where: {
          id: pendingId,
          userId: merchant.id,
          status: { in: ["PENDING_APPROVAL", "EDITING"] },
        },
        data: {
          status: "EDITING",
          expiresAt: new Date(Date.now() + DRAFT_EXPIRY_MS),
        },
      });

      if (updated.count === 0) {
        return sendWhatsAppMessage(
          from,
          "Draft sudah tidak aktif atau sudah tersimpan."
        );
      }

      return sendWhatsAppMessage(
        from,
        `✏️ *Mode Edit Aktif (Ref #${pendingId.slice(-6)})*\nKetik koreksi Anda, contoh:\n• "ubah harga minyak jadi 32000"\n• "hapus item 2"\n• "ubah jadi pengeluaran pribadi"`
      );
    }

    if (buttonId.startsWith("CANCEL_TX_")) {
      const pendingId = buttonId.replace("CANCEL_TX_", "");
      await prisma.pendingTransaction.updateMany({
        where: { id: pendingId, userId: merchant.id },
        data: { status: "REJECTED" },
      });
      return sendWhatsAppMessage(
        from,
        `❌ Draft #${pendingId.slice(-6)} dibatalkan dan tidak dicatat.`
      );
    }
  }

  // 2. Text messages from Merchant
  if (type === "text") {
    const body = String(messageData.text?.body || "").trim();
    if (!body) return false;

    const lower = body.toLowerCase();

    if (["menu", "help", "bantuan", "halo", "hi"].includes(lower)) {
      return sendWhatsAppMessage(
        from,
        [
          `👋 *Asisten Pembukuan FinanceAI*`,
          "",
          `Kirim langsung di chat ini:`,
          `1. 📷 *Foto Struk* -> ekstrak otomatis per item + cek kenaikan HPP`,
          `2. 🎤 *Voice Note* -> catat transaksi tanpa ketik`,
          `3. 💬 *Chat Santai* -> misal: _"Beli minyak 2L 36rb, laku kopi 5 gelas 75rb"_`,
          `4. 🧾 *Buat Tagihan QRIS/VA* -> ketik: _tagih 0812xxx 50000 Kopi 2_`,
          `5. 📊 *Laporan 7 Hari* -> ketik: _laporan_ atau _advisor_`,
          `6. ❓ *Tanya Keuangan* -> misal: _"Berapa pengeluaran saya hari ini?"_`,
        ].join("\n")
      );
    }

    if (["advisor", "saran", "laporan minggu ini"].includes(lower)) {
      return handleMerchantWeeklyAdvisorCommand(merchant, from);
    }

    if (["laporan", "ringkasan", "saldo", "report"].includes(lower)) {
      return handleMerchantSummaryCommand(merchant, from);
    }

    const billMatch = body.match(
      /^tagih\s+(\+?\d[\d\s-]{8,16})\s+(\d+(?:[.,]\d+)?(?:k|rb)?)\s+(.+)$/i
    );
    if (billMatch) {
      return handleMerchantBillingCommand(
        merchant,
        from,
        billMatch[1],
        billMatch[2],
        billMatch[3]
      );
    }

    // Check if Merchant currently has an active EDITING draft
    const editingDraft = await prisma.pendingTransaction.findFirst({
      where: {
        userId: merchant.id,
        status: "EDITING",
        expiresAt: { gt: new Date() },
      },
      orderBy: { updatedAt: "desc" },
    });

    if (editingDraft) {
      try {
        const currentDraft =
          editingDraft.parsedPayload as unknown as ExtractedBookkeepingResult;
        const revised = await multimodalAIService.applyMerchantEditInstruction(
          currentDraft,
          body
        );

        await prisma.pendingTransaction.update({
          where: { id: editingDraft.id },
          data: {
            parsedPayload: revised as unknown as Prisma.InputJsonValue,
            status: "PENDING_APPROVAL",
            confidence: revised.overallConfidence,
            expiresAt: new Date(Date.now() + DRAFT_EXPIRY_MS),
          },
        });

        return sendDraftApprovalCard(from, revised, editingDraft.id);
      } catch (error) {
        console.error("Failed to apply merchant edit:", error);
        return sendWhatsAppMessage(
          from,
          "Maaf, gagal memproses koreksi. Coba tulis instruksi lebih singkat atau klik Batal."
        );
      }
    }

    // Conversational Financial Q&A (deterministic totals + Gemini response)
    if (isFinancialQuestion(body)) {
      try {
        const answer = await answerMerchantFinancialQuestion({
          userId: merchant.id,
          businessName: merchant.businessName || merchant.name,
          question: body,
          timezone: merchant.settings?.timezone,
        });
        return sendWhatsAppMessage(from, answer);
      } catch (error) {
        console.error("Financial Q&A failed:", error);
        return sendWhatsAppMessage(
          from,
          "Maaf, gagal mengambil ringkasan keuangan saat ini. Ketik *laporan* untuk ringkasan 7 hari."
        );
      }
    }

    // Casual chat bookkeeping -> Gemini extraction -> HITL Preview
    try {
      const extracted = await multimodalAIService.parseCasualChat(body);
      if (extracted.items.length === 0) {
        const fallbackAnswer = await answerMerchantFinancialQuestion({
          userId: merchant.id,
          businessName: merchant.businessName || merchant.name,
          question: body,
          timezone: merchant.settings?.timezone,
        });
        return sendWhatsAppMessage(from, fallbackAnswer);
      }

      const pending = await prisma.pendingTransaction.create({
        data: {
          userId: merchant.id,
          merchantPhone: from,
          inputChannel: "WA_TEXT",
          rawInput: body,
          waMessageId: waMessageId || null,
          parsedPayload: extracted as unknown as Prisma.InputJsonValue,
          status: "PENDING_APPROVAL",
          confidence: extracted.overallConfidence,
          expiresAt: new Date(Date.now() + DRAFT_EXPIRY_MS),
        },
      });

      return sendDraftApprovalCard(from, extracted, pending.id);
    } catch (error) {
      console.error("Casual chat parse failed:", error);
      return sendWhatsAppMessage(
        from,
        "Maaf, terjadi kendala saat membaca pesan Anda. Silakan coba lagi."
      );
    }
  }

  // 3. Receipt Image from Merchant
  if (type === "image" && messageData.image?.id) {
    await sendWhatsAppMessage(from, "📷 Struk diterima, sedang diproses AI...");
    const media = await downloadWhatsAppMedia(messageData.image.id);
    if (!media) {
      return sendWhatsAppMessage(
        from,
        "Maaf, gagal mengunduh gambar struk dari WhatsApp. Coba kirim ulang."
      );
    }

    try {
      const extracted = await multimodalAIService.parseReceiptBuffer(
        media.base64,
        media.mimeType
      );
      if (extracted.items.length === 0) {
        return sendWhatsAppMessage(
          from,
          "Struk tidak terbaca dengan jelas. Mohon foto ulang di pencahayaan terang."
        );
      }

      const pending = await prisma.pendingTransaction.create({
        data: {
          userId: merchant.id,
          merchantPhone: from,
          inputChannel: "WA_RECEIPT",
          rawInput: messageData.image.caption || `media:${messageData.image.id}`,
          waMessageId: waMessageId || null,
          parsedPayload: extracted as unknown as Prisma.InputJsonValue,
          status: "PENDING_APPROVAL",
          confidence: extracted.overallConfidence,
          expiresAt: new Date(Date.now() + DRAFT_EXPIRY_MS),
        },
      });

      return sendDraftApprovalCard(from, extracted, pending.id);
    } catch (error) {
      console.error("Receipt extraction failed:", error);
      return sendWhatsAppMessage(
        from,
        "Maaf, gagal mengekstrak struk. Pastikan foto tidak terlalu buram."
      );
    }
  }

  // 4. Voice Note Audio from Merchant
  if (type === "audio" && messageData.audio?.id) {
    await sendWhatsAppMessage(
      from,
      "🎤 Voice note diterima, sedang ditranskripsi AI..."
    );
    const media = await downloadWhatsAppMedia(messageData.audio.id);
    if (!media) {
      return sendWhatsAppMessage(
        from,
        "Maaf, gagal mengunduh voice note dari WhatsApp. Coba kirim ulang."
      );
    }

    try {
      const extracted = await multimodalAIService.parseVoiceNoteBuffer(
        media.base64,
        media.mimeType
      );
      if (extracted.items.length === 0) {
        return sendWhatsAppMessage(
          from,
          "Tidak ada transaksi yang terdeteksi dari voice note tersebut. Coba sebutkan nama barang dan nominalnya."
        );
      }

      const pending = await prisma.pendingTransaction.create({
        data: {
          userId: merchant.id,
          merchantPhone: from,
          inputChannel: "WA_VOICE",
          rawInput: extracted.transcript || `audio:${messageData.audio.id}`,
          waMessageId: waMessageId || null,
          parsedPayload: extracted as unknown as Prisma.InputJsonValue,
          status: "PENDING_APPROVAL",
          confidence: extracted.overallConfidence,
          expiresAt: new Date(Date.now() + DRAFT_EXPIRY_MS),
        },
      });

      return sendDraftApprovalCard(from, extracted, pending.id);
    } catch (error) {
      console.error("Voice note extraction failed:", error);
      return sendWhatsAppMessage(
        from,
        "Maaf, gagal memproses voice note. Pastikan suara terdengar jelas."
      );
    }
  }

  return sendWhatsAppMessage(
    from,
    "Format pesan belum didukung. Kirim foto struk, voice note, atau teks catatan transaksi."
  );
}

type ActiveMerchantWithProducts = Prisma.UserGetPayload<{
  include: {
    products: true;
    _count: { select: { products: true } };
  };
}>;

async function sendMerchantCatalog(
  to: string,
  merchant: {
    id: string;
    username?: string | null;
    businessName?: string | null;
    name?: string | null;
    products: { id: string; name: string; price: number; description: string | null }[];
  }
) {
  const shopName = getStoreDisplayName(merchant);
  if (!merchant.products.length) {
    return sendWhatsAppMessage(
      to,
      `Maaf, *${shopName}* belum memiliki produk aktif saat ini.`
    );
  }

  const rows = merchant.products.slice(0, 10).map((p) => ({
    id: `ORDER_PRODUCT_${p.id}`,
    title: p.name.slice(0, 24),
    description: p.description
      ? `${formatRupiah(p.price)} - ${p.description}`.slice(0, 72)
      : formatRupiah(p.price),
  }));

  return sendWhatsAppInteractiveMessage(
    to,
    `Halo! Selamat datang di *${shopName}*.\nSilakan pilih menu di bawah ini untuk memesan:`,
    "Pilih Menu",
    [{ title: `Menu ${shopName}`.slice(0, 24), rows }],
    shopName
  );
}

async function sendStoreSelector(
  to: string,
  merchants: ActiveMerchantWithProducts[],
  introText?: string
) {
  const rows = merchants.slice(0, 10).map((m) => {
    const shopName = getStoreDisplayName(m);
    const code = buildStoreCode(m);
    const count = m._count.products;
    return {
      id: `SELECT_STORE_${m.id}`,
      title: shopName.slice(0, 24),
      description: `${count} produk aktif | TOKO ${code}`.slice(0, 72),
    };
  });

  const body =
    introText ||
    "Halo! Selamat datang di *FinanceAI Marketplace*.\nSilakan pilih toko yang ingin Anda kunjungi di bawah ini:";

  return sendWhatsAppInteractiveMessage(
    to,
    body,
    "Pilih Toko",
    [{ title: "Toko Tersedia", rows }],
    "Pilih Toko UMKM"
  );
}

type CustomerOrderProduct = Prisma.ProductGetPayload<{
  include: { user: true };
}>;

const SWITCH_STORE_COMMANDS = new Set([
  "ganti toko",
  "daftar toko",
  "list toko",
  "semua toko",
  "pilih toko",
]);

const CONFIRM_ORDER_COMMANDS = new Set([
  "bayar",
  "lanjut",
  "pesan",
  "checkout",
  "konfirmasi",
  "ok",
  "oke",
  "ya",
]);

async function sendQuantityStepperCard(
  to: string,
  product: CustomerOrderProduct,
  quantity: number,
  note?: string
) {
  const shopName = getStoreDisplayName(product.user);
  const unitPrice = Math.round(product.price);
  const totalAmount = unitPrice * quantity;

  const lines = [
    `Toko: *${shopName}*`,
    `Harga satuan: ${formatRupiah(unitPrice)}`,
    `Jumlah: *${quantity}x*`,
    `Total: *${formatRupiah(totalAmount)}*`,
  ];

  if (note) {
    lines.push("", `_${note}_`);
  }

  lines.push(
    "",
    `Atur jumlah dengan tombol *- 1* / *+ 1*, ketik angka manual (misal: *5*), atau tekan *Bayar (${quantity}x)*.`
  );

  return sendWhatsAppReplyButtons(
    to,
    lines.join("\n"),
    [
      { id: `QTY_DEC_${product.id}_${quantity}`, title: "- 1" },
      { id: `QTY_INC_${product.id}_${quantity}`, title: "+ 1" },
      { id: `QTY_PAY_${product.id}_${quantity}`, title: `Bayar (${quantity}x)` },
    ],
    product.name.slice(0, 60),
    `Ketik "batal" untuk kembali ke menu`
  );
}

async function createCustomerProductOrder(
  from: string,
  product: CustomerOrderProduct,
  quantity: number
) {
  const shopName = getStoreDisplayName(product.user);
  const unitPrice = Math.round(product.price);
  const totalAmount = unitPrice * quantity;

  // Always bind Order.userId to the product's actual merchant owner
  const order = await prisma.order.create({
    data: {
      userId: product.userId,
      customerPhone: from,
      totalAmount,
      status: "PENDING",
      items: {
        create: [
          {
            productId: product.id,
            quantity,
            price: unitPrice,
          },
        ],
      },
    },
  });

  const paymentLink = await generateMidtransPayment(
    order.id,
    totalAmount,
    { first_name: "Customer", phone: from },
    [
      {
        id: product.id,
        price: unitPrice,
        quantity,
        name: product.name,
      },
    ]
  );

  if (!paymentLink) {
    await prisma.order.update({
      where: { id: order.id },
      data: { status: "CANCELED" },
    });
    return sendWhatsAppMessage(
      from,
      "Maaf, terjadi kesalahan saat membuat link pembayaran."
    );
  }

  await prisma.order.update({
    where: { id: order.id },
    data: { paymentLink },
  });

  // Clear pending quantity while keeping the 1-hour sticky store session active
  await clearPendingProduct(from, product.userId);

  const expiredAt = new Date(Date.now() + 30 * 60 * 1000);
  const expiredTime = expiredAt.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  });

  return sendWhatsAppMessage(
    from,
    [
      `Pesanan *${product.name}* x${quantity} di *${shopName}* berhasil dibuat (#${order.id.slice(-8)}).`,
      `Harga satuan: ${formatRupiah(unitPrice)}`,
      `Jumlah: *${quantity}x*`,
      `Total: *${formatRupiah(totalAmount)}*`,
      "",
      `Selesaikan pembayaran via QRIS, Virtual Account, atau E-Wallet:`,
      paymentLink,
      "",
      `⏰ *Batas waktu pembayaran: ${expiredTime} WIB (30 menit)*`,
      `Pesanan otomatis dibatalkan jika melewati batas waktu.`,
    ].join("\n")
  );
}

async function handleCustomerMessage(from: string, messageData: any) {
  const type = messageData.type;

  if (type === "text") {
    const body = String(messageData.text?.body || "").trim();
    const lower = body.toLowerCase();

    const activeMerchants = await prisma.user.findMany({
      where: { products: { some: { active: true } } },
      include: {
        products: {
          where: { active: true },
          take: 10,
          orderBy: { createdAt: "desc" },
        },
        _count: {
          select: {
            products: { where: { active: true } },
          },
        },
      },
      orderBy: { createdAt: "asc" },
      take: 100,
    });

    if (activeMerchants.length === 0) {
      return sendWhatsAppMessage(
        from,
        "Maaf, belum ada toko dengan produk aktif saat ini."
      );
    }

    // 1. Direct store deep link: `https://wa.me/6285182694673?text=TOKO%20<code>`
    const storeMatch = body.match(/^\/?toko\s+(.+)$/i);
    if (storeMatch) {
      const query = storeMatch[1].trim();
      const matchedMerchant = matchStoreQuery(activeMerchants, query);

      if (matchedMerchant) {
        await setActiveCustomerStore(from, matchedMerchant.id);
        return sendMerchantCatalog(from, matchedMerchant);
      }

      if (activeMerchants.length === 1) {
        await setActiveCustomerStore(from, activeMerchants[0].id);
        return sendMerchantCatalog(from, activeMerchants[0]);
      }

      return sendStoreSelector(
        from,
        activeMerchants,
        `Toko *"${query}"* tidak ditemukan. Silakan pilih toko yang tersedia di bawah ini:`
      );
    }

    // 2. Explicit command to leave current store and browse all stores
    if (SWITCH_STORE_COMMANDS.has(lower)) {
      await clearCustomerStoreSession(from);
      if (activeMerchants.length === 1) {
        await setActiveCustomerStore(from, activeMerchants[0].id);
        return sendMerchantCatalog(from, activeMerchants[0]);
      }
      return sendStoreSelector(from, activeMerchants);
    }

    const session = await getCustomerWaSession(from);

    // 3. Pending quantity reply / manual integer input after customer picked a product
    if (session?.pendingProductId) {
      if (lower === "batal" || lower === "cancel") {
        await clearPendingProduct(from, session.merchantId);
        const stickyMerchant = activeMerchants.find(
          (m) => m.id === session.merchantId
        );
        if (stickyMerchant) {
          return sendMerchantCatalog(from, stickyMerchant);
        }
      } else if (CONFIRM_ORDER_COMMANDS.has(lower)) {
        const product = await prisma.product.findUnique({
          where: { id: session.pendingProductId },
          include: { user: true },
        });

        if (!product || !product.active) {
          await clearPendingProduct(from, session.merchantId);
          return sendWhatsAppMessage(
            from,
            "Maaf, produk tidak ditemukan atau sudah tidak tersedia."
          );
        }

        const currentQty = session.pendingQuantity ?? MIN_ORDER_QUANTITY;
        return createCustomerProductOrder(from, product, currentQty);
      } else {
        const qtyInput = parseQuantityInput(body);
        if (qtyInput.matched) {
          if (qtyInput.quantity === null) {
            return sendWhatsAppMessage(
              from,
              `Jumlah pesanan harus antara ${MIN_ORDER_QUANTITY} sampai ${MAX_ORDER_QUANTITY}. Silakan ketik angka yang valid atau ketik *batal* untuk kembali ke menu.`
            );
          }

          const product = await prisma.product.findUnique({
            where: { id: session.pendingProductId },
            include: { user: true },
          });

          if (!product || !product.active) {
            await clearPendingProduct(from, session.merchantId);
            return sendWhatsAppMessage(
              from,
              "Maaf, produk tidak ditemukan atau sudah tidak tersedia."
            );
          }

          await setPendingProductForQuantity(
            from,
            product.userId,
            product.id,
            qtyInput.quantity
          );
          return sendQuantityStepperCard(from, product, qtyInput.quantity);
        }

        // Non-numeric message (e.g. "beli", "menu", etc.) exits pending qty mode and falls through to sticky store menu
        await clearPendingProduct(from, session.merchantId);
      }
    }

    // 4. Active 1-hour sticky store session -> always reopen this store's menu on any text ("beli", etc.)
    if (session?.merchantId) {
      const stickyMerchant = activeMerchants.find(
        (m) => m.id === session.merchantId
      );
      if (stickyMerchant) {
        return sendMerchantCatalog(from, stickyMerchant);
      }
    }

    // 5. Only 1 active merchant -> jump straight to catalog without extra tap
    if (activeMerchants.length === 1) {
      await setActiveCustomerStore(from, activeMerchants[0].id);
      return sendMerchantCatalog(from, activeMerchants[0]);
    }

    // 6. Multiple active merchants & no active store session -> show interactive store picker
    return sendStoreSelector(from, activeMerchants);
  }

  if (
    type === "interactive" &&
    messageData.interactive?.type === "button_reply"
  ) {
    const buttonId: string = messageData.interactive.button_reply.id || "";

    const qtyBtnMatch = buttonId.match(/^QTY_(INC|DEC|PAY)_(.+)_(\d+)$/);
    if (qtyBtnMatch) {
      const action = qtyBtnMatch[1] as "INC" | "DEC" | "PAY";
      const productId = qtyBtnMatch[2];
      const buttonQty = Number.parseInt(qtyBtnMatch[3], 10);

      const product = await prisma.product.findUnique({
        where: { id: productId },
        include: { user: true },
      });

      if (!product || !product.active) {
        await clearPendingProduct(from);
        return sendWhatsAppMessage(
          from,
          "Maaf, produk tidak ditemukan atau sudah tidak tersedia."
        );
      }

      if (action === "PAY") {
        const finalQty =
          Number.isInteger(buttonQty) &&
          buttonQty >= MIN_ORDER_QUANTITY &&
          buttonQty <= MAX_ORDER_QUANTITY
            ? buttonQty
            : MIN_ORDER_QUANTITY;
        return createCustomerProductOrder(from, product, finalQty);
      }

      const session = await getCustomerWaSession(from);
      const baseQty =
        session?.pendingProductId === product.id && session.pendingQuantity
          ? session.pendingQuantity
          : Number.isInteger(buttonQty) && buttonQty >= MIN_ORDER_QUANTITY
          ? buttonQty
          : MIN_ORDER_QUANTITY;

      if (action === "INC") {
        const nextQty = Math.min(MAX_ORDER_QUANTITY, baseQty + 1);
        const note =
          baseQty >= MAX_ORDER_QUANTITY
            ? `Jumlah maksimal ${MAX_ORDER_QUANTITY}x.`
            : undefined;
        await setPendingProductForQuantity(
          from,
          product.userId,
          product.id,
          nextQty
        );
        return sendQuantityStepperCard(from, product, nextQty, note);
      }

      // action === "DEC"
      if (baseQty <= MIN_ORDER_QUANTITY) {
        await setPendingProductForQuantity(
          from,
          product.userId,
          product.id,
          MIN_ORDER_QUANTITY
        );
        return sendQuantityStepperCard(
          from,
          product,
          MIN_ORDER_QUANTITY,
          "Jumlah minimal adalah 1x. Ketik batal untuk kembali ke menu."
        );
      }

      const nextQty = baseQty - 1;
      await setPendingProductForQuantity(
        from,
        product.userId,
        product.id,
        nextQty
      );
      return sendQuantityStepperCard(from, product, nextQty);
    }
  }

  if (
    type === "interactive" &&
    messageData.interactive?.type === "list_reply"
  ) {
    const selectedId: string = messageData.interactive.list_reply.id || "";

    if (selectedId.startsWith("SELECT_STORE_")) {
      const merchantId = selectedId.replace("SELECT_STORE_", "");
      const merchant = await prisma.user.findUnique({
        where: { id: merchantId },
        include: {
          products: {
            where: { active: true },
            take: 10,
            orderBy: { createdAt: "desc" },
          },
        },
      });

      if (!merchant || merchant.products.length === 0) {
        return sendWhatsAppMessage(
          from,
          "Maaf, toko tersebut sedang tidak memiliki produk aktif. Ketik *ganti toko* untuk memilih toko lain."
        );
      }

      await setActiveCustomerStore(from, merchant.id);
      return sendMerchantCatalog(from, merchant);
    }

    if (selectedId.startsWith("BACK_TO_MENU_")) {
      const merchantId = selectedId.replace("BACK_TO_MENU_", "");
      await clearPendingProduct(from, merchantId);

      const merchant = await prisma.user.findUnique({
        where: { id: merchantId },
        include: {
          products: {
            where: { active: true },
            take: 10,
            orderBy: { createdAt: "desc" },
          },
        },
      });

      if (!merchant || merchant.products.length === 0) {
        return sendWhatsAppMessage(
          from,
          "Maaf, toko tersebut sedang tidak memiliki produk aktif. Ketik *ganti toko* untuk memilih toko lain."
        );
      }

      return sendMerchantCatalog(from, merchant);
    }

    if (selectedId.startsWith("ORDER_PRODUCT_")) {
      const productId = selectedId.replace("ORDER_PRODUCT_", "");
      const product = await prisma.product.findUnique({
        where: { id: productId },
        include: { user: true },
      });

      if (!product || !product.active) {
        return sendWhatsAppMessage(
          from,
          "Maaf, produk tidak ditemukan atau sudah tidak tersedia."
        );
      }

      await setPendingProductForQuantity(
        from,
        product.userId,
        product.id,
        MIN_ORDER_QUANTITY
      );
      return sendQuantityStepperCard(from, product, MIN_ORDER_QUANTITY);
    }

    if (selectedId.startsWith("ORDER_QTY_")) {
      const qtyMatch = selectedId.match(/^ORDER_QTY_(.+)_(\d+)$/);
      if (!qtyMatch) {
        return sendWhatsAppMessage(
          from,
          "Pilihan jumlah tidak valid. Silakan pilih produk kembali dari menu."
        );
      }

      const productId = qtyMatch[1];
      const quantity = Number.parseInt(qtyMatch[2], 10);

      if (
        !Number.isInteger(quantity) ||
        quantity < MIN_ORDER_QUANTITY ||
        quantity > MAX_ORDER_QUANTITY
      ) {
        return sendWhatsAppMessage(
          from,
          `Jumlah pesanan harus antara ${MIN_ORDER_QUANTITY} sampai ${MAX_ORDER_QUANTITY}.`
        );
      }

      const product = await prisma.product.findUnique({
        where: { id: productId },
        include: { user: true },
      });

      if (!product || !product.active) {
        await clearPendingProduct(from);
        return sendWhatsAppMessage(
          from,
          "Maaf, produk tidak ditemukan atau sudah tidak tersedia."
        );
      }

      return createCustomerProductOrder(from, product, quantity);
    }
  }

  return false;
}

export async function handleWhatsAppMessage(messageData: any) {
  const rawFrom = messageData?.from;
  if (!rawFrom) return false;

  const from = normalizePhoneNumber(String(rawFrom));
  const waMessageId: string | undefined = messageData?.id;

  // Enforce strict webhook idempotency against Meta Cloud API retries
  if (waMessageId) {
    try {
      await prisma.webhookEvent.create({
        data: {
          provider: "WHATSAPP",
          idempotencyKey: `wa:${waMessageId}`,
          status: "PROCESSED",
          payload: messageData as Prisma.InputJsonValue,
        },
      });
    } catch (error) {
      if (isPrismaUniqueViolation(error)) {
        console.log(`Duplicate WA message ignored: ${waMessageId}`);
        return { status: "duplicate_ignored", waMessageId };
      }
      throw error;
    }
  }

  const merchant = await prisma.user.findUnique({
    where: { whatsappPhone: from },
    include: { settings: true },
  });

  if (merchant) {
    return handleMerchantMessage(merchant, messageData, from);
  }

  return handleCustomerMessage(from, messageData);
}
