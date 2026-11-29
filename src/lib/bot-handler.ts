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
  clearCustomerCart,
  clearCustomerStoreSession,
  clearPendingProduct,
  getCustomerWaSession,
  MAX_ORDER_QUANTITY,
  MIN_ORDER_QUANTITY,
  parseIntegerQuantityInput,
  replaceCustomerCart,
  setActiveCustomerStore,
  setPendingProductForQuantity,
  upsertCustomerCartItem,
  type CustomerCartItem,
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
    products: {
      id: string;
      name: string;
      price: number;
      description: string | null;
    }[];
  },
  cart: CustomerCartItem[] = []
) {
  const shopName = getStoreDisplayName(merchant);
  if (!merchant.products.length) {
    return sendWhatsAppMessage(
      to,
      `Maaf, *${shopName}* belum memiliki produk aktif saat ini.`
    );
  }

  const cartByProductId = new Map(cart.map((item) => [item.productId, item]));

  const rows = merchant.products.slice(0, 10).map((p) => {
    const inCart = cartByProductId.get(p.id);
    const priceLabel = formatRupiah(p.price);
    const baseDesc = p.description
      ? `${priceLabel} - ${p.description}`
      : priceLabel;
    const description = inCart
      ? `${priceLabel} | Di keranjang: ${inCart.quantity}x`
      : baseDesc;

    return {
      id: `ORDER_PRODUCT_${p.id}`,
      title: p.name.slice(0, 24),
      description: description.slice(0, 72),
    };
  });

  let bodyText: string;
  if (cart.length > 0) {
    const subtotal = cart.reduce(
      (sum, item) => sum + item.unitPrice * item.quantity,
      0
    );
    const cartSummaryLines = cart
      .slice(0, 6)
      .map(
        (item, idx) =>
          `${idx + 1}. ${item.name} x${item.quantity} (${formatRupiah(item.unitPrice * item.quantity)})`
      );
    if (cart.length > 6) {
      cartSummaryLines.push(`...dan ${cart.length - 6} menu lainnya.`);
    }

    bodyText = [
      `*Keranjang Anda di ${shopName}:*`,
      ...cartSummaryLines,
      `*Subtotal: ${formatRupiah(subtotal)}*`,
      "",
      `Pilih menu lain di bawah untuk ditambah ke keranjang (atau pilih menu yang sama untuk ubah jumlah).`,
      `Jika sudah fix, ketik *bayar* atau *keranjang*.`,
    ].join("\n");
  } else {
    bodyText = [
      `Halo! Selamat datang di *${shopName}*.`,
      "",
      `*Cara memesan:*`,
      `1. Tekan *Pilih Menu* di bawah lalu pilih produk.`,
      `2. Balas dengan *angka jumlah* (contoh: *2*).`,
      `3. Anda bisa tambah menu lain lagi, lalu tekan *Fix & Bayar* jika semua sudah sesuai.`,
    ].join("\n");
  }

  return sendWhatsAppInteractiveMessage(
    to,
    bodyText,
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

const MENU_COMMANDS = new Set([
  "menu",
  "beli",
  "tambah",
  "tambah menu",
  "pesan lagi",
]);

const CART_VIEW_COMMANDS = new Set([
  "keranjang",
  "cek keranjang",
  "lihat keranjang",
  "cek",
  "cart",
]);

const CHECKOUT_COMMANDS = new Set([
  "bayar",
  "fix",
  "fix bayar",
  "selesai",
  "checkout",
  "lanjut",
  "lanjut bayar",
  "konfirmasi",
]);

const CLEAR_CART_COMMANDS = new Set([
  "batal",
  "cancel",
  "reset",
  "kosongkan",
  "ulang",
]);

async function sendQuantityPrompt(
  to: string,
  product: CustomerOrderProduct,
  existingCartItem?: CustomerCartItem
) {
  const shopName = getStoreDisplayName(product.user);
  const unitPrice = Math.round(product.price);

  if (existingCartItem) {
    return sendWhatsAppMessage(
      to,
      [
        `Anda memilih: *${product.name}* (${shopName})`,
        `Harga satuan: *${formatRupiah(unitPrice)}*`,
        `Saat ini di keranjang: *${existingCartItem.quantity}x*`,
        "",
        `Ketik *angka bulat* baru untuk mengubah jumlahnya (contoh: *3*), atau ketik *0* untuk menghapus item ini dari keranjang.`,
        `_Ketik *batal* untuk kembali tanpa mengubah keranjang._`,
      ].join("\n")
    );
  }

  return sendWhatsAppMessage(
    to,
    [
      `Anda memilih: *${product.name}* (${shopName})`,
      `Harga satuan: *${formatRupiah(unitPrice)}*`,
      "",
      `Silakan ketik *angka bulat* untuk jumlah yang ingin dipesan (contoh: ketik *1*, *2*, atau *5*).`,
      `_Ketik *batal* untuk kembali ke menu._`,
    ].join("\n")
  );
}

async function sendCartReviewCard(
  to: string,
  shopName: string,
  cart: CustomerCartItem[],
  note?: string
) {
  const totalQty = cart.reduce((sum, item) => sum + item.quantity, 0);
  const grandTotal = cart.reduce(
    (sum, item) => sum + item.unitPrice * item.quantity,
    0
  );

  const itemLines = cart
    .slice(0, 10)
    .map(
      (item, idx) =>
        `${idx + 1}. *${item.name}* x${item.quantity} = ${formatRupiah(item.unitPrice * item.quantity)}`
    );

  if (cart.length > 10) {
    itemLines.push(`...dan ${cart.length - 10} menu lainnya.`);
  }

  const lines: string[] = [];
  if (note) {
    lines.push(`_${note}_`, "");
  }

  lines.push(
    `*Daftar Pesanan Anda:*`,
    ...itemLines,
    "",
    `*Total (${totalQty} item): ${formatRupiah(grandTotal)}*`,
    "",
    `Jika ingin pesan menu lain, tekan *Tambah Menu*.`,
    `Jika semua pesanan sudah fix, tekan *Fix & Bayar*.`,
    `_Tips: ketik *hapus 1* untuk menghapus item nomor 1._`
  );

  return sendWhatsAppReplyButtons(
    to,
    lines.join("\n"),
    [
      { id: "CART_ADD_MORE", title: "Tambah Menu" },
      { id: "CART_CHECKOUT", title: "Fix & Bayar" },
      { id: "CART_CLEAR", title: "Batal / Ulang" },
    ],
    `Keranjang - ${shopName}`.slice(0, 60),
    "Pastikan pesanan sudah fix sebelum bayar"
  );
}

async function loadMerchantWithActiveProducts(merchantId: string) {
  return prisma.user.findUnique({
    where: { id: merchantId },
    include: {
      products: {
        where: { active: true },
        take: 10,
        orderBy: { createdAt: "desc" },
      },
    },
  });
}

async function checkoutCustomerCart(
  from: string,
  merchantId: string,
  cart: CustomerCartItem[]
) {
  if (!cart.length) {
    const merchant = await loadMerchantWithActiveProducts(merchantId);
    if (merchant && merchant.products.length > 0) {
      await sendWhatsAppMessage(
        from,
        "Keranjang Anda masih kosong. Silakan pilih menu terlebih dahulu."
      );
      return sendMerchantCatalog(from, merchant, []);
    }
    return sendWhatsAppMessage(
      from,
      "Keranjang Anda masih kosong. Ketik *beli* untuk melihat menu."
    );
  }

  const merchant = await loadMerchantWithActiveProducts(merchantId);
  if (!merchant) {
    await clearCustomerStoreSession(from);
    return sendWhatsAppMessage(
      from,
      "Maaf, toko tidak ditemukan. Ketik *halo* untuk memilih toko kembali."
    );
  }

  const shopName = getStoreDisplayName(merchant);

  // Re-verify all cart products against DB for active status and authoritative prices
  const dbProducts = await prisma.product.findMany({
    where: {
      id: { in: cart.map((c) => c.productId) },
      userId: merchant.id,
      active: true,
    },
  });
  const productMap = new Map(dbProducts.map((p) => [p.id, p]));

  const verifiedItems: CustomerCartItem[] = [];
  const unavailableNames: string[] = [];

  for (const item of cart) {
    const dbProduct = productMap.get(item.productId);
    if (!dbProduct) {
      unavailableNames.push(item.name);
      continue;
    }
    verifiedItems.push({
      productId: dbProduct.id,
      name: dbProduct.name,
      unitPrice: Math.round(dbProduct.price),
      quantity: item.quantity,
    });
  }

  if (unavailableNames.length > 0) {
    await replaceCustomerCart(from, merchant.id, verifiedItems);
    if (verifiedItems.length === 0) {
      await sendWhatsAppMessage(
        from,
        `Maaf, produk berikut sudah tidak tersedia: ${unavailableNames.join(", ")}. Silakan pilih menu lain.`
      );
      return sendMerchantCatalog(from, merchant, []);
    }

    return sendCartReviewCard(
      from,
      shopName,
      verifiedItems,
      `Produk berikut sudah tidak tersedia dan dihapus otomatis: ${unavailableNames.join(", ")}. Periksa kembali pesanan sebelum bayar.`
    );
  }

  const totalAmount = verifiedItems.reduce(
    (sum, item) => sum + item.unitPrice * item.quantity,
    0
  );

  // Create one multi-item Order bound to the merchant
  const order = await prisma.order.create({
    data: {
      userId: merchant.id,
      customerPhone: from,
      totalAmount,
      status: "PENDING",
      items: {
        create: verifiedItems.map((item) => ({
          productId: item.productId,
          quantity: item.quantity,
          price: item.unitPrice,
        })),
      },
    },
  });

  const paymentLink = await generateMidtransPayment(
    order.id,
    totalAmount,
    { first_name: "Customer", phone: from },
    verifiedItems.map((item) => ({
      id: item.productId,
      price: item.unitPrice,
      quantity: item.quantity,
      name: item.name,
    }))
  );

  if (!paymentLink) {
    await prisma.order.update({
      where: { id: order.id },
      data: { status: "CANCELED" },
    });
    return sendWhatsAppMessage(
      from,
      "Maaf, terjadi kesalahan saat membuat link pembayaran. Silakan tekan *Fix & Bayar* lagi."
    );
  }

  await prisma.order.update({
    where: { id: order.id },
    data: { paymentLink },
  });

  // Empty cart after checkout while keeping the 1-hour sticky store session alive
  await clearCustomerCart(from, merchant.id);

  const expiredAt = new Date(Date.now() + 30 * 60 * 1000);
  const expiredTime = expiredAt.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  });

  const itemSummaryLines = verifiedItems.map(
    (item) =>
      `• *${item.name}* x${item.quantity} (${formatRupiah(item.unitPrice * item.quantity)})`
  );

  return sendWhatsAppMessage(
    from,
    [
      `🧾 *Pesanan di ${shopName} berhasil dibuat (#${order.id.slice(-8)})*`,
      "",
      ...itemSummaryLines,
      "",
      `*Total Pembayaran: ${formatRupiah(totalAmount)}*`,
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
        const updatedSession = await setActiveCustomerStore(
          from,
          matchedMerchant.id
        );
        return sendMerchantCatalog(from, matchedMerchant, updatedSession.cart);
      }

      if (activeMerchants.length === 1) {
        const updatedSession = await setActiveCustomerStore(
          from,
          activeMerchants[0].id
        );
        return sendMerchantCatalog(from, activeMerchants[0], updatedSession.cart);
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
    const stickyMerchant = session?.merchantId
      ? activeMerchants.find((m) => m.id === session.merchantId) ?? null
      : null;

    // 3. Awaiting integer quantity input for the selected product
    if (session?.pendingProductId) {
      if (lower === "batal" || lower === "cancel") {
        const updated = await clearPendingProduct(from, session.merchantId);
        if (stickyMerchant) {
          if (updated && updated.cart.length > 0) {
            return sendCartReviewCard(
              from,
              getStoreDisplayName(stickyMerchant),
              updated.cart,
              "Penambahan menu dibatalkan."
            );
          }
          return sendMerchantCatalog(from, stickyMerchant, []);
        }
      }

      if (MENU_COMMANDS.has(lower)) {
        const updated = await clearPendingProduct(from, session.merchantId);
        if (stickyMerchant) {
          return sendMerchantCatalog(from, stickyMerchant, updated?.cart ?? []);
        }
      }

      if (CART_VIEW_COMMANDS.has(lower) && session.cart.length > 0 && stickyMerchant) {
        const updated = await clearPendingProduct(from, session.merchantId);
        return sendCartReviewCard(
          from,
          getStoreDisplayName(stickyMerchant),
          updated?.cart ?? session.cart
        );
      }

      if (CHECKOUT_COMMANDS.has(lower) && session.cart.length > 0) {
        const updated = await clearPendingProduct(from, session.merchantId);
        return checkoutCustomerCart(
          from,
          session.merchantId,
          updated?.cart ?? session.cart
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

      const existingInCart = session.cart.find(
        (c) => c.productId === product.id
      );
      const qtyInput = parseIntegerQuantityInput(body);

      if (!qtyInput.matched) {
        return sendWhatsAppMessage(
          from,
          [
            `Mohon masukkan *angka bulat* saja untuk jumlah *${product.name}* (contoh: *1*, *2*, atau *5*).`,
            existingInCart
              ? `Ketik *0* untuk menghapus item ini, atau ketik *batal* untuk kembali.`
              : `Ketik *batal* untuk kembali ke menu.`,
          ].join("\n")
        );
      }

      if (qtyInput.quantity === null) {
        return sendWhatsAppMessage(
          from,
          `Jumlah pesanan harus berupa angka bulat antara ${MIN_ORDER_QUANTITY} sampai ${MAX_ORDER_QUANTITY} (contoh: *1*, *2*, atau *5*).`
        );
      }

      if (qtyInput.quantity === 0) {
        if (!existingInCart) {
          return sendWhatsAppMessage(
            from,
            `Jumlah minimal untuk memesan *${product.name}* adalah *${MIN_ORDER_QUANTITY}*. Silakan ketik angka (contoh: *1* atau *2*) atau ketik *batal*.`
          );
        }

        const updated = await upsertCustomerCartItem(from, product.userId, {
          productId: product.id,
          name: product.name,
          unitPrice: product.price,
          quantity: 0,
        });

        const shopName = getStoreDisplayName(product.user);
        if (updated.cart.length > 0) {
          return sendCartReviewCard(
            from,
            shopName,
            updated.cart,
            `${product.name} dihapus dari keranjang.`
          );
        }

        await sendWhatsAppMessage(
          from,
          `*${product.name}* dihapus. Keranjang Anda sekarang kosong.`
        );
        if (stickyMerchant) {
          return sendMerchantCatalog(from, stickyMerchant, []);
        }
        return true;
      }

      const updated = await upsertCustomerCartItem(from, product.userId, {
        productId: product.id,
        name: product.name,
        unitPrice: product.price,
        quantity: qtyInput.quantity,
      });

      const shopName = getStoreDisplayName(product.user);
      const actionNote = existingInCart
        ? `Jumlah ${product.name} diperbarui menjadi ${qtyInput.quantity}x.`
        : `${product.name} (${qtyInput.quantity}x) ditambahkan ke keranjang.`;

      return sendCartReviewCard(from, shopName, updated.cart, actionNote);
    }

    // 4. Cart management commands when customer has items in cart
    if (session && stickyMerchant && session.cart.length > 0) {
      const shopName = getStoreDisplayName(stickyMerchant);

      const removeMatch = body.match(/^hapus\s+(\d+)$/i);
      if (removeMatch) {
        const itemNumber = Number.parseInt(removeMatch[1], 10);
        if (itemNumber >= 1 && itemNumber <= session.cart.length) {
          const removed = session.cart[itemNumber - 1];
          const remaining = session.cart.filter((_, idx) => idx !== itemNumber - 1);
          await replaceCustomerCart(from, stickyMerchant.id, remaining);

          if (remaining.length > 0) {
            return sendCartReviewCard(
              from,
              shopName,
              remaining,
              `${removed.name} dihapus dari keranjang.`
            );
          }

          await sendWhatsAppMessage(
            from,
            `*${removed.name}* dihapus. Keranjang Anda sekarang kosong.`
          );
          return sendMerchantCatalog(from, stickyMerchant, []);
        }

        return sendWhatsAppMessage(
          from,
          `Nomor item tidak ditemukan. Ketik *hapus 1* sampai *hapus ${session.cart.length}*, atau ketik *keranjang* untuk melihat daftar pesanan.`
        );
      }

      if (CHECKOUT_COMMANDS.has(lower)) {
        return checkoutCustomerCart(from, stickyMerchant.id, session.cart);
      }

      if (CART_VIEW_COMMANDS.has(lower)) {
        return sendCartReviewCard(from, shopName, session.cart);
      }

      if (CLEAR_CART_COMMANDS.has(lower)) {
        await clearCustomerCart(from, stickyMerchant.id);
        await sendWhatsAppMessage(
          from,
          "Pesanan di keranjang berhasil dibatalkan. Silakan pilih menu kembali jika ingin memesan."
        );
        return sendMerchantCatalog(from, stickyMerchant, []);
      }

      // Any other text ("beli", "menu", "tambah", "halo", etc.) opens this store's menu with cart summary
      return sendMerchantCatalog(from, stickyMerchant, session.cart);
    }

    // 5. Active 1-hour sticky store session (empty cart) -> reopen this store's menu on any text ("beli", etc.)
    if (stickyMerchant) {
      return sendMerchantCatalog(from, stickyMerchant, []);
    }

    // 6. Only 1 active merchant -> jump straight to catalog without extra tap
    if (activeMerchants.length === 1) {
      await setActiveCustomerStore(from, activeMerchants[0].id);
      return sendMerchantCatalog(from, activeMerchants[0], []);
    }

    // 7. Multiple active merchants & no active store session -> show interactive store picker
    return sendStoreSelector(from, activeMerchants);
  }

  if (
    type === "interactive" &&
    messageData.interactive?.type === "button_reply"
  ) {
    const buttonId: string = messageData.interactive.button_reply.id || "";

    if (buttonId === "CART_ADD_MORE") {
      const session = await getCustomerWaSession(from);
      if (!session) {
        return sendWhatsAppMessage(
          from,
          "Sesi toko Anda telah berakhir. Ketik *beli* untuk memilih toko kembali."
        );
      }

      const updated = await clearPendingProduct(from, session.merchantId);
      const merchant = await loadMerchantWithActiveProducts(session.merchantId);
      if (!merchant || merchant.products.length === 0) {
        return sendWhatsAppMessage(
          from,
          "Maaf, toko tersebut sedang tidak memiliki produk aktif."
        );
      }

      return sendMerchantCatalog(from, merchant, updated?.cart ?? session.cart);
    }

    if (buttonId === "CART_CHECKOUT") {
      const session = await getCustomerWaSession(from);
      if (!session || session.cart.length === 0) {
        return sendWhatsAppMessage(
          from,
          "Keranjang Anda masih kosong atau sesi telah berakhir. Ketik *beli* untuk melihat menu."
        );
      }

      return checkoutCustomerCart(from, session.merchantId, session.cart);
    }

    if (buttonId === "CART_CLEAR") {
      const session = await getCustomerWaSession(from);
      if (!session) {
        return sendWhatsAppMessage(
          from,
          "Keranjang Anda sudah kosong. Ketik *beli* untuk mulai memesan."
        );
      }

      await clearCustomerCart(from, session.merchantId);
      const merchant = await loadMerchantWithActiveProducts(session.merchantId);
      await sendWhatsAppMessage(
        from,
        "Keranjang pesanan berhasil dibatalkan."
      );
      if (merchant && merchant.products.length > 0) {
        return sendMerchantCatalog(from, merchant, []);
      }
      return true;
    }

    // Legacy stepper buttons from previous messages
    if (/^QTY_(INC|DEC|PAY)_/.test(buttonId)) {
      const session = await getCustomerWaSession(from);
      await sendWhatsAppMessage(
        from,
        "Alur pemesanan telah diperbarui: pilih produk dari menu lalu ketik angka jumlahnya langsung, dan Anda bisa menambahkan beberapa menu sebelum bayar."
      );
      if (session?.merchantId) {
        const merchant = await loadMerchantWithActiveProducts(session.merchantId);
        if (merchant && merchant.products.length > 0) {
          return sendMerchantCatalog(from, merchant, session.cart);
        }
      }
      return true;
    }
  }

  if (
    type === "interactive" &&
    messageData.interactive?.type === "list_reply"
  ) {
    const selectedId: string = messageData.interactive.list_reply.id || "";

    if (selectedId.startsWith("SELECT_STORE_")) {
      const merchantId = selectedId.replace("SELECT_STORE_", "");
      const merchant = await loadMerchantWithActiveProducts(merchantId);

      if (!merchant || merchant.products.length === 0) {
        return sendWhatsAppMessage(
          from,
          "Maaf, toko tersebut sedang tidak memiliki produk aktif. Ketik *ganti toko* untuk memilih toko lain."
        );
      }

      const updatedSession = await setActiveCustomerStore(from, merchant.id);
      return sendMerchantCatalog(from, merchant, updatedSession.cart);
    }

    if (selectedId.startsWith("BACK_TO_MENU_")) {
      const merchantId = selectedId.replace("BACK_TO_MENU_", "");
      const updated = await clearPendingProduct(from, merchantId);
      const merchant = await loadMerchantWithActiveProducts(merchantId);

      if (!merchant || merchant.products.length === 0) {
        return sendWhatsAppMessage(
          from,
          "Maaf, toko tersebut sedang tidak memiliki produk aktif. Ketik *ganti toko* untuk memilih toko lain."
        );
      }

      return sendMerchantCatalog(from, merchant, updated?.cart ?? []);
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

      const updatedSession = await setPendingProductForQuantity(
        from,
        product.userId,
        product.id
      );
      const existingCartItem = updatedSession.cart.find(
        (c) => c.productId === product.id
      );
      return sendQuantityPrompt(from, product, existingCartItem);
    }

    // Legacy quantity list reply support -> adds to cart and opens cart review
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

      const updated = await upsertCustomerCartItem(from, product.userId, {
        productId: product.id,
        name: product.name,
        unitPrice: product.price,
        quantity,
      });

      return sendCartReviewCard(
        from,
        getStoreDisplayName(product.user),
        updated.cart,
        `${product.name} (${quantity}x) ditambahkan ke keranjang.`
      );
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
