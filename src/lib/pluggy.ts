import {
  normalizeText,
  translateCategory,
  translateIncidentStatus,
  translateInvestmentStatus,
  translateInvestmentType,
} from "./format";
import {
  getMonthlyBudget,
  getPersistenceMode,
  listAccountAliases,
  listDebts,
  listFixedExpenses,
  listGoals,
  listHiddenAccountIds,
  listManualTransactions,
  listReserves,
} from "./storage";
import type {
  AccountSummary,
  CategorySlice,
  DebtItem,
  FinancialSnapshot,
  FixedExpenseItem,
  IncidentItem,
  InvestmentClassSlice,
  InvestmentItem,
  RecurringExpense,
  TransactionItem,
  UpcomingBillAlert,
} from "./types";

const PLUGGY_API_BASE = process.env.PLUGGY_API_BASE_URL || "https://api.pluggy.ai";
const PLUGGY_MCP_URL = process.env.PLUGGY_MCP_URL || "https://mcp.pluggy.ai/mcp";

let cachedApiKey: { key: string; expiresAt: number } | null = null;

interface ConfiguredItem {
  label: string;
  itemId: string;
}

export function parseConfiguredPluggyItems(): ConfiguredItem[] {
  const raw = process.env.PLUGGY_ITEM_IDS || "";
  return raw
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry, index) => {
      if (entry.includes(":")) {
        const [label, ...rest] = entry.split(":");
        return { label: label.trim() || `Conta ${index + 1}`, itemId: rest.join(":").trim() };
      }
      return { label: `Instituição ${index + 1}`, itemId: entry };
    })
    .filter((x) => x.itemId.length > 5);
}

export function isPluggyConfigured(): boolean {
  return Boolean(
    process.env.PLUGGY_CLIENT_ID &&
      process.env.PLUGGY_CLIENT_SECRET &&
      parseConfiguredPluggyItems().length > 0
  );
}

async function getPluggyApiKey(): Promise<string> {
  if (cachedApiKey && Date.now() < cachedApiKey.expiresAt) {
    return cachedApiKey.key;
  }
  const clientId = process.env.PLUGGY_CLIENT_ID;
  const clientSecret = process.env.PLUGGY_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new Error("Credenciais da Pluggy não configuradas.");
  }

  const res = await fetch(`${PLUGGY_API_BASE}/auth`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ clientId, clientSecret }),
    cache: "no-store",
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Falha na autenticação Pluggy (${res.status}): ${errText.slice(0, 140)}`);
  }

  const data = (await res.json()) as { apiKey?: string };
  if (!data.apiKey) {
    throw new Error("Pluggy não retornou apiKey.");
  }

  cachedApiKey = {
    key: data.apiKey,
    expiresAt: Date.now() + 90 * 60 * 1000, // 90 min
  };
  return data.apiKey;
}

async function pluggyGet<T>(endpoint: string, apiKey: string): Promise<T> {
  const res = await fetch(`${PLUGGY_API_BASE}${endpoint}`, {
    headers: {
      "X-API-KEY": apiKey,
      Accept: "application/json",
    },
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Pluggy ${endpoint} retornou HTTP ${res.status}`);
  }
  return (await res.json()) as T;
}

function getDemoData(): {
  accounts: AccountSummary[];
  transactions: TransactionItem[];
  investments: InvestmentItem[];
} {
  const accounts: AccountSummary[] = [
    {
      id: "demo-mp-1",
      itemId: "demo-mp",
      institutionName: "Mercado Pago (Demo)",
      name: "Conta Corrente",
      type: "BANK",
      subtype: "CHECKING_ACCOUNT",
      balance: 4820.5,
      currencyCode: "BRL",
    },
    {
      id: "demo-mp-2",
      itemId: "demo-mp",
      institutionName: "Mercado Pago (Demo)",
      name: "Reserva / Cofrinho",
      type: "BANK",
      subtype: "SAVINGS_ACCOUNT",
      balance: 3150.0,
      currencyCode: "BRL",
    },
    {
      id: "demo-mp-3",
      itemId: "demo-mp",
      institutionName: "Mercado Pago (Demo)",
      name: "Cartão de Crédito",
      type: "CREDIT",
      subtype: "CREDIT_CARD",
      balance: 1420.8,
      currencyCode: "BRL",
    },
  ];

  const today = new Date();
  const daysAgo = (n: number) => {
    const d = new Date(today);
    d.setDate(d.getDate() - n);
    return d.toISOString().slice(0, 10);
  };

  const transactions: TransactionItem[] = [
    {
      id: "t-1",
      accountId: "demo-mp-1",
      accountName: "Conta Corrente",
      institutionName: "Mercado Pago (Demo)",
      date: daysAgo(1),
      description: "iFood *Restaurante",
      category: "Alimentação",
      amount: -64.9,
      type: "DEBIT",
      source: "pluggy",
    },
    {
      id: "t-2",
      accountId: "demo-mp-1",
      accountName: "Conta Corrente",
      institutionName: "Mercado Pago (Demo)",
      date: daysAgo(2),
      description: "Supermercado Paraná",
      category: "Mercado",
      amount: -348.2,
      type: "DEBIT",
      source: "pluggy",
    },
    {
      id: "t-3",
      accountId: "demo-mp-3",
      accountName: "Cartão de Crédito",
      institutionName: "Mercado Pago (Demo)",
      date: daysAgo(3),
      description: "Netflix Assinatura",
      category: "Assinaturas",
      amount: -55.9,
      type: "DEBIT",
      source: "pluggy",
    },
    {
      id: "t-4",
      accountId: "demo-mp-3",
      accountName: "Cartão de Crédito",
      institutionName: "Mercado Pago (Demo)",
      date: daysAgo(4),
      description: "Spotify Premium",
      category: "Assinaturas",
      amount: -21.9,
      type: "DEBIT",
      source: "pluggy",
    },
    {
      id: "t-5",
      accountId: "demo-mp-1",
      accountName: "Conta Corrente",
      institutionName: "Mercado Pago (Demo)",
      date: daysAgo(5),
      description: "Aluguel Mensal",
      category: "Moradia",
      amount: -1450.0,
      type: "DEBIT",
      source: "pluggy",
    },
    {
      id: "t-6",
      accountId: "demo-mp-1",
      accountName: "Conta Corrente",
      institutionName: "Mercado Pago (Demo)",
      date: daysAgo(6),
      description: "Posto Ipiranga Combustível",
      category: "Transporte",
      amount: -210.0,
      type: "DEBIT",
      source: "pluggy",
    },
    {
      id: "t-7",
      accountId: "demo-mp-1",
      accountName: "Conta Corrente",
      institutionName: "Mercado Pago (Demo)",
      date: daysAgo(8),
      description: "Recebimento Serviços",
      category: "Receitas",
      amount: 4200.0,
      type: "CREDIT",
      source: "pluggy",
    },
    {
      id: "t-8",
      accountId: "demo-mp-3",
      accountName: "Cartão de Crédito",
      institutionName: "Mercado Pago (Demo)",
      date: daysAgo(10),
      description: "Farmácia Nissei",
      category: "Saúde",
      amount: -89.5,
      type: "DEBIT",
      source: "pluggy",
    },
  ];

  const investments: InvestmentItem[] = [
    {
      id: "inv-1",
      itemId: "demo-rico",
      institutionName: "Rico Investimentos (Demo)",
      name: "Tesouro Selic 2029",
      rawType: "FIXED_INCOME",
      rawSubtype: "TREASURY",
      typeLabel: "Renda Fixa",
      subtypeLabel: "Tesouro",
      balance: 6200.0,
      status: "ACTIVE",
      statusLabel: "Ativo",
    },
    {
      id: "inv-2",
      itemId: "demo-rico",
      institutionName: "Rico Investimentos (Demo)",
      name: "CDB Liquidez Diária 102% CDI",
      rawType: "FIXED_INCOME",
      rawSubtype: "CDB",
      typeLabel: "Renda Fixa",
      subtypeLabel: "CDB",
      balance: 3800.0,
      status: "ACTIVE",
      statusLabel: "Ativo",
    },
    {
      id: "inv-3",
      itemId: "demo-rico",
      institutionName: "Rico Investimentos (Demo)",
      name: "IVVB11 S&P 500 ETF",
      rawType: "ETF",
      rawSubtype: "ETF",
      typeLabel: "ETF",
      subtypeLabel: "ETF",
      balance: 2900.0,
      status: "ACTIVE",
      statusLabel: "Ativo",
    },
    {
      id: "inv-4",
      itemId: "demo-rico",
      institutionName: "Rico Investimentos (Demo)",
      name: "Fundo Multimercado Macro",
      rawType: "MUTUAL_FUND",
      rawSubtype: "MULTIMARKET_FUND",
      typeLabel: "Fundos",
      subtypeLabel: "Multimercado",
      balance: 1850.0,
      status: "ACTIVE",
      statusLabel: "Ativo",
    },
  ];

  return { accounts, transactions, investments };
}

function buildInvestmentsByClass(investments: InvestmentItem[]): InvestmentClassSlice[] {
  const active = investments.filter((i) => i.statusLabel !== "Resgatado" && i.balance > 0);
  const map = new Map<string, number>();

  for (const inv of active) {
    const cls = inv.typeLabel || "Outros";
    // ALWAYS accumulate (+=), never overwrite (=)!
    map.set(cls, Number(((map.get(cls) || 0) + Math.max(0, inv.balance)).toFixed(2)));
  }

  const grandTotal = Array.from(map.values()).reduce((sum, v) => sum + v, 0);
  if (grandTotal <= 0) return [];
  return Array.from(map.entries())
    .map(([name, total]) => ({
      name,
      total,
      percentage: Number(((total / grandTotal) * 100).toFixed(1)),
    }))
    .sort((a, b) => b.total - a.total);
}

export function isInternalMovementTx(tx: Pick<TransactionItem, "category" | "description">): boolean {
  const cat = normalizeText(tx.category);
  const desc = normalizeText(tx.description);

  if (
    cat.includes("transf. propria") ||
    cat.includes("same person") ||
    cat.includes("fatura cartao") ||
    cat.includes("credit card payment")
  ) {
    return true;
  }

  const customOwnerKeywords = (process.env.OWNER_SELF_TRANSFER_KEYWORDS || "")
    .split(",")
    .map((k) => normalizeText(k))
    .filter((k) => k.length >= 3);

  const internalDescPatterns = [
    "cofrinho",
    "dinheiro reservado",
    "reserva",
    "guardar dinheiro",
    "retirada de dinheiro",
    "resgate",
    "aplicacao",
    "pagamento de fatura",
    "pagamento fatura",
    "fatura do cartao",
    "mesma titularidade",
    "entre suas contas",
    "entre contas proprias",
    ...customOwnerKeywords,
  ];

  return internalDescPatterns.some((p) => desc.includes(p));
}

function buildSpendingByCategory(transactions: TransactionItem[]): CategorySlice[] {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - 30);

  const map = new Map<string, { total: number; count: number }>();
  for (const tx of transactions) {
    if (tx.isInternalMovement) continue;
    if (tx.type !== "DEBIT" && tx.amount >= 0) continue;
    const d = new Date(`${tx.date}T12:00:00`);
    if (!Number.isNaN(d.getTime()) && d < cutoff) continue;
    const abs = Math.abs(tx.amount);
    const cat = tx.category || "Outros";
    const prev = map.get(cat) || { total: 0, count: 0 };
    map.set(cat, { total: Number((prev.total + abs).toFixed(2)), count: prev.count + 1 });
  }

  const grandTotal = Array.from(map.values()).reduce((sum, v) => sum + v.total, 0);
  return Array.from(map.entries())
    .map(([category, info]) => ({
      category,
      total: info.total,
      count: info.count,
      percentage: grandTotal > 0 ? Number(((info.total / grandTotal) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.total - a.total);
}

function buildMonthlySeries(transactions: TransactionItem[]) {
  const monthNames = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
  const now = new Date();
  const buckets: Array<{ key: string; month: string; gastos: number; receitas: number }> = [];

  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    buckets.push({ key, month: monthNames[d.getMonth()], gastos: 0, receitas: 0 });
  }

  const bucketMap = new Map(buckets.map((b) => [b.key, b]));
  for (const tx of transactions) {
    if (tx.isInternalMovement) continue;
    const key = (tx.date || "").slice(0, 7);
    const b = bucketMap.get(key);
    if (!b) continue;
    if (tx.type === "DEBIT" || tx.amount < 0) {
      b.gastos = Number((b.gastos + Math.abs(tx.amount)).toFixed(2));
    } else {
      b.receitas = Number((b.receitas + Math.abs(tx.amount)).toFixed(2));
    }
  }

  return buckets.map(({ month, gastos, receitas }) => ({ month, gastos, receitas }));
}

function detectRecurringExpenses(transactions: TransactionItem[]): RecurringExpense[] {
  const groups = new Map<string, { amounts: number[]; category: string; label: string }>();
  for (const tx of transactions) {
    if (tx.isInternalMovement) continue;
    if (tx.type !== "DEBIT" && tx.amount >= 0) continue;
    const key = normalizeText(tx.description).replace(/[^a-z0-9 ]/g, "").slice(0, 18).trim();
    if (!key) continue;
    const g = groups.get(key) || { amounts: [], category: tx.category, label: tx.description };
    g.amounts.push(Math.abs(tx.amount));
    groups.set(key, g);
  }

  return Array.from(groups.values())
    .filter((g) => g.amounts.length >= 2 || normalizeText(g.category).includes("assinatura"))
    .map((g) => ({
      merchant: g.label,
      averageAmount: Number(
        (g.amounts.reduce((a, b) => a + b, 0) / g.amounts.length).toFixed(2)
      ),
      occurrences: g.amounts.length,
      category: g.category,
    }))
    .sort((a, b) => b.averageAmount - a.averageAmount)
    .slice(0, 6);
}

function computeUpcomingDueDebts(debts: DebtItem[]): Array<DebtItem & { daysUntilDue: number }> {
  const today = new Date();
  const currentDay = today.getDate();
  const daysInMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();

  return debts
    .filter((d) => d.status === "active")
    .map((debt) => {
      let diff = debt.dueDay - currentDay;
      if (diff < 0) diff += daysInMonth;
      return { ...debt, daysUntilDue: diff };
    })
    .filter((d) => d.daysUntilDue <= 7)
    .sort((a, b) => a.daysUntilDue - b.daysUntilDue);
}

function computeUpcomingBills(
  debts: DebtItem[],
  fixedExpenses: FixedExpenseItem[]
): UpcomingBillAlert[] {
  const today = new Date();
  const currentDay = today.getDate();
  const currentMonthKey = today.toISOString().slice(0, 7);
  const daysInMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();

  const calcDiff = (dueDay: number) => {
    let diff = dueDay - currentDay;
    if (diff < 0) diff += daysInMonth;
    return diff;
  };

  const debtAlerts: UpcomingBillAlert[] = debts
    .filter((d) => d.status === "active")
    .map((d) => ({
      id: d.id,
      name: d.name,
      amount: d.monthlyInstallment,
      dueDay: d.dueDay,
      daysUntilDue: calcDiff(d.dueDay),
      kind: "debt" as const,
    }))
    .filter((x) => x.daysUntilDue <= 7);

  const fixedAlerts: UpcomingBillAlert[] = fixedExpenses
    .filter((f) => f.paidMonth !== currentMonthKey)
    .map((f) => ({
      id: f.id,
      name: f.name,
      amount: f.amount,
      dueDay: f.dueDay,
      daysUntilDue: calcDiff(f.dueDay),
      kind: "fixed" as const,
    }))
    .filter((x) => x.daysUntilDue <= 7);

  return [...fixedAlerts, ...debtAlerts].sort((a, b) => a.daysUntilDue - b.daysUntilDue);
}

function buildAccountIdentifier(a: Record<string, unknown>): string | undefined {
  const num = typeof a.number === "string" ? a.number.replace(/\s+/g, "").trim() : "";
  if (num.length >= 4) return `Final ${num.slice(-4)}`;
  return undefined;
}

export async function getFinancialSnapshot(): Promise<FinancialSnapshot> {
  const [
    debts,
    fixedExpenses,
    reserves,
    goals,
    manualTxs,
    hiddenAccountIds,
    accountAliases,
    monthlyBudget,
  ] = await Promise.all([
    listDebts(),
    listFixedExpenses(),
    listReserves(),
    listGoals(),
    listManualTransactions(),
    listHiddenAccountIds(),
    listAccountAliases(),
    getMonthlyBudget(),
  ]);
  const hiddenSet = new Set(hiddenAccountIds);

  const configuredItems = parseConfiguredPluggyItems();
  const hasLivePluggy = isPluggyConfigured();
  const syncWarnings: string[] = [];

  let accounts: AccountSummary[] = [];
  let pluggyTransactions: TransactionItem[] = [];
  let investments: InvestmentItem[] = [];
  let mode: "live" | "demo" = "demo";
  let connectedInstitutions: string[] = [];

  if (hasLivePluggy) {
    try {
      const apiKey = await getPluggyApiKey();
      mode = "live";
      connectedInstitutions = configuredItems.map((i) => i.label);

      const fromDate = new Date();
      fromDate.setDate(fromDate.getDate() - 90);
      const fromStr = fromDate.toISOString().slice(0, 10);

      await Promise.all(
        configuredItems.map(async ({ label, itemId }) => {
          // 1. Accounts
          try {
            const accRes = await pluggyGet<{ results?: Array<Record<string, unknown>> }>(
              `/accounts?itemId=${encodeURIComponent(itemId)}`,
              apiKey
            );
            const itemAccounts = (accRes.results || []).map((a): AccountSummary => ({
              id: String(a.id),
              itemId,
              institutionName: label,
              name: String(a.name || a.marketingName || "Conta"),
              originalName: String(a.name || a.marketingName || "Conta"),
              accountNumber: buildAccountIdentifier(a),
              type: String(a.type || "BANK"),
              subtype: a.subtype ? String(a.subtype) : undefined,
              balance: Number(a.balance || 0),
              currencyCode: String(a.currencyCode || "BRL"),
            }));
            accounts.push(...itemAccounts);

            // 2. Transactions per account (Pluggy v2 cursor endpoint uses dateFrom)
            await Promise.all(
              itemAccounts.map(async (acc) => {
                try {
                  let nextEndpoint: string | null = `/v2/transactions?accountId=${encodeURIComponent(acc.id)}&dateFrom=${fromStr}`;
                  let pages = 0;
                  while (nextEndpoint && pages < 3) {
                    const txRes: { results?: Array<Record<string, unknown>>; next?: string | null } =
                      await pluggyGet<{ results?: Array<Record<string, unknown>>; next?: string | null }>(
                        nextEndpoint,
                        apiKey
                      );
                    const mapped = (txRes.results || []).map((t): TransactionItem => {
                      const rawAmount = Number(t.amount || 0);
                      const rawType = String(t.type || (rawAmount < 0 ? "DEBIT" : "CREDIT")).toUpperCase();
                      const isDebit = rawType === "DEBIT" || rawAmount < 0;
                      return {
                        id: String(t.id),
                        accountId: acc.id,
                        accountName: acc.name,
                        institutionName: label,
                        date: String(t.date || "").slice(0, 10),
                        description: String(t.description || t.descriptionRaw || "Lançamento"),
                        category: translateCategory(t.category ? String(t.category) : undefined),
                        amount: isDebit ? -Math.abs(rawAmount) : Math.abs(rawAmount),
                        type: isDebit ? "DEBIT" : "CREDIT",
                        source: "pluggy",
                      };
                    });
                    pluggyTransactions.push(...mapped);
                    pages += 1;
                    if (txRes.next) {
                      nextEndpoint = txRes.next.startsWith("/v2/transactions")
                        ? txRes.next
                        : `/v2/transactions${txRes.next.startsWith("?") ? txRes.next : `?${txRes.next}`}`;
                    } else {
                      nextEndpoint = null;
                    }
                  }
                } catch (err) {
                  syncWarnings.push(`Transações de ${label} (${acc.name}): ${(err as Error).message}`);
                }
              })
            );
          } catch (err) {
            syncWarnings.push(`Contas de ${label}: ${(err as Error).message}`);
          }

          // 3. Investments
          try {
            let invRes: { results?: Array<Record<string, unknown>> };
            try {
              invRes = await pluggyGet<{ results?: Array<Record<string, unknown>> }>(
                `/v2/investments?itemId=${encodeURIComponent(itemId)}`,
                apiKey
              );
            } catch {
              invRes = await pluggyGet<{ results?: Array<Record<string, unknown>> }>(
                `/investments?itemId=${encodeURIComponent(itemId)}`,
                apiKey
              );
            }
            const mappedInv = (invRes.results || []).map((inv): InvestmentItem => {
              const rawType = String(inv.type || "OTHER");
              const rawSubtype = inv.subtype ? String(inv.subtype) : undefined;
              const rawStatus = String(inv.status || "ACTIVE");
              return {
                id: String(inv.id),
                itemId,
                institutionName: label,
                name: String(inv.name || "Investimento"),
                rawType,
                rawSubtype,
                typeLabel: translateInvestmentType(rawType),
                subtypeLabel: rawSubtype ? translateInvestmentType(rawSubtype) : undefined,
                balance: Number(inv.balance || 0),
                status: rawStatus,
                statusLabel: translateInvestmentStatus(rawStatus),
              };
            });
            investments.push(...mappedInv);
          } catch {
            // Many bank items don't have investments; ignore silently
          }
        })
      );
    } catch (err) {
      syncWarnings.push(`Falha ao sincronizar Meu Pluggy: ${(err as Error).message}. Exibindo modo demonstração.`);
      const demo = getDemoData();
      accounts = demo.accounts;
      pluggyTransactions = demo.transactions;
      investments = demo.investments;
      mode = "demo";
      connectedInstitutions = ["Mercado Pago (Demo)", "Rico Investimentos (Demo)"];
    }
  } else {
    const demo = getDemoData();
    accounts = demo.accounts;
    pluggyTransactions = demo.transactions;
    investments = demo.investments;
    mode = "demo";
    connectedInstitutions = ["Mercado Pago (Demo)", "Rico Investimentos (Demo)"];
  }

  // Annotate aliases & hidden accounts and exclude hidden ones from active balances/transactions
  const allAccounts: AccountSummary[] = accounts.map((a) => {
    const customName = accountAliases[a.id];
    const originalName = a.originalName || a.name;
    return {
      ...a,
      originalName,
      customName: customName || undefined,
      name: customName || originalName,
      hidden: hiddenSet.has(a.id),
    };
  });
  const accountNameById = new Map(allAccounts.map((a) => [a.id, a.name]));
  const visibleAccounts = allAccounts.filter((a) => !a.hidden);

  // Merge manual transactions (excluding transactions from hidden accounts)
  const mappedManual: TransactionItem[] = manualTxs.map((m) => ({
    id: m.id,
    accountId: "manual",
    accountName: "Lançamento Manual",
    institutionName: "Manual",
    date: m.date,
    description: m.description,
    category: m.category,
    amount: m.type === "DEBIT" ? -Math.abs(m.amount) : Math.abs(m.amount),
    type: m.type,
    source: "manual",
  }));

  const visiblePluggyTxs = pluggyTransactions
    .filter((t) => !hiddenSet.has(t.accountId))
    .map((t) => ({
      ...t,
      accountName: accountNameById.get(t.accountId) || t.accountName,
    }));
  const transactions = [...mappedManual, ...visiblePluggyTxs]
    .map((tx) => ({
      ...tx,
      isInternalMovement: tx.source === "pluggy" ? isInternalMovementTx(tx) : false,
    }))
    .sort((a, b) => b.date.localeCompare(a.date));

  // Deterministic financial calculations (using visible accounts only)
  const availableBalance = Number(
    visibleAccounts
      .filter((a) => a.type.toUpperCase() !== "CREDIT")
      .reduce((sum, a) => sum + a.balance, 0)
      .toFixed(2)
  );

  const creditCardDebt = Number(
    visibleAccounts
      .filter((a) => a.type.toUpperCase() === "CREDIT")
      .reduce((sum, a) => sum + Math.abs(a.balance), 0)
      .toFixed(2)
  );

  const totalInvestments = Number(
    investments.reduce((sum, inv) => sum + Math.max(0, inv.balance), 0).toFixed(2)
  );

  const activeInvestments = Number(
    investments
      .filter((inv) => inv.statusLabel !== "Resgatado")
      .reduce((sum, inv) => sum + Math.max(0, inv.balance), 0)
      .toFixed(2)
  );

  const cutoff30 = new Date();
  cutoff30.setDate(cutoff30.getDate() - 30);

  const recent30 = transactions.filter((tx) => {
    if (tx.isInternalMovement) return false;
    const d = new Date(`${tx.date}T12:00:00`);
    return Number.isNaN(d.getTime()) || d >= cutoff30;
  });

  const monthlyExpenses = Number(
    recent30
      .filter((t) => t.type === "DEBIT" || t.amount < 0)
      .reduce((sum, t) => sum + Math.abs(t.amount), 0)
      .toFixed(2)
  );

  const monthlyIncome = Number(
    recent30
      .filter((t) => t.type === "CREDIT" && t.amount > 0)
      .reduce((sum, t) => sum + t.amount, 0)
      .toFixed(2)
  );

  const spendingByCategory = buildSpendingByCategory(transactions);
  const investmentsByClass = buildInvestmentsByClass(investments);
  const monthlySeries = buildMonthlySeries(transactions);
  const recurringExpenses = detectRecurringExpenses(transactions);

  const debitRecent = recent30.filter((t) => t.type === "DEBIT" || t.amount < 0);
  const largestExpense =
    debitRecent.length > 0
      ? debitRecent.reduce((max, t) =>
          Math.abs(t.amount) > Math.abs(max.amount) ? t : max
        )
      : null;

  const largestCategory = spendingByCategory.length > 0 ? spendingByCategory[0] : null;

  const activeDebts = debts.filter((d) => d.status === "active");
  const monthlyDebtCommitment = Number(
    activeDebts.reduce((sum, d) => sum + d.monthlyInstallment, 0).toFixed(2)
  );
  const totalDebtRemaining = Number(
    activeDebts.reduce((sum, d) => sum + d.remainingAmount, 0).toFixed(2)
  );

  const currentMonthKey = new Date().toISOString().slice(0, 7);
  const monthlyFixedExpenses = Number(
    fixedExpenses.reduce((sum, f) => sum + f.amount, 0).toFixed(2)
  );
  const monthlyFixedPaid = Number(
    fixedExpenses
      .filter((f) => f.paidMonth === currentMonthKey)
      .reduce((sum, f) => sum + f.amount, 0)
      .toFixed(2)
  );
  const monthlyTotalCommitment = Number(
    (monthlyFixedExpenses + monthlyDebtCommitment).toFixed(2)
  );
  const totalReserves = Number(
    reserves.reduce((sum, r) => sum + Math.max(0, r.balance), 0).toFixed(2)
  );

  const unpaidFixed = Math.max(0, monthlyFixedExpenses - monthlyFixedPaid);
  const freeCashflow = Number(
    (availableBalance + totalReserves - creditCardDebt - monthlyDebtCommitment - unpaidFixed).toFixed(2)
  );

  return {
    mode,
    persistenceMode: getPersistenceMode(),
    connectedInstitutions,
    availableBalance,
    creditCardDebt,
    totalInvestments,
    activeInvestments,
    monthlyExpenses,
    monthlyIncome,
    monthlyBudget,
    monthlyDebtCommitment,
    monthlyFixedExpenses,
    monthlyFixedPaid,
    monthlyTotalCommitment,
    totalReserves,
    totalDebtRemaining,
    freeCashflow,
    accounts: visibleAccounts,
    allAccounts,
    transactions,
    investments,
    investmentsByClass,
    spendingByCategory,
    monthlySeries,
    largestExpense,
    largestCategory,
    recurringExpenses,
    debts,
    fixedExpenses,
    reserves,
    goals,
    upcomingDueDebts: computeUpcomingDueDebts(debts),
    upcomingBills: computeUpcomingBills(debts, fixedExpenses),
    lastSyncedAt: new Date().toISOString(),
    syncWarnings,
  };
}

export async function fetchPluggyIncidents(): Promise<IncidentItem[]> {
  try {
    const res = await fetch(PLUGGY_MCP_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name: "check_incidents", arguments: {} },
      }),
      cache: "no-store",
    });

    if (!res.ok) return [];
    const text = await res.text();
    const jsonLine = text
      .split("\n")
      .map((l) => l.replace(/^data:\s*/, "").trim())
      .find((l) => l.startsWith("{"));

    if (!jsonLine) return [];
    const parsed = JSON.parse(jsonLine) as {
      result?: { content?: Array<{ text?: string }> };
    };
    const rawContent = parsed.result?.content?.[0]?.text;
    if (!rawContent) return [];

    const payload = JSON.parse(rawContent) as
      | Array<Record<string, unknown>>
      | { incidents?: Array<Record<string, unknown>> };
    const list = Array.isArray(payload) ? payload : payload.incidents || [];

    return list.slice(0, 15).map((inc, idx): IncidentItem => {
      const title = String(inc.name || inc.title || inc.description || "Incidente");
      const extractedBank =
        String(inc.connectorName || inc.institution || "") ||
        (title.includes("—")
          ? title.split("—").pop()?.trim()
          : title.includes("–")
            ? title.split("–")[0]?.trim()
            : title.slice(0, 36));
      return {
        id: String(inc.id || `inc-${idx}`),
        bankName: extractedBank || "Instituição",
        severity: translateIncidentStatus(String(inc.impact || inc.severity || "degraded")),
        status: translateIncidentStatus(String(inc.status || "investigating")),
        description: title,
        updatedAt: String(inc.updated_at || inc.updatedAt || new Date().toISOString()),
      };
    });
  } catch {
    return [];
  }
}

export function filterTransactionsByCategories(
  transactions: TransactionItem[],
  query: string
): { matchedCategories: string[]; filtered: TransactionItem[]; total: number } {
  const normQuery = normalizeText(query);
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - 30);

  const uniqueCats = Array.from(new Set(transactions.map((t) => t.category).filter(Boolean)));
  const matchedCategories = uniqueCats.filter((cat) => {
    const normCat = normalizeText(cat);
    return normCat.length >= 3 && normQuery.includes(normCat);
  });

  if (matchedCategories.length === 0) {
    return { matchedCategories: [], filtered: [], total: 0 };
  }

  const matchedSet = new Set(matchedCategories.map((c) => normalizeText(c)));
  const filtered = transactions.filter((t) => {
    if (t.isInternalMovement) return false;
    if (t.type !== "DEBIT" && t.amount >= 0) return false;
    const d = new Date(`${t.date}T12:00:00`);
    if (!Number.isNaN(d.getTime()) && d < cutoff) return false;
    return matchedSet.has(normalizeText(t.category));
  });

  const total = Number(
    filtered.reduce((sum, t) => sum + Math.abs(t.amount), 0).toFixed(2)
  );
  return { matchedCategories, filtered, total };
}
