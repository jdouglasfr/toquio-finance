import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import { neon } from "@neondatabase/serverless";
import type {
  DebtItem,
  FixedExpenseItem,
  GoalItem,
  ManualTransaction,
  PortfolioPillar,
  ReserveItem,
  TargetPortfolioAsset,
  WatchlistItem,
} from "./types";

interface LocalStore {
  debts: DebtItem[];
  fixedExpenses: FixedExpenseItem[];
  reserves: ReserveItem[];
  goals: GoalItem[];
  manualTransactions: ManualTransaction[];
  hiddenAccountIds: string[];
  accountAliases: Record<string, string>;
  monthlyBudget: number | null;
  watchlist?: WatchlistItem[];
  watchlistSeeded?: boolean;
  targetPortfolio?: TargetPortfolioAsset[];
}

const DATA_DIR = path.join(process.cwd(), ".data");
const DATA_FILE = path.join(DATA_DIR, "toquio-store.json");

let memoryStore: LocalStore = {
  debts: [],
  fixedExpenses: [],
  reserves: [],
  goals: [],
  manualTransactions: [],
  hiddenAccountIds: [],
  accountAliases: {},
  monthlyBudget: null,
};

let tablesInitPromise: Promise<void> | null = null;

function getDatabaseUrl(): string | undefined {
  return process.env.DATABASE_URL || process.env.POSTGRES_URL;
}

export function getPersistenceMode(): "postgres" | "local" | "memory" {
  if (getDatabaseUrl()) return "postgres";
  if (process.env.VERCEL) return "memory";
  return "local";
}

async function ensurePostgresTables() {
  const url = getDatabaseUrl();
  if (!url) return;
  if (!tablesInitPromise) {
    tablesInitPromise = (async () => {
      const sql = neon(url);
      await sql`
        CREATE TABLE IF NOT EXISTS toquio_debts (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          creditor TEXT NOT NULL DEFAULT '',
          category TEXT NOT NULL DEFAULT 'Outro',
          total_amount DOUBLE PRECISION NOT NULL DEFAULT 0,
          remaining_amount DOUBLE PRECISION NOT NULL DEFAULT 0,
          monthly_installment DOUBLE PRECISION NOT NULL DEFAULT 0,
          paid_installments INTEGER NOT NULL DEFAULT 0,
          total_installments INTEGER NOT NULL DEFAULT 1,
          due_day INTEGER NOT NULL DEFAULT 10,
          status TEXT NOT NULL DEFAULT 'active',
          notes TEXT DEFAULT '',
          created_at TEXT NOT NULL
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS toquio_goals (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          category TEXT NOT NULL DEFAULT 'Outro',
          target_amount DOUBLE PRECISION NOT NULL DEFAULT 0,
          current_amount DOUBLE PRECISION NOT NULL DEFAULT 0,
          target_date TEXT NOT NULL,
          priority TEXT NOT NULL DEFAULT 'media',
          notes TEXT DEFAULT '',
          created_at TEXT NOT NULL
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS toquio_manual_transactions (
          id TEXT PRIMARY KEY,
          description TEXT NOT NULL,
          amount DOUBLE PRECISION NOT NULL DEFAULT 0,
          type TEXT NOT NULL DEFAULT 'DEBIT',
          category TEXT NOT NULL DEFAULT 'Outros',
          date TEXT NOT NULL,
          notes TEXT DEFAULT '',
          created_at TEXT NOT NULL
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS toquio_hidden_accounts (
          account_id TEXT PRIMARY KEY,
          created_at TEXT NOT NULL
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS toquio_account_aliases (
          account_id TEXT PRIMARY KEY,
          alias TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS toquio_settings (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS toquio_fixed_expenses (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          category TEXT NOT NULL DEFAULT 'Outro',
          amount DOUBLE PRECISION NOT NULL DEFAULT 0,
          due_day INTEGER NOT NULL DEFAULT 10,
          paid_month TEXT,
          created_at TEXT NOT NULL
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS toquio_reserves (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          institution TEXT NOT NULL DEFAULT '',
          balance DOUBLE PRECISION NOT NULL DEFAULT 0,
          updated_at TEXT NOT NULL
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS toquio_watchlist (
          id TEXT PRIMARY KEY,
          symbol TEXT NOT NULL,
          label TEXT NOT NULL,
          category TEXT NOT NULL DEFAULT 'Ações BR',
          created_at TEXT NOT NULL
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS toquio_target_portfolio (
          id TEXT PRIMARY KEY,
          portfolio_name TEXT NOT NULL DEFAULT 'Enxuta',
          pillar TEXT NOT NULL DEFAULT 'Ações',
          ticker TEXT NOT NULL,
          name TEXT NOT NULL,
          target_weight_pct DOUBLE PRECISION NOT NULL DEFAULT 0,
          ceiling_price DOUBLE PRECISION,
          reference_note TEXT NOT NULL DEFAULT '',
          expected_dy_pct DOUBLE PRECISION,
          tv_symbol TEXT NOT NULL DEFAULT '',
          owned BOOLEAN NOT NULL DEFAULT FALSE,
          quantity DOUBLE PRECISION NOT NULL DEFAULT 0,
          manual_value DOUBLE PRECISION NOT NULL DEFAULT 0,
          notes TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL
        )
      `;
      await sql`ALTER TABLE toquio_target_portfolio ADD COLUMN IF NOT EXISTS quantity DOUBLE PRECISION NOT NULL DEFAULT 0`;
      await sql`ALTER TABLE toquio_target_portfolio ADD COLUMN IF NOT EXISTS manual_value DOUBLE PRECISION NOT NULL DEFAULT 0`;
    })().catch((err) => {
      tablesInitPromise = null;
      throw err;
    });
  }
  return tablesInitPromise;
}

async function readLocalStore(): Promise<LocalStore> {
  if (getPersistenceMode() === "memory") return memoryStore;
  try {
    const raw = await fs.readFile(DATA_FILE, "utf8");
    const parsed = JSON.parse(raw) as Partial<LocalStore>;
    return {
      debts: Array.isArray(parsed.debts) ? parsed.debts : [],
      fixedExpenses: Array.isArray(parsed.fixedExpenses) ? parsed.fixedExpenses : [],
      reserves: Array.isArray(parsed.reserves) ? parsed.reserves : [],
      goals: Array.isArray(parsed.goals) ? parsed.goals : [],
      manualTransactions: Array.isArray(parsed.manualTransactions)
        ? parsed.manualTransactions
        : [],
      hiddenAccountIds: Array.isArray(parsed.hiddenAccountIds)
        ? parsed.hiddenAccountIds
        : [],
      accountAliases:
        parsed.accountAliases && typeof parsed.accountAliases === "object"
          ? parsed.accountAliases
          : {},
      monthlyBudget:
        typeof parsed.monthlyBudget === "number" && Number.isFinite(parsed.monthlyBudget)
          ? parsed.monthlyBudget
          : null,
    };
  } catch {
    return {
      debts: [],
      fixedExpenses: [],
      reserves: [],
      goals: [],
      manualTransactions: [],
      hiddenAccountIds: [],
      accountAliases: {},
      monthlyBudget: null,
    };
  }
}

async function writeLocalStore(store: LocalStore): Promise<void> {
  if (getPersistenceMode() === "memory") {
    memoryStore = store;
    return;
  }
  try {
    await fs.mkdir(DATA_DIR, { recursive: true });
    await fs.writeFile(DATA_FILE, JSON.stringify(store, null, 2), "utf8");
  } catch {
    memoryStore = store;
  }
}

// ---------------- DEBTS ----------------

export async function listDebts(): Promise<DebtItem[]> {
  const url = getDatabaseUrl();
  if (url) {
    await ensurePostgresTables();
    const sql = neon(url);
    const rows = await sql`SELECT * FROM toquio_debts ORDER BY created_at DESC`;
    return rows.map((r) => ({
      id: String(r.id),
      name: String(r.name),
      creditor: String(r.creditor || ""),
      category: (r.category || "Outro") as DebtItem["category"],
      totalAmount: Number(r.total_amount || 0),
      remainingAmount: Number(r.remaining_amount || 0),
      monthlyInstallment: Number(r.monthly_installment || 0),
      paidInstallments: Number(r.paid_installments || 0),
      totalInstallments: Number(r.total_installments || 1),
      dueDay: Number(r.due_day || 10),
      status: (r.status === "paid_off" ? "paid_off" : "active") as DebtItem["status"],
      notes: String(r.notes || ""),
      createdAt: String(r.created_at),
    }));
  }
  const store = await readLocalStore();
  return store.debts;
}

export async function createDebt(
  input: Omit<DebtItem, "id" | "createdAt" | "status">
): Promise<DebtItem> {
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const status: DebtItem["status"] =
    input.remainingAmount <= 0 || input.paidInstallments >= input.totalInstallments
      ? "paid_off"
      : "active";
  const item: DebtItem = { ...input, id, status, createdAt };

  const url = getDatabaseUrl();
  if (url) {
    await ensurePostgresTables();
    const sql = neon(url);
    await sql`
      INSERT INTO toquio_debts (
        id, name, creditor, category, total_amount, remaining_amount,
        monthly_installment, paid_installments, total_installments, due_day, status, notes, created_at
      ) VALUES (
        ${item.id}, ${item.name}, ${item.creditor}, ${item.category}, ${item.totalAmount},
        ${item.remainingAmount}, ${item.monthlyInstallment}, ${item.paidInstallments},
        ${item.totalInstallments}, ${item.dueDay}, ${item.status}, ${item.notes || ""}, ${item.createdAt}
      )
    `;
    return item;
  }

  const store = await readLocalStore();
  store.debts.unshift(item);
  await writeLocalStore(store);
  return item;
}

export async function payDebtInstallment(id: string): Promise<DebtItem | null> {
  const debts = await listDebts();
  const target = debts.find((d) => d.id === id);
  if (!target) return null;

  const nextPaid = Math.min(target.totalInstallments, target.paidInstallments + 1);
  const nextRemaining = Math.max(0, Number((target.remainingAmount - target.monthlyInstallment).toFixed(2)));
  const nextStatus: DebtItem["status"] =
    nextRemaining <= 0 || nextPaid >= target.totalInstallments ? "paid_off" : "active";

  const updated: DebtItem = {
    ...target,
    paidInstallments: nextPaid,
    remainingAmount: nextRemaining,
    status: nextStatus,
  };

  const url = getDatabaseUrl();
  if (url) {
    await ensurePostgresTables();
    const sql = neon(url);
    await sql`
      UPDATE toquio_debts
      SET paid_installments = ${updated.paidInstallments},
          remaining_amount = ${updated.remainingAmount},
          status = ${updated.status}
      WHERE id = ${id}
    `;
    return updated;
  }

  const store = await readLocalStore();
  store.debts = store.debts.map((d) => (d.id === id ? updated : d));
  await writeLocalStore(store);
  return updated;
}

export async function deleteDebt(id: string): Promise<void> {
  const url = getDatabaseUrl();
  if (url) {
    await ensurePostgresTables();
    const sql = neon(url);
    await sql`DELETE FROM toquio_debts WHERE id = ${id}`;
    return;
  }
  const store = await readLocalStore();
  store.debts = store.debts.filter((d) => d.id !== id);
  await writeLocalStore(store);
}

// ---------------- GOALS ----------------

export async function listGoals(): Promise<GoalItem[]> {
  const url = getDatabaseUrl();
  if (url) {
    await ensurePostgresTables();
    const sql = neon(url);
    const rows = await sql`SELECT * FROM toquio_goals ORDER BY created_at DESC`;
    return rows.map((r) => ({
      id: String(r.id),
      name: String(r.name),
      category: (r.category || "Outro") as GoalItem["category"],
      targetAmount: Number(r.target_amount || 0),
      currentAmount: Number(r.current_amount || 0),
      targetDate: String(r.target_date),
      priority: (r.priority || "media") as GoalItem["priority"],
      notes: String(r.notes || ""),
      createdAt: String(r.created_at),
    }));
  }
  const store = await readLocalStore();
  return store.goals;
}

export async function createGoal(
  input: Omit<GoalItem, "id" | "createdAt">
): Promise<GoalItem> {
  const item: GoalItem = {
    ...input,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
  };

  const url = getDatabaseUrl();
  if (url) {
    await ensurePostgresTables();
    const sql = neon(url);
    await sql`
      INSERT INTO toquio_goals (
        id, name, category, target_amount, current_amount, target_date, priority, notes, created_at
      ) VALUES (
        ${item.id}, ${item.name}, ${item.category}, ${item.targetAmount},
        ${item.currentAmount}, ${item.targetDate}, ${item.priority}, ${item.notes || ""}, ${item.createdAt}
      )
    `;
    return item;
  }

  const store = await readLocalStore();
  store.goals.unshift(item);
  await writeLocalStore(store);
  return item;
}

export async function addGoalContribution(
  id: string,
  amount: number
): Promise<GoalItem | null> {
  const goals = await listGoals();
  const target = goals.find((g) => g.id === id);
  if (!target) return null;

  const updated: GoalItem = {
    ...target,
    currentAmount: Math.max(0, Number((target.currentAmount + amount).toFixed(2))),
  };

  const url = getDatabaseUrl();
  if (url) {
    await ensurePostgresTables();
    const sql = neon(url);
    await sql`
      UPDATE toquio_goals
      SET current_amount = ${updated.currentAmount}
      WHERE id = ${id}
    `;
    return updated;
  }

  const store = await readLocalStore();
  store.goals = store.goals.map((g) => (g.id === id ? updated : g));
  await writeLocalStore(store);
  return updated;
}

export async function deleteGoal(id: string): Promise<void> {
  const url = getDatabaseUrl();
  if (url) {
    await ensurePostgresTables();
    const sql = neon(url);
    await sql`DELETE FROM toquio_goals WHERE id = ${id}`;
    return;
  }
  const store = await readLocalStore();
  store.goals = store.goals.filter((g) => g.id !== id);
  await writeLocalStore(store);
}

// ---------------- MANUAL TRANSACTIONS ----------------

export async function listManualTransactions(): Promise<ManualTransaction[]> {
  const url = getDatabaseUrl();
  if (url) {
    await ensurePostgresTables();
    const sql = neon(url);
    const rows = await sql`SELECT * FROM toquio_manual_transactions ORDER BY date DESC, created_at DESC`;
    return rows.map((r) => ({
      id: String(r.id),
      description: String(r.description),
      amount: Number(r.amount || 0),
      type: (r.type === "CREDIT" ? "CREDIT" : "DEBIT") as ManualTransaction["type"],
      category: String(r.category || "Outros"),
      date: String(r.date),
      notes: String(r.notes || ""),
      createdAt: String(r.created_at),
    }));
  }
  const store = await readLocalStore();
  return store.manualTransactions;
}

export async function createManualTransaction(
  input: Omit<ManualTransaction, "id" | "createdAt">
): Promise<ManualTransaction> {
  const item: ManualTransaction = {
    ...input,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
  };

  const url = getDatabaseUrl();
  if (url) {
    await ensurePostgresTables();
    const sql = neon(url);
    await sql`
      INSERT INTO toquio_manual_transactions (
        id, description, amount, type, category, date, notes, created_at
      ) VALUES (
        ${item.id}, ${item.description}, ${item.amount}, ${item.type},
        ${item.category}, ${item.date}, ${item.notes || ""}, ${item.createdAt}
      )
    `;
    return item;
  }

  const store = await readLocalStore();
  store.manualTransactions.unshift(item);
  await writeLocalStore(store);
  return item;
}

export async function deleteManualTransaction(id: string): Promise<void> {
  const url = getDatabaseUrl();
  if (url) {
    await ensurePostgresTables();
    const sql = neon(url);
    await sql`DELETE FROM toquio_manual_transactions WHERE id = ${id}`;
    return;
  }
  const store = await readLocalStore();
  store.manualTransactions = store.manualTransactions.filter((t) => t.id !== id);
  await writeLocalStore(store);
}

// ---------------- HIDDEN ACCOUNTS ----------------

export async function listHiddenAccountIds(): Promise<string[]> {
  const url = getDatabaseUrl();
  if (url) {
    await ensurePostgresTables();
    const sql = neon(url);
    const rows = await sql`SELECT account_id FROM toquio_hidden_accounts`;
    return rows.map((r) => String(r.account_id));
  }
  const store = await readLocalStore();
  return store.hiddenAccountIds;
}

export async function setAccountHidden(accountId: string, hidden: boolean): Promise<string[]> {
  const url = getDatabaseUrl();
  if (url) {
    await ensurePostgresTables();
    const sql = neon(url);
    if (hidden) {
      await sql`
        INSERT INTO toquio_hidden_accounts (account_id, created_at)
        VALUES (${accountId}, ${new Date().toISOString()})
        ON CONFLICT (account_id) DO NOTHING
      `;
    } else {
      await sql`DELETE FROM toquio_hidden_accounts WHERE account_id = ${accountId}`;
    }
    return listHiddenAccountIds();
  }
  const store = await readLocalStore();
  const set = new Set(store.hiddenAccountIds);
  if (hidden) set.add(accountId);
  else set.delete(accountId);
  store.hiddenAccountIds = Array.from(set);
  await writeLocalStore(store);
  return store.hiddenAccountIds;
}

// ---------------- ACCOUNT ALIASES ----------------

export async function listAccountAliases(): Promise<Record<string, string>> {
  const url = getDatabaseUrl();
  if (url) {
    await ensurePostgresTables();
    const sql = neon(url);
    const rows = await sql`SELECT account_id, alias FROM toquio_account_aliases`;
    const map: Record<string, string> = {};
    for (const r of rows) {
      map[String(r.account_id)] = String(r.alias);
    }
    return map;
  }
  const store = await readLocalStore();
  return store.accountAliases;
}

export async function setAccountAlias(
  accountId: string,
  alias: string
): Promise<Record<string, string>> {
  const clean = alias.trim().slice(0, 60);
  const url = getDatabaseUrl();
  if (url) {
    await ensurePostgresTables();
    const sql = neon(url);
    if (clean) {
      await sql`
        INSERT INTO toquio_account_aliases (account_id, alias, updated_at)
        VALUES (${accountId}, ${clean}, ${new Date().toISOString()})
        ON CONFLICT (account_id) DO UPDATE SET alias = ${clean}, updated_at = ${new Date().toISOString()}
      `;
    } else {
      await sql`DELETE FROM toquio_account_aliases WHERE account_id = ${accountId}`;
    }
    return listAccountAliases();
  }
  const store = await readLocalStore();
  if (clean) store.accountAliases[accountId] = clean;
  else delete store.accountAliases[accountId];
  await writeLocalStore(store);
  return store.accountAliases;
}

// ---------------- USER SETTINGS (MONTHLY BUDGET) ----------------

export async function getMonthlyBudget(): Promise<number | null> {
  const url = getDatabaseUrl();
  if (url) {
    await ensurePostgresTables();
    const sql = neon(url);
    const rows = await sql`SELECT value FROM toquio_settings WHERE key = 'monthly_budget'`;
    if (rows.length === 0) return null;
    const num = Number(rows[0].value);
    return Number.isFinite(num) && num > 0 ? num : null;
  }
  const store = await readLocalStore();
  return store.monthlyBudget;
}

export async function setMonthlyBudget(budget: number | null): Promise<number | null> {
  const clean =
    budget !== null && Number.isFinite(budget) && budget > 0
      ? Number(budget.toFixed(2))
      : null;
  const url = getDatabaseUrl();
  if (url) {
    await ensurePostgresTables();
    const sql = neon(url);
    if (clean !== null) {
      await sql`
        INSERT INTO toquio_settings (key, value, updated_at)
        VALUES ('monthly_budget', ${String(clean)}, ${new Date().toISOString()})
        ON CONFLICT (key) DO UPDATE SET value = ${String(clean)}, updated_at = ${new Date().toISOString()}
      `;
    } else {
      await sql`DELETE FROM toquio_settings WHERE key = 'monthly_budget'`;
    }
    return clean;
  }
  const store = await readLocalStore();
  store.monthlyBudget = clean;
  await writeLocalStore(store);
  return clean;
}

// ---------------- FIXED MONTHLY EXPENSES ----------------

export async function listFixedExpenses(): Promise<FixedExpenseItem[]> {
  const url = getDatabaseUrl();
  if (url) {
    await ensurePostgresTables();
    const sql = neon(url);
    const rows = await sql`SELECT * FROM toquio_fixed_expenses ORDER BY due_day ASC, created_at DESC`;
    return rows.map((r) => ({
      id: String(r.id),
      name: String(r.name),
      category: (r.category || "Outro") as FixedExpenseItem["category"],
      amount: Number(r.amount || 0),
      dueDay: Number(r.due_day || 10),
      paidMonth: r.paid_month ? String(r.paid_month) : null,
      createdAt: String(r.created_at),
    }));
  }
  const store = await readLocalStore();
  return [...store.fixedExpenses].sort((a, b) => a.dueDay - b.dueDay);
}

export async function createFixedExpense(
  input: Omit<FixedExpenseItem, "id" | "createdAt" | "paidMonth">
): Promise<FixedExpenseItem> {
  const item: FixedExpenseItem = {
    ...input,
    id: crypto.randomUUID(),
    paidMonth: null,
    createdAt: new Date().toISOString(),
  };
  const url = getDatabaseUrl();
  if (url) {
    await ensurePostgresTables();
    const sql = neon(url);
    await sql`
      INSERT INTO toquio_fixed_expenses (id, name, category, amount, due_day, paid_month, created_at)
      VALUES (${item.id}, ${item.name}, ${item.category}, ${item.amount}, ${item.dueDay}, ${null}, ${item.createdAt})
    `;
    return item;
  }
  const store = await readLocalStore();
  store.fixedExpenses.push(item);
  await writeLocalStore(store);
  return item;
}

export async function toggleFixedExpensePaid(
  id: string,
  monthKey: string
): Promise<FixedExpenseItem | null> {
  const list = await listFixedExpenses();
  const target = list.find((f) => f.id === id);
  if (!target) return null;
  const nextPaidMonth = target.paidMonth === monthKey ? null : monthKey;
  const updated: FixedExpenseItem = { ...target, paidMonth: nextPaidMonth };

  const url = getDatabaseUrl();
  if (url) {
    await ensurePostgresTables();
    const sql = neon(url);
    await sql`UPDATE toquio_fixed_expenses SET paid_month = ${nextPaidMonth} WHERE id = ${id}`;
    return updated;
  }
  const store = await readLocalStore();
  store.fixedExpenses = store.fixedExpenses.map((f) => (f.id === id ? updated : f));
  await writeLocalStore(store);
  return updated;
}

export async function deleteFixedExpense(id: string): Promise<void> {
  const url = getDatabaseUrl();
  if (url) {
    await ensurePostgresTables();
    const sql = neon(url);
    await sql`DELETE FROM toquio_fixed_expenses WHERE id = ${id}`;
    return;
  }
  const store = await readLocalStore();
  store.fixedExpenses = store.fixedExpenses.filter((f) => f.id !== id);
  await writeLocalStore(store);
}

// ---------------- EXTERNAL RESERVES / COFRINHOS ----------------

export async function listReserves(): Promise<ReserveItem[]> {
  const url = getDatabaseUrl();
  if (url) {
    await ensurePostgresTables();
    const sql = neon(url);
    const rows = await sql`SELECT * FROM toquio_reserves ORDER BY updated_at DESC`;
    return rows.map((r) => ({
      id: String(r.id),
      name: String(r.name),
      institution: String(r.institution || ""),
      balance: Number(r.balance || 0),
      updatedAt: String(r.updated_at),
    }));
  }
  const store = await readLocalStore();
  return store.reserves;
}

export async function createReserve(
  input: Omit<ReserveItem, "id" | "updatedAt">
): Promise<ReserveItem> {
  const item: ReserveItem = {
    ...input,
    id: crypto.randomUUID(),
    updatedAt: new Date().toISOString(),
  };
  const url = getDatabaseUrl();
  if (url) {
    await ensurePostgresTables();
    const sql = neon(url);
    await sql`
      INSERT INTO toquio_reserves (id, name, institution, balance, updated_at)
      VALUES (${item.id}, ${item.name}, ${item.institution}, ${item.balance}, ${item.updatedAt})
    `;
    return item;
  }
  const store = await readLocalStore();
  store.reserves.unshift(item);
  await writeLocalStore(store);
  return item;
}

export async function updateReserveBalance(
  id: string,
  balance: number
): Promise<ReserveItem | null> {
  const list = await listReserves();
  const target = list.find((r) => r.id === id);
  if (!target) return null;
  const updated: ReserveItem = {
    ...target,
    balance: Math.max(0, Number(balance.toFixed(2))),
    updatedAt: new Date().toISOString(),
  };
  const url = getDatabaseUrl();
  if (url) {
    await ensurePostgresTables();
    const sql = neon(url);
    await sql`
      UPDATE toquio_reserves SET balance = ${updated.balance}, updated_at = ${updated.updatedAt}
      WHERE id = ${id}
    `;
    return updated;
  }
  const store = await readLocalStore();
  store.reserves = store.reserves.map((r) => (r.id === id ? updated : r));
  await writeLocalStore(store);
  return updated;
}

export async function deleteReserve(id: string): Promise<void> {
  const url = getDatabaseUrl();
  if (url) {
    await ensurePostgresTables();
    const sql = neon(url);
    await sql`DELETE FROM toquio_reserves WHERE id = ${id}`;
    return;
  }
  const store = await readLocalStore();
  store.reserves = store.reserves.filter((r) => r.id !== id);
  await writeLocalStore(store);
}

const DEFAULT_WATCHLIST: Array<Omit<WatchlistItem, "id" | "createdAt">> = [
  { symbol: "BMFBOVESPA:IBOV", label: "Ibovespa", category: "Índices" },
  { symbol: "FX_IDC:USDBRL", label: "Dólar (USD/BRL)", category: "Câmbio" },
  { symbol: "BINANCE:BTCUSDT", label: "Bitcoin", category: "Cripto" },
  { symbol: "BMFBOVESPA:PETR4", label: "PETR4", category: "Ações BR" },
  { symbol: "BMFBOVESPA:MXRF11", label: "MXRF11", category: "FIIs" },
  { symbol: "NASDAQ:NVDA", label: "NVIDIA", category: "Exterior" },
];

export async function listWatchlist(): Promise<WatchlistItem[]> {
  const url = getDatabaseUrl();
  if (url) {
    await ensurePostgresTables();
    const sql = neon(url);
    const seededRows = await sql`SELECT value FROM toquio_settings WHERE key = 'watchlist_seeded'`;
    const rows = await sql`SELECT * FROM toquio_watchlist ORDER BY created_at ASC`;
    if (rows.length === 0 && seededRows.length === 0) {
      const now = Date.now();
      const seeded: WatchlistItem[] = [];
      for (let i = 0; i < DEFAULT_WATCHLIST.length; i++) {
        const d = DEFAULT_WATCHLIST[i];
        const item: WatchlistItem = {
          ...d,
          id: crypto.randomUUID(),
          createdAt: new Date(now + i).toISOString(),
        };
        await sql`
          INSERT INTO toquio_watchlist (id, symbol, label, category, created_at)
          VALUES (${item.id}, ${item.symbol}, ${item.label}, ${item.category}, ${item.createdAt})
        `;
        seeded.push(item);
      }
      await sql`
        INSERT INTO toquio_settings (key, value, updated_at)
        VALUES ('watchlist_seeded', '1', ${new Date().toISOString()})
        ON CONFLICT (key) DO NOTHING
      `;
      return seeded;
    }
    return rows.map((r) => ({
      id: String(r.id),
      symbol: String(r.symbol),
      label: String(r.label),
      category: (String(r.category || "Ações BR") as WatchlistItem["category"]),
      createdAt: String(r.created_at),
    }));
  }
  const store = await readLocalStore();
  if (!store.watchlistSeeded && (!store.watchlist || store.watchlist.length === 0)) {
    const now = Date.now();
    store.watchlist = DEFAULT_WATCHLIST.map((d, i) => ({
      ...d,
      id: crypto.randomUUID(),
      createdAt: new Date(now + i).toISOString(),
    }));
    store.watchlistSeeded = true;
    await writeLocalStore(store);
  }
  return store.watchlist || [];
}

export async function addWatchlistItem(
  input: Omit<WatchlistItem, "id" | "createdAt">
): Promise<WatchlistItem> {
  const normalizedSymbol = input.symbol.trim().toUpperCase();
  const existing = await listWatchlist();
  const dup = existing.find((w) => w.symbol.toUpperCase() === normalizedSymbol);
  if (dup) return dup;

  const item: WatchlistItem = {
    id: crypto.randomUUID(),
    symbol: normalizedSymbol,
    label: input.label.trim() || normalizedSymbol,
    category: input.category,
    createdAt: new Date().toISOString(),
  };

  const url = getDatabaseUrl();
  if (url) {
    await ensurePostgresTables();
    const sql = neon(url);
    await sql`
      INSERT INTO toquio_watchlist (id, symbol, label, category, created_at)
      VALUES (${item.id}, ${item.symbol}, ${item.label}, ${item.category}, ${item.createdAt})
    `;
    return item;
  }
  const store = await readLocalStore();
  store.watchlist = [...(store.watchlist || []), item];
  store.watchlistSeeded = true;
  await writeLocalStore(store);
  return item;
}

export async function deleteWatchlistItem(id: string): Promise<void> {
  const url = getDatabaseUrl();
  if (url) {
    await ensurePostgresTables();
    const sql = neon(url);
    await sql`DELETE FROM toquio_watchlist WHERE id = ${id}`;
    return;
  }
  const store = await readLocalStore();
  store.watchlist = (store.watchlist || []).filter((w) => w.id !== id);
  await writeLocalStore(store);
}

export async function listTargetPortfolio(): Promise<TargetPortfolioAsset[]> {
  const url = getDatabaseUrl();
  if (url) {
    await ensurePostgresTables();
    const sql = neon(url);
    const rows = await sql`
      SELECT * FROM toquio_target_portfolio
      ORDER BY portfolio_name ASC, pillar ASC, target_weight_pct DESC, ticker ASC
    `;
    return rows.map((r) => ({
      id: String(r.id),
      portfolioName: String(r.portfolio_name || "Enxuta"),
      pillar: String(r.pillar || "Ações") as PortfolioPillar,
      ticker: String(r.ticker),
      name: String(r.name),
      targetWeightPct: Number(r.target_weight_pct || 0),
      ceilingPrice: r.ceiling_price !== null && r.ceiling_price !== undefined ? Number(r.ceiling_price) : null,
      referenceNote: String(r.reference_note || ""),
      expectedDyPct:
        r.expected_dy_pct !== null && r.expected_dy_pct !== undefined
          ? Number(r.expected_dy_pct)
          : null,
      tvSymbol: String(r.tv_symbol || ""),
      owned: Boolean(r.owned),
      quantity: Number(r.quantity || 0),
      manualValue: Number(r.manual_value || 0),
      notes: String(r.notes || ""),
      createdAt: String(r.created_at),
    }));
  }
  const store = await readLocalStore();
  return (store.targetPortfolio || []).map((a) => ({
    ...a,
    quantity: Number(a.quantity || 0),
    manualValue: Number(a.manualValue || 0),
  }));
}

export async function createTargetPortfolioAsset(
  input: Omit<TargetPortfolioAsset, "id" | "createdAt">
): Promise<TargetPortfolioAsset> {
  const item: TargetPortfolioAsset = {
    ...input,
    id: crypto.randomUUID(),
    ticker: input.ticker.trim().toUpperCase(),
    name: input.name.trim(),
    quantity: Math.max(0, Number(input.quantity || 0)),
    manualValue: Math.max(0, Number(input.manualValue || 0)),
    createdAt: new Date().toISOString(),
  };
  const url = getDatabaseUrl();
  if (url) {
    await ensurePostgresTables();
    const sql = neon(url);
    await sql`
      INSERT INTO toquio_target_portfolio (
        id, portfolio_name, pillar, ticker, name, target_weight_pct,
        ceiling_price, reference_note, expected_dy_pct, tv_symbol, owned, quantity, manual_value, notes, created_at
      )
      VALUES (
        ${item.id}, ${item.portfolioName}, ${item.pillar}, ${item.ticker}, ${item.name},
        ${item.targetWeightPct}, ${item.ceilingPrice}, ${item.referenceNote},
        ${item.expectedDyPct}, ${item.tvSymbol}, ${item.owned}, ${item.quantity}, ${item.manualValue}, ${item.notes}, ${item.createdAt}
      )
    `;
    return item;
  }
  const store = await readLocalStore();
  store.targetPortfolio = [...(store.targetPortfolio || []), item];
  await writeLocalStore(store);
  return item;
}

export async function updateTargetPortfolioAsset(
  id: string,
  patch: Partial<Omit<TargetPortfolioAsset, "id" | "createdAt">>
): Promise<TargetPortfolioAsset | null> {
  const list = await listTargetPortfolio();
  const current = list.find((a) => a.id === id);
  if (!current) return null;

  const updated: TargetPortfolioAsset = {
    ...current,
    ...patch,
    ticker: patch.ticker !== undefined ? patch.ticker.trim().toUpperCase() : current.ticker,
    name: patch.name !== undefined ? patch.name.trim() : current.name,
    quantity:
      patch.quantity !== undefined ? Math.max(0, Number(patch.quantity || 0)) : current.quantity,
    manualValue:
      patch.manualValue !== undefined
        ? Math.max(0, Number(patch.manualValue || 0))
        : current.manualValue,
  };

  const url = getDatabaseUrl();
  if (url) {
    await ensurePostgresTables();
    const sql = neon(url);
    await sql`
      UPDATE toquio_target_portfolio
      SET
        portfolio_name = ${updated.portfolioName},
        pillar = ${updated.pillar},
        ticker = ${updated.ticker},
        name = ${updated.name},
        target_weight_pct = ${updated.targetWeightPct},
        ceiling_price = ${updated.ceilingPrice},
        reference_note = ${updated.referenceNote},
        expected_dy_pct = ${updated.expectedDyPct},
        tv_symbol = ${updated.tvSymbol},
        owned = ${updated.owned},
        quantity = ${updated.quantity},
        manual_value = ${updated.manualValue},
        notes = ${updated.notes}
      WHERE id = ${id}
    `;
    return updated;
  }
  const store = await readLocalStore();
  store.targetPortfolio = (store.targetPortfolio || []).map((a) =>
    a.id === id ? updated : a
  );
  await writeLocalStore(store);
  return updated;
}

export async function deleteTargetPortfolioAsset(id: string): Promise<void> {
  const url = getDatabaseUrl();
  if (url) {
    await ensurePostgresTables();
    const sql = neon(url);
    await sql`DELETE FROM toquio_target_portfolio WHERE id = ${id}`;
    return;
  }
  const store = await readLocalStore();
  store.targetPortfolio = (store.targetPortfolio || []).filter((a) => a.id !== id);
  await writeLocalStore(store);
}
