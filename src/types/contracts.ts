import type { ExpenseCategory } from "./index";

export type TransactionType = "INCOME" | "EXPENSE";
export type EntityType = "BUSINESS" | "PERSONAL";
export type AccountingGroup =
  | "SALES"
  | "COGS"
  | "OPERATIONAL"
  | "MDR_FEE"
  | "OTHER";

export type InputChannel = "WA_RECEIPT" | "WA_VOICE" | "WA_TEXT";
export type PendingTransactionStatus =
  | "PENDING_APPROVAL"
  | "EDITING"
  | "APPROVED"
  | "REJECTED"
  | "EXPIRED";

export interface ExtractedTransactionItem {
  title: string;
  normalizedMaterialName?: string;
  type: TransactionType;
  entityType: EntityType;
  accountingGroup: AccountingGroup;
  category: ExpenseCategory;
  quantity: number;
  unit: string;
  unitPrice: number;
  amount: number;
  date: string; // YYYY-MM-DD
  notes?: string;
  confidence: number; // 0.0 to 1.0
}

export interface ExtractedBookkeepingResult {
  channel: InputChannel;
  storeName?: string;
  transcript?: string;
  grandTotal: number;
  overallConfidence: number; // 0.0 to 1.0
  items: ExtractedTransactionItem[];
}

export interface CogsPriceHikeAlert {
  materialName: string;
  normalizedName: string;
  unit: string;
  previousUnitPrice: number;
  currentUnitPrice: number;
  percentageIncrease: number;
  supplierName?: string;
  alertMessage: string;
}

export interface IMultimodalAIService {
  parseReceiptBuffer(
    base64Data: string,
    mimeType: string
  ): Promise<ExtractedBookkeepingResult>;

  parseVoiceNoteBuffer(
    base64Audio: string,
    mimeType: string
  ): Promise<ExtractedBookkeepingResult>;

  parseCasualChat(text: string): Promise<ExtractedBookkeepingResult>;

  applyMerchantEditInstruction(
    currentDraft: ExtractedBookkeepingResult,
    editInstruction: string
  ): Promise<ExtractedBookkeepingResult>;

  checkAndRecordCogsHikes(
    userId: string,
    items: ExtractedTransactionItem[],
    supplierName?: string,
    receiptId?: string
  ): Promise<CogsPriceHikeAlert[]>;
}

export interface MdrCalculationInput {
  grossAmount: number;
  paymentType: string;
  rates: {
    qrisMdrRate: number;
    ewalletMdrRate: number;
    vaFlatFee: number;
  };
}

export interface MdrReconciliationResult {
  grossAmount: number;
  mdrFee: number;
  netBankPayout: number;
  paymentType: string;
  rateLabel: string;
}

export interface WhatsAppReplyButton {
  id: string;
  /** Meta WhatsApp Cloud API enforces a 20-character maximum per reply button title. */
  title: string;
}

export interface LedgerPeriodFilter {
  userId: string;
  startDate: Date;
  endDate: Date;
  entityType?: EntityType | "ALL";
  timezone?: string | null;
}

export interface DeterministicFinancialStatement {
  periodLabel: string;
  entityType: EntityType | "ALL";
  grossSales: number;
  otherIncome: number;
  totalIncome: number;
  totalMdrFees: number;
  netSales: number;
  totalCogs: number;
  grossProfit: number;
  grossMarginPercent: number;
  operationalExpenses: number;
  netProfit: number;
  transactionCount: number;
  topExpenseCategories: {
    category: string;
    total: number;
    percentage: number;
  }[];
}

export interface WeeklyAdvisorReport {
  statement: DeterministicFinancialStatement;
  previousWeekNetProfit: number;
  profitChangePercent: number;
  recentCogsAlerts: CogsPriceHikeAlert[];
  aiSummaryMarkdown: string;
}

export interface ILedgerAndAdvisorService {
  getDeterministicStatement(
    filter: LedgerPeriodFilter
  ): Promise<DeterministicFinancialStatement>;

  generateWeeklyAdvisorReport(userId: string): Promise<WeeklyAdvisorReport>;
}
