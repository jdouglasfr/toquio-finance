export interface AccountSummary {
  id: string;
  itemId: string;
  institutionName: string;
  name: string;
  originalName?: string;
  customName?: string;
  accountNumber?: string;
  type: "BANK" | "CREDIT" | string;
  subtype?: string;
  balance: number;
  currencyCode: string;
  hidden?: boolean;
}

export interface TransactionItem {
  id: string;
  accountId: string;
  accountName: string;
  institutionName: string;
  date: string;
  description: string;
  category: string;
  amount: number; // negative for expense, positive for income
  type: "DEBIT" | "CREDIT";
  source: "pluggy" | "manual";
  isInternalMovement?: boolean;
}

export interface InvestmentItem {
  id: string;
  itemId: string;
  institutionName: string;
  name: string;
  rawType: string;
  rawSubtype?: string;
  typeLabel: string;
  subtypeLabel?: string;
  balance: number;
  status: "ACTIVE" | "TOTAL_WITHDRAWAL" | string;
  statusLabel: string;
}

export interface InvestmentClassSlice {
  name: string;
  total: number;
  percentage: number;
}

export interface CategorySlice {
  category: string;
  total: number;
  percentage: number;
  count: number;
}

export interface IncidentItem {
  id: string;
  bankName: string;
  severity: string;
  status: string;
  description: string;
  updatedAt: string;
}

export interface RecurringExpense {
  merchant: string;
  averageAmount: number;
  occurrences: number;
  category: string;
}

export interface DebtItem {
  id: string;
  name: string;
  creditor: string;
  category: "Carro" | "Casa" | "Empréstimo" | "Cartão" | "Outro";
  totalAmount: number;
  remainingAmount: number;
  monthlyInstallment: number;
  paidInstallments: number;
  totalInstallments: number;
  dueDay: number;
  status: "active" | "paid_off";
  notes?: string;
  createdAt: string;
}

export interface GoalItem {
  id: string;
  name: string;
  category: "Carro" | "Viagem" | "Casa" | "Reserva" | "Compra" | "Outro";
  targetAmount: number;
  currentAmount: number;
  targetDate: string; // YYYY-MM-DD
  priority: "alta" | "media" | "baixa";
  notes?: string;
  createdAt: string;
}

export interface ManualTransaction {
  id: string;
  description: string;
  amount: number; // positive value; type indicates DEBIT or CREDIT
  type: "DEBIT" | "CREDIT";
  category: string;
  date: string; // YYYY-MM-DD
  notes?: string;
  createdAt: string;
}

export interface FixedExpenseItem {
  id: string;
  name: string;
  category: "Moradia" | "Família" | "Saúde" | "Contas" | "Educação" | "Outro";
  amount: number;
  dueDay: number;
  paidMonth: string | null; // "YYYY-MM" when paid for current month
  createdAt: string;
}

export interface ReserveItem {
  id: string;
  name: string;
  institution: string;
  balance: number;
  updatedAt: string;
}

export interface UpcomingBillAlert {
  id: string;
  name: string;
  amount: number;
  dueDay: number;
  daysUntilDue: number;
  kind: "fixed" | "debt";
}

export interface FinancialSnapshot {
  mode: "live" | "demo";
  persistenceMode: "postgres" | "local" | "memory";
  connectedInstitutions: string[];
  availableBalance: number;
  creditCardDebt: number;
  totalInvestments: number;
  activeInvestments: number;
  monthlyExpenses: number;
  monthlyIncome: number;
  monthlyBudget: number | null;
  monthlyDebtCommitment: number;
  monthlyFixedExpenses: number;
  monthlyFixedPaid: number;
  monthlyTotalCommitment: number;
  totalReserves: number;
  totalDebtRemaining: number;
  freeCashflow: number;
  accounts: AccountSummary[];
  allAccounts: AccountSummary[];
  transactions: TransactionItem[];
  investments: InvestmentItem[];
  investmentsByClass: InvestmentClassSlice[];
  spendingByCategory: CategorySlice[];
  monthlySeries: Array<{ month: string; gastos: number; receitas: number }>;
  largestExpense: TransactionItem | null;
  largestCategory: CategorySlice | null;
  recurringExpenses: RecurringExpense[];
  debts: DebtItem[];
  fixedExpenses: FixedExpenseItem[];
  reserves: ReserveItem[];
  goals: GoalItem[];
  upcomingDueDebts: Array<DebtItem & { daysUntilDue: number }>;
  upcomingBills: UpcomingBillAlert[];
  lastSyncedAt: string;
  syncWarnings: string[];
}

export interface ReceiptExtraction {
  description: string;
  amount: number;
  date: string;
  category: string;
  suggestedTarget: "expense" | "debt";
}

export type ChatWidget =
  | {
      type: "balance_summary";
      availableBalance: number;
      creditCardDebt: number;
      accounts: AccountSummary[];
    }
  | {
      type: "spending_breakdown";
      totalSpent: number;
      byCategory: CategorySlice[];
      transactions: TransactionItem[];
      filterLabel?: string;
    }
  | {
      type: "investments_portfolio";
      totalBalance: number;
      activeBalance: number;
      byClass: InvestmentClassSlice[];
      items: InvestmentItem[];
    }
  | {
      type: "connector_incidents";
      count: number;
      incidents: IncidentItem[];
    }
  | {
      type: "action_confirmation";
      title: string;
      details: string;
    }
  | {
      type: "receipt_confirmation";
      extraction: ReceiptExtraction;
    };

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
  imagePreview?: string;
  audioTranscript?: string;
  widgets?: ChatWidget[];
}

export interface WatchlistItem {
  id: string;
  symbol: string; // e.g. "BMFBOVESPA:PETR4", "BINANCE:BTCUSDT", "FX_IDC:USDBRL"
  label: string; // e.g. "PETR4", "Bitcoin", "Dólar"
  category: "Ações BR" | "FIIs" | "Cripto" | "Exterior" | "Índices" | "Câmbio";
  createdAt: string;
}

export interface MarketQuote {
  value: number;
  changePct: number | null;
  label: string;
  date?: string;
}

export interface MarketMacroData {
  usdBrl: MarketQuote | null;
  eurBrl: MarketQuote | null;
  btcBrl: MarketQuote | null;
  btcUsd: MarketQuote | null;
  selic: MarketQuote | null;
  cdi: MarketQuote | null;
  ipca12m: MarketQuote | null;
  updatedAt: string;
}

export type PortfolioPillar = "Ações" | "FIIs" | "Renda Fixa" | "Exterior";

export interface TargetPortfolioAsset {
  id: string;
  portfolioName: string; // e.g. "Enxuta", "Renda", "Valorização"
  pillar: PortfolioPillar;
  ticker: string; // e.g. "KEPL3", "CPTS11", "WRLD11", "BTC"
  name: string;
  targetWeightPct: number;
  ceilingPrice: number | null; // numeric ceiling in BRL (null when reference text applies)
  referenceNote: string; // e.g. "P/VP até 1,05", "IPCA + 6,5%", "Em revisão"
  expectedDyPct: number | null;
  tvSymbol: string; // e.g. "BMFBOVESPA:KEPL3", "BINANCE:BTCUSDT"
  owned: boolean;
  quantity: number; // number of shares/cotas held (optional, 0 if not entered)
  manualValue: number; // manual BRL value for fixed income / non-quoted assets
  notes: string;
  createdAt: string;
}

export interface LiveAssetQuote {
  ticker: string;
  price: number;
  changePct: number | null;
  currency: "BRL" | "USD";
  updatedAt: string;
}
