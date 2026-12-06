"use client";

import { useState } from "react";
import { CalendarClock, CheckCircle2, Circle, Plus, Repeat, Trash2, X } from "lucide-react";
import { formatBRL, formatPercent } from "@/lib/format";
import type { FinancialSnapshot } from "@/lib/types";

interface DebtsTabProps {
  snapshot: FinancialSnapshot;
  onRefresh: () => Promise<void>;
}

export function DebtsTab({ snapshot, onRefresh }: DebtsTabProps) {
  const [section, setSection] = useState<"fixed" | "debts">("fixed");

  // Fixed monthly expenses state
  const [showFixedForm, setShowFixedForm] = useState(false);
  const [savingFixed, setSavingFixed] = useState(false);
  const [fixedForm, setFixedForm] = useState({
    name: "",
    category: "Moradia" as "Moradia" | "Família" | "Saúde" | "Contas" | "Educação" | "Outro",
    amount: "",
    dueDay: "10",
  });

  // Debts state
  const [showDebtForm, setShowDebtForm] = useState(false);
  const [savingDebt, setSavingDebt] = useState(false);
  const [debtForm, setDebtForm] = useState({
    name: "",
    creditor: "",
    category: "Carro" as "Carro" | "Casa" | "Empréstimo" | "Cartão" | "Outro",
    monthlyInstallment: "",
    paidInstallments: "0",
    totalInstallments: "24",
    dueDay: "10",
  });

  const currentMonthKey = new Date().toISOString().slice(0, 7);
  const fixedList = snapshot.fixedExpenses || [];
  const fixedUnpaid = Math.max(0, (snapshot.monthlyFixedExpenses || 0) - (snapshot.monthlyFixedPaid || 0));

  async function handleCreateFixed(e: React.FormEvent) {
    e.preventDefault();
    setSavingFixed(true);
    try {
      const res = await fetch("/api/fixed-expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: fixedForm.name,
          category: fixedForm.category,
          amount: Number(fixedForm.amount.replace(",", ".")),
          dueDay: Number(fixedForm.dueDay),
        }),
      });
      if (res.ok) {
        setFixedForm({ name: "", category: "Moradia", amount: "", dueDay: "10" });
        setShowFixedForm(false);
        await onRefresh();
      }
    } finally {
      setSavingFixed(false);
    }
  }

  async function handleToggleFixedPaid(id: string) {
    await fetch("/api/fixed-expenses", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, monthKey: currentMonthKey }),
    });
    await onRefresh();
  }

  async function handleDeleteFixed(id: string) {
    await fetch(`/api/fixed-expenses?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    await onRefresh();
  }

  async function handleCreateDebt(e: React.FormEvent) {
    e.preventDefault();
    setSavingDebt(true);
    try {
      const monthly = Number(debtForm.monthlyInstallment.replace(",", "."));
      const totalInst = Number(debtForm.totalInstallments);
      const paidInst = Number(debtForm.paidInstallments);
      const res = await fetch("/api/debts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: debtForm.name,
          creditor: debtForm.creditor || "Instituição",
          category: debtForm.category,
          monthlyInstallment: monthly,
          paidInstallments: paidInst,
          totalInstallments: totalInst,
          totalAmount: monthly * totalInst,
          remainingAmount: Math.max(0, (totalInst - paidInst) * monthly),
          dueDay: Number(debtForm.dueDay),
        }),
      });
      if (res.ok) {
        setDebtForm({
          name: "",
          creditor: "",
          category: "Carro",
          monthlyInstallment: "",
          paidInstallments: "0",
          totalInstallments: "24",
          dueDay: "10",
        });
        setShowDebtForm(false);
        await onRefresh();
      }
    } finally {
      setSavingDebt(false);
    }
  }

  async function handlePayInstallment(id: string) {
    await fetch("/api/debts", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    await onRefresh();
  }

  async function handleDeleteDebt(id: string) {
    await fetch(`/api/debts?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    await onRefresh();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Fixos & Dívidas</h2>
          <p className="text-xs text-[var(--muted)]">
            Controle seus gastos fixos todo mês (aluguel, pensão, terapias) e suas dívidas/financiamentos.
          </p>
        </div>

        {/* Sub-tab switcher */}
        <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--surface)] border border-[var(--border)]">
          <button
            onClick={() => setSection("fixed")}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
              section === "fixed"
                ? "bg-cyan-500/20 text-cyan-400"
                : "text-[var(--muted)] hover:text-[var(--text)]"
            }`}
          >
            Gastos Fixos ({fixedList.length})
          </button>
          <button
            onClick={() => setSection("debts")}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
              section === "debts"
                ? "bg-cyan-500/20 text-cyan-400"
                : "text-[var(--muted)] hover:text-[var(--text)]"
            }`}
          >
            Dívidas & Parcelas ({snapshot.debts.length})
          </button>
        </div>
      </div>

      {/* Top Consolidated Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="card-surface p-5">
          <p className="text-xs text-[var(--muted)]">Compromisso Fixo Total / Mês</p>
          <p className="text-2xl font-bold tabular-nums mt-1 text-cyan-400">
            {formatBRL(snapshot.monthlyTotalCommitment ?? snapshot.monthlyDebtCommitment)}
          </p>
          <p className="text-[11px] text-[var(--muted)] mt-1">
            Fixos {formatBRL(snapshot.monthlyFixedExpenses || 0)} + Parcelas{" "}
            {formatBRL(snapshot.monthlyDebtCommitment)}
          </p>
        </div>
        <div className="card-surface p-5">
          <p className="text-xs text-[var(--muted)]">Falta Pagar de Fixos (este mês)</p>
          <p className="text-2xl font-bold tabular-nums mt-1 text-amber-400">
            {formatBRL(fixedUnpaid)}
          </p>
          <p className="text-[11px] text-[var(--muted)] mt-1">
            Já pago: {formatBRL(snapshot.monthlyFixedPaid || 0)}
          </p>
        </div>
        <div className="card-surface p-5">
          <p className="text-xs text-[var(--muted)]">Saldo Devedor em Dívidas</p>
          <p className="text-2xl font-bold tabular-nums mt-1 text-rose-400">
            {formatBRL(snapshot.totalDebtRemaining)}
          </p>
          <p className="text-[11px] text-[var(--muted)] mt-1">
            {snapshot.upcomingBills?.length || 0} conta(s) vencem em até 7 dias
          </p>
        </div>
      </div>

      {/* SECTION 1: GASTOS FIXOS MENSAIS */}
      {section === "fixed" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <Repeat className="w-4 h-4 text-teal-400" />
              Gastos Fixos Mensais
            </h3>
            <button
              onClick={() => setShowFixedForm((v) => !v)}
              className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#2DD4BF] to-[#0EA5E9] text-slate-950 font-semibold text-xs flex items-center gap-1.5 hover:brightness-110 transition cursor-pointer"
            >
              {showFixedForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              {showFixedForm ? "Fechar" : "Novo Gasto Fixo"}
            </button>
          </div>

          {showFixedForm && (
            <form onSubmit={handleCreateFixed} className="card-surface p-5 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <label className="space-y-1 text-xs">
                  <span className="text-[var(--muted)] font-medium">Nome da Conta Fixa</span>
                  <input
                    type="text"
                    placeholder="Ex.: Aluguel, Pensão da Alicia, Terapia..."
                    value={fixedForm.name}
                    onChange={(e) => setFixedForm({ ...fixedForm, name: e.target.value })}
                    required
                    className="w-full px-3 py-2 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-xs"
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="text-[var(--muted)] font-medium">Categoria</span>
                  <select
                    value={fixedForm.category}
                    onChange={(e) =>
                      setFixedForm({
                        ...fixedForm,
                        category: e.target.value as
                          | "Moradia"
                          | "Família"
                          | "Saúde"
                          | "Contas"
                          | "Educação"
                          | "Outro",
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-xs"
                  >
                    {["Moradia", "Família", "Saúde", "Contas", "Educação", "Outro"].map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 text-xs">
                  <span className="text-[var(--muted)] font-medium">Valor Mensal (R$)</span>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="Ex.: 1200,00"
                    value={fixedForm.amount}
                    onChange={(e) => setFixedForm({ ...fixedForm, amount: e.target.value })}
                    required
                    className="w-full px-3 py-2 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-xs"
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="text-[var(--muted)] font-medium">Dia de vencimento (1–31)</span>
                  <input
                    type="number"
                    min={1}
                    max={31}
                    value={fixedForm.dueDay}
                    onChange={(e) => setFixedForm({ ...fixedForm, dueDay: e.target.value })}
                    required
                    className="w-full px-3 py-2 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-xs"
                  />
                </label>
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingFixed}
                  className="px-5 py-2 rounded-xl bg-teal-400 text-slate-950 font-semibold text-xs hover:brightness-110 transition cursor-pointer disabled:opacity-60"
                >
                  {savingFixed ? "Salvando..." : "Salvar Gasto Fixo"}
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {fixedList.map((item) => {
              const isPaid = item.paidMonth === currentMonthKey;
              return (
                <div
                  key={item.id}
                  className={`card-surface p-4 flex items-center justify-between gap-3 transition ${
                    isPaid ? "opacity-75 border-teal-500/30" : ""
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className={`text-sm font-semibold truncate ${isPaid ? "line-through" : ""}`}>
                        {item.name}
                      </p>
                      <span className="text-[10px] px-2 py-0.5 rounded-md bg-cyan-500/10 text-cyan-400 shrink-0">
                        {item.category}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--muted)] mt-1 flex items-center gap-1.5 tabular-nums">
                      <strong className="text-[var(--text)]">{formatBRL(item.amount)}/mês</strong>
                      <span>·</span>
                      <CalendarClock className="w-3.5 h-3.5" />
                      <span>Vence dia {item.dueDay}</span>
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => handleToggleFixedPaid(item.id)}
                      className={`px-3 py-1.5 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition cursor-pointer ${
                        isPaid
                          ? "bg-teal-500/15 border-teal-500/30 text-teal-400"
                          : "bg-[var(--bg)] border-[var(--border)] text-[var(--muted)] hover:text-teal-400 hover:border-teal-500/30"
                      }`}
                    >
                      {isPaid ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Pago
                        </>
                      ) : (
                        <>
                          <Circle className="w-3.5 h-3.5" />
                          Marcar pago
                        </>
                      )}
                    </button>
                    <button
                      onClick={() => handleDeleteFixed(item.id)}
                      aria-label={`Excluir ${item.name}`}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}

            {fixedList.length === 0 && (
              <div className="card-surface p-8 md:col-span-2 text-center text-xs text-[var(--muted)]">
                Nenhum gasto fixo cadastrado ainda. Clique em <strong>Novo Gasto Fixo</strong> para lançar Aluguel, Pensão da Alicia, Terapias, Internet — ou peça direto no <strong>Chat Tóquio</strong>!
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION 2: DÍVIDAS & FINANCIAMENTOS */}
      {section === "debts" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">Dívidas & Financiamentos</h3>
            <button
              onClick={() => setShowDebtForm((v) => !v)}
              className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#0EA5E9] to-[#06B6D4] text-slate-950 font-semibold text-xs flex items-center gap-1.5 hover:brightness-110 transition cursor-pointer"
            >
              {showDebtForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              {showDebtForm ? "Fechar" : "Nova Dívida"}
            </button>
          </div>

          {showDebtForm && (
            <form onSubmit={handleCreateDebt} className="card-surface p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <label className="space-y-1 text-xs">
                  <span className="text-[var(--muted)] font-medium">Nome da Dívida</span>
                  <input
                    type="text"
                    placeholder="Ex.: Financiamento Carro"
                    value={debtForm.name}
                    onChange={(e) => setDebtForm({ ...debtForm, name: e.target.value })}
                    required
                    className="w-full px-3 py-2 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-xs"
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="text-[var(--muted)] font-medium">Banco / Credor</span>
                  <input
                    type="text"
                    placeholder="Ex.: Banco Itaú"
                    value={debtForm.creditor}
                    onChange={(e) => setDebtForm({ ...debtForm, creditor: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-xs"
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="text-[var(--muted)] font-medium">Categoria</span>
                  <select
                    value={debtForm.category}
                    onChange={(e) =>
                      setDebtForm({
                        ...debtForm,
                        category: e.target.value as "Carro" | "Casa" | "Empréstimo" | "Cartão" | "Outro",
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-xs"
                  >
                    {["Carro", "Casa", "Empréstimo", "Cartão", "Outro"].map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 text-xs">
                  <span className="text-[var(--muted)] font-medium">Valor da Parcela (R$)</span>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="Ex.: 850,00"
                    value={debtForm.monthlyInstallment}
                    onChange={(e) => setDebtForm({ ...debtForm, monthlyInstallment: e.target.value })}
                    required
                    className="w-full px-3 py-2 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-xs"
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="text-[var(--muted)] font-medium">Parcelas já pagas</span>
                  <input
                    type="number"
                    min={0}
                    value={debtForm.paidInstallments}
                    onChange={(e) => setDebtForm({ ...debtForm, paidInstallments: e.target.value })}
                    required
                    className="w-full px-3 py-2 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-xs"
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="text-[var(--muted)] font-medium">Total de parcelas</span>
                  <input
                    type="number"
                    min={1}
                    value={debtForm.totalInstallments}
                    onChange={(e) => setDebtForm({ ...debtForm, totalInstallments: e.target.value })}
                    required
                    className="w-full px-3 py-2 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-xs"
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="text-[var(--muted)] font-medium">Dia de vencimento (1–31)</span>
                  <input
                    type="number"
                    min={1}
                    max={31}
                    value={debtForm.dueDay}
                    onChange={(e) => setDebtForm({ ...debtForm, dueDay: e.target.value })}
                    required
                    className="w-full px-3 py-2 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-xs"
                  />
                </label>
                <div className="flex items-end">
                  <button
                    type="submit"
                    disabled={savingDebt}
                    className="w-full px-4 py-2 rounded-xl bg-teal-400 text-slate-950 font-semibold text-xs hover:brightness-110 transition cursor-pointer disabled:opacity-60"
                  >
                    {savingDebt ? "Salvando..." : "Cadastrar Dívida"}
                  </button>
                </div>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {snapshot.debts.map((debt) => {
              const pct =
                debt.totalInstallments > 0
                  ? (debt.paidInstallments / debt.totalInstallments) * 100
                  : 0;
              return (
                <div key={debt.id} className="card-surface p-5 flex flex-col justify-between gap-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-semibold text-sm">{debt.name}</h3>
                        <span className="text-[11px] px-2 py-0.5 rounded-md bg-cyan-500/10 text-cyan-400">
                          {debt.category}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--muted)] mt-0.5 flex items-center gap-1.5">
                        <span>{debt.creditor}</span>
                        <span>·</span>
                        <CalendarClock className="w-3.5 h-3.5" />
                        <span>Vence dia {debt.dueDay}</span>
                      </p>
                    </div>
                    <button
                      onClick={() => handleDeleteDebt(debt.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="text-[var(--muted)]">
                        Parcelas: {debt.paidInstallments}/{debt.totalInstallments}
                      </span>
                      <span className="font-semibold text-teal-400 tabular-nums">
                        {formatPercent(pct)} quitado
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-[var(--track)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#0EA5E9] to-[#2DD4BF] transition-all"
                        style={{ width: `${Math.min(100, pct)}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-[var(--border)]">
                    <div className="text-xs">
                      <span className="text-[var(--muted)]">Parcela: </span>
                      <strong className="tabular-nums">{formatBRL(debt.monthlyInstallment)}</strong>
                      <span className="text-[var(--muted)]"> · Resta: </span>
                      <strong className="text-rose-400 tabular-nums">
                        {formatBRL(debt.remainingAmount)}
                      </strong>
                    </div>

                    {debt.status === "active" ? (
                      <button
                        onClick={() => handlePayInstallment(debt.id)}
                        className="px-3 py-1.5 rounded-xl bg-teal-500/15 border border-teal-500/30 text-teal-400 hover:bg-teal-500/25 text-xs font-medium flex items-center gap-1.5 transition cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Pagar parcela
                      </button>
                    ) : (
                      <span className="text-xs font-semibold text-teal-400">Quitada ✓</span>
                    )}
                  </div>
                </div>
              );
            })}

            {snapshot.debts.length === 0 && (
              <div className="card-surface p-8 md:col-span-2 text-center text-xs text-[var(--muted)]">
                Nenhuma dívida parcelada cadastrada. Clique em <strong>Nova Dívida</strong> ou peça no <strong>Chat Tóquio</strong>!
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
