"use client";

import { useState } from "react";
import { PiggyBank, Plus, Target, Trash2, X } from "lucide-react";
import { calculateMonthlyNeeded, formatBRL, formatDateBR, formatPercent } from "@/lib/format";
import type { FinancialSnapshot } from "@/lib/types";

interface GoalsTabProps {
  snapshot: FinancialSnapshot;
  onRefresh: () => Promise<void>;
}

export function GoalsTab({ snapshot, onRefresh }: GoalsTabProps) {
  const [showGoalForm, setShowGoalForm] = useState(false);
  const [savingGoal, setSavingGoal] = useState(false);
  const [contribAmounts, setContribAmounts] = useState<Record<string, string>>({});
  const [goalForm, setGoalForm] = useState({
    name: "",
    category: "Carro" as "Carro" | "Viagem" | "Casa" | "Reserva" | "Compra" | "Outro",
    targetAmount: "",
    currentAmount: "0",
    targetDate: `${new Date().getFullYear() + 1}-12-31`,
    priority: "alta" as "alta" | "media" | "baixa",
  });

  // External reserves / Cofrinhos state
  const [showReserveForm, setShowReserveForm] = useState(false);
  const [savingReserve, setSavingReserve] = useState(false);
  const [reserveDrafts, setReserveDrafts] = useState<Record<string, string>>({});
  const [reserveForm, setReserveForm] = useState({
    name: "",
    institution: "",
    balance: "",
  });

  const reserves = snapshot.reserves || [];

  async function handleCreateGoal(e: React.FormEvent) {
    e.preventDefault();
    setSavingGoal(true);
    try {
      const res = await fetch("/api/goals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...goalForm,
          targetAmount: Number(goalForm.targetAmount.replace(",", ".")),
          currentAmount: Number(goalForm.currentAmount.replace(",", ".")),
        }),
      });
      if (res.ok) {
        setGoalForm({
          name: "",
          category: "Carro",
          targetAmount: "",
          currentAmount: "0",
          targetDate: `${new Date().getFullYear() + 1}-12-31`,
          priority: "alta",
        });
        setShowGoalForm(false);
        await onRefresh();
      }
    } finally {
      setSavingGoal(false);
    }
  }

  async function handleContribute(id: string) {
    const raw = contribAmounts[id];
    const amount = Number((raw || "").replace(",", "."));
    if (!amount || amount <= 0) return;
    await fetch("/api/goals", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, amount }),
    });
    setContribAmounts((prev) => ({ ...prev, [id]: "" }));
    await onRefresh();
  }

  async function handleDeleteGoal(id: string) {
    await fetch(`/api/goals?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    await onRefresh();
  }

  async function handleCreateReserve(e: React.FormEvent) {
    e.preventDefault();
    setSavingReserve(true);
    try {
      const res = await fetch("/api/reserves", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: reserveForm.name,
          institution: reserveForm.institution,
          balance: Number(reserveForm.balance.replace(",", ".")),
        }),
      });
      if (res.ok) {
        setReserveForm({ name: "", institution: "", balance: "" });
        setShowReserveForm(false);
        await onRefresh();
      }
    } finally {
      setSavingReserve(false);
    }
  }

  async function handleUpdateReserve(id: string) {
    const raw = reserveDrafts[id];
    if (raw === undefined || raw === "") return;
    const balance = Number(raw.replace(",", "."));
    if (Number.isNaN(balance) || balance < 0) return;
    await fetch("/api/reserves", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, balance }),
    });
    setReserveDrafts((prev) => ({ ...prev, [id]: "" }));
    await onRefresh();
  }

  async function handleDeleteReserve(id: string) {
    await fetch(`/api/reserves?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    await onRefresh();
  }

  return (
    <div className="space-y-6">
      {/* SECTION 1: COFRINHOS & RESERVAS EXTERNAS */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold flex items-center gap-2">
              <PiggyBank className="w-5 h-5 text-cyan-400" />
              Cofrinhos & Reservas Externas
            </h2>
            <p className="text-xs text-[var(--muted)]">
              Acompanhe saldos fora do Open Finance (ex.: Cofrinho do Mercado Pago, Conta da Alicia). Total:{" "}
              <strong className="text-teal-400 tabular-nums">
                {formatBRL(snapshot.totalReserves || 0)}
              </strong>
            </p>
          </div>
          <button
            onClick={() => setShowReserveForm((v) => !v)}
            className="px-3.5 py-2 rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-400 font-semibold text-xs flex items-center gap-1.5 hover:bg-cyan-500/25 transition cursor-pointer"
          >
            {showReserveForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            {showReserveForm ? "Fechar" : "Novo Cofrinho / Reserva"}
          </button>
        </div>

        {showReserveForm && (
          <form onSubmit={handleCreateReserve} className="card-surface p-5 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="space-y-1 text-xs">
                <span className="text-[var(--muted)] font-medium">Nome da Reserva</span>
                <input
                  type="text"
                  placeholder="Ex.: Cofrinho Mercado Pago, Conta da Alicia"
                  value={reserveForm.name}
                  onChange={(e) => setReserveForm({ ...reserveForm, name: e.target.value })}
                  required
                  className="w-full px-3 py-2 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-xs"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-[var(--muted)] font-medium">Instituição / Onde está</span>
                <input
                  type="text"
                  placeholder="Ex.: Mercado Pago, Rico"
                  value={reserveForm.institution}
                  onChange={(e) => setReserveForm({ ...reserveForm, institution: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-xs"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-[var(--muted)] font-medium">Saldo Atual (R$)</span>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="Ex.: 83,00"
                  value={reserveForm.balance}
                  onChange={(e) => setReserveForm({ ...reserveForm, balance: e.target.value })}
                  required
                  className="w-full px-3 py-2 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-xs"
                />
              </label>
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingReserve}
                className="px-5 py-2 rounded-xl bg-teal-400 text-slate-950 font-semibold text-xs hover:brightness-110 transition cursor-pointer disabled:opacity-60"
              >
                {savingReserve ? "Salvando..." : "Salvar Reserva"}
              </button>
            </div>
          </form>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {reserves.map((res) => (
            <div key={res.id} className="card-surface p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold">{res.name}</h3>
                  <p className="text-[11px] text-[var(--muted)]">
                    {res.institution || "Reserva externa"}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-base font-bold text-teal-400 tabular-nums">
                    {formatBRL(res.balance)}
                  </span>
                  <button
                    onClick={() => handleDeleteReserve(res.id)}
                    aria-label={`Excluir ${res.name}`}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="Novo saldo (R$)"
                  value={reserveDrafts[res.id] ?? ""}
                  onChange={(e) =>
                    setReserveDrafts((prev) => ({ ...prev, [res.id]: e.target.value }))
                  }
                  className="flex-1 px-3 py-1.5 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-xs"
                />
                <button
                  onClick={() => handleUpdateReserve(res.id)}
                  className="px-3 py-1.5 rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-400 hover:bg-cyan-500/25 text-xs font-medium cursor-pointer"
                >
                  Atualizar
                </button>
              </div>
            </div>
          ))}

          {reserves.length === 0 && (
            <div className="card-surface p-5 md:col-span-2 text-center text-xs text-[var(--muted)]">
              Nenhum cofrinho cadastrado. Adicione aqui o <strong>Cofrinho do Mercado Pago</strong> ou a <strong>Conta da Alicia</strong> para entrarem no seu patrimônio!
            </div>
          )}
        </div>
      </div>

      {/* SECTION 2: METAS & CONQUISTAS MATERIAIS */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Metas & Conquistas Materiais</h2>
            <p className="text-xs text-[var(--muted)]">
              Planeje sonhos como trocar de carro, viagens ou reserva de emergência com cálculo automático mensal.
            </p>
          </div>
          <button
            onClick={() => setShowGoalForm((v) => !v)}
            className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#2DD4BF] to-[#0EA5E9] text-slate-950 font-semibold text-xs flex items-center gap-1.5 hover:brightness-110 transition cursor-pointer"
          >
            {showGoalForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            {showGoalForm ? "Fechar" : "Nova Meta"}
          </button>
        </div>

        {showGoalForm && (
          <form onSubmit={handleCreateGoal} className="card-surface p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <label className="space-y-1 text-xs">
                <span className="text-[var(--muted)] font-medium">Nome da Meta</span>
                <input
                  type="text"
                  placeholder="Ex.: Trocar de Carro"
                  value={goalForm.name}
                  onChange={(e) => setGoalForm({ ...goalForm, name: e.target.value })}
                  required
                  className="w-full px-3 py-2 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-xs"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-[var(--muted)] font-medium">Categoria</span>
                <select
                  value={goalForm.category}
                  onChange={(e) =>
                    setGoalForm({
                      ...goalForm,
                      category: e.target.value as
                        | "Carro"
                        | "Viagem"
                        | "Casa"
                        | "Reserva"
                        | "Compra"
                        | "Outro",
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-xs"
                >
                  {["Carro", "Viagem", "Casa", "Reserva", "Compra", "Outro"].map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-[var(--muted)] font-medium">Valor Objetivo (R$)</span>
                <input
                  type="number"
                  step="0.01"
                  placeholder="Ex.: 45000"
                  value={goalForm.targetAmount}
                  onChange={(e) => setGoalForm({ ...goalForm, targetAmount: e.target.value })}
                  required
                  className="w-full px-3 py-2 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-xs"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-[var(--muted)] font-medium">Valor Já Guardado (R$)</span>
                <input
                  type="number"
                  step="0.01"
                  value={goalForm.currentAmount}
                  onChange={(e) => setGoalForm({ ...goalForm, currentAmount: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-xs"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-[var(--muted)] font-medium">Data Alvo</span>
                <input
                  type="date"
                  value={goalForm.targetDate}
                  onChange={(e) => setGoalForm({ ...goalForm, targetDate: e.target.value })}
                  required
                  className="w-full px-3 py-2 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-xs"
                />
              </label>
              <div className="flex items-end">
                <button
                  type="submit"
                  disabled={savingGoal}
                  className="w-full px-4 py-2 rounded-xl bg-teal-400 text-slate-950 font-semibold text-xs hover:brightness-110 transition cursor-pointer disabled:opacity-60"
                >
                  {savingGoal ? "Salvando..." : "Criar Meta"}
                </button>
              </div>
            </div>
          </form>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {snapshot.goals.map((goal) => {
            const pct = goal.targetAmount > 0 ? (goal.currentAmount / goal.targetAmount) * 100 : 0;
            const { remaining, monthsLeft, monthlyNeeded } = calculateMonthlyNeeded(
              goal.targetAmount,
              goal.currentAmount,
              goal.targetDate
            );

            return (
              <div key={goal.id} className="card-surface p-5 flex flex-col justify-between gap-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-teal-500/15 border border-teal-500/25 flex items-center justify-center text-teal-400">
                      <Target className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-sm">{goal.name}</h3>
                      <p className="text-[11px] text-[var(--muted)]">
                        {goal.category} · Prazo: {formatDateBR(goal.targetDate)} ({monthsLeft} meses)
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => handleDeleteGoal(goal.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div>
                  <div className="flex items-baseline justify-between text-xs mb-1.5">
                    <span className="tabular-nums font-semibold">
                      {formatBRL(goal.currentAmount)}{" "}
                      <span className="text-[var(--muted)] font-normal">
                        de {formatBRL(goal.targetAmount)}
                      </span>
                    </span>
                    <span className="font-bold text-teal-400 tabular-nums">
                      {formatPercent(pct)}
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-[var(--track)] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#2DD4BF] to-[#0EA5E9] transition-all"
                      style={{ width: `${Math.min(100, pct)}%` }}
                    />
                  </div>
                  <p className="text-xs text-[var(--muted)] mt-2 tabular-nums">
                    {remaining > 0 ? (
                      <>
                        Aporte sugerido:{" "}
                        <strong className="text-cyan-400">{formatBRL(monthlyNeeded)}/mês</strong>
                      </>
                    ) : (
                      <strong className="text-teal-400">Meta alcançada! 🎉</strong>
                    )}
                  </p>
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-[var(--border)]">
                  <input
                    type="number"
                    step="0.01"
                    placeholder="Adicionar aporte (R$)"
                    value={contribAmounts[goal.id] || ""}
                    onChange={(e) =>
                      setContribAmounts((prev) => ({ ...prev, [goal.id]: e.target.value }))
                    }
                    className="flex-1 px-3 py-1.5 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-xs"
                  />
                  <button
                    onClick={() => handleContribute(goal.id)}
                    className="px-3 py-1.5 rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-400 hover:bg-cyan-500/25 text-xs font-medium cursor-pointer"
                  >
                    + Aportar
                  </button>
                </div>
              </div>
            );
          })}

          {snapshot.goals.length === 0 && (
            <div className="card-surface p-8 md:col-span-2 text-center text-xs text-[var(--muted)]">
              Nenhuma meta cadastrada ainda. Clique em <strong>Nova Meta</strong> ou diga no{" "}
              <strong>Chat Tóquio</strong> (ex.: <em>&quot;Cria uma meta Trocar de Carro de R$ 45.000 até dez/2027&quot;</em>).
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
