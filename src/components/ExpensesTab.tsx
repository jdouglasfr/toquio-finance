"use client";

import { useState } from "react";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Plus, Trash2, X } from "lucide-react";
import { formatBRL, formatDateBR } from "@/lib/format";
import type { FinancialSnapshot } from "@/lib/types";

interface ExpensesTabProps {
  snapshot: FinancialSnapshot;
  onRefresh: () => Promise<void>;
}

const TOOLTIP_STYLE = {
  backgroundColor: "#0F172A",
  border: "1px solid #1E293B",
  borderRadius: "12px",
  color: "#F9FAFB",
  fontSize: "12px",
};

export function ExpensesTab({ snapshot, onRefresh }: ExpensesTabProps) {
  const [showAll, setShowAll] = useState(false);
  const [hideInternal, setHideInternal] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    description: "",
    amount: "",
    type: "DEBIT" as "DEBIT" | "CREDIT",
    category: "Alimentação",
    date: new Date().toISOString().slice(0, 10),
  });

  const allTxs = hideInternal
    ? snapshot.transactions.filter((t) => !t.isInternalMovement)
    : snapshot.transactions;
  const internalCount = snapshot.transactions.filter((t) => t.isInternalMovement).length;
  const visibleTxs = showAll ? allTxs : allTxs.slice(0, 12);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/manual-transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          amount: Number(form.amount.replace(",", ".")),
        }),
      });
      if (res.ok) {
        setForm({
          description: "",
          amount: "",
          type: "DEBIT",
          category: "Alimentação",
          date: new Date().toISOString().slice(0, 10),
        });
        setShowForm(false);
        await onRefresh();
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteManual(id: string) {
    await fetch(`/api/manual-transactions?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    await onRefresh();
  }

  const barData = snapshot.spendingByCategory.slice(0, 8).map((c) => ({
    name: c.category,
    total: c.total,
  }));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Gastos & Extrato</h2>
          <p className="text-xs text-[var(--muted)]">
            Total gasto nos últimos 30 dias:{" "}
            <strong className="text-[var(--text)] tabular-nums">
              {formatBRL(snapshot.monthlyExpenses)}
            </strong>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {internalCount > 0 && (
            <button
              onClick={() => setHideInternal((v) => !v)}
              className={`px-3 py-2 rounded-xl border text-xs font-medium transition cursor-pointer ${
                hideInternal
                  ? "bg-teal-500/10 border-teal-500/30 text-teal-400"
                  : "bg-[var(--surface)] border-[var(--border)] text-[var(--muted)]"
              }`}
            >
              {hideInternal
                ? `Ocultando ${internalCount} mov. internas`
                : `Mostrando ${internalCount} mov. internas`}
            </button>
          )}
          <button
            onClick={() => setShowForm((v) => !v)}
            className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#0EA5E9] to-[#06B6D4] text-slate-950 font-semibold text-xs flex items-center gap-1.5 hover:brightness-110 transition cursor-pointer"
          >
            {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            {showForm ? "Fechar" : "Lançamento Manual"}
          </button>
        </div>
      </div>

      {showForm && (
        <form onSubmit={handleAdd} className="card-surface p-5 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <label className="space-y-1 text-xs">
              <span className="text-[var(--muted)] font-medium">Descrição</span>
              <input
                type="text"
                placeholder="Ex.: Padaria, Uber..."
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                required
                className="w-full px-3 py-2 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-xs"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-[var(--muted)] font-medium">Valor (R$)</span>
              <input
                type="number"
                step="0.01"
                placeholder="Ex.: 45,90"
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                required
                className="w-full px-3 py-2 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-xs"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-[var(--muted)] font-medium">Categoria</span>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-xs"
              >
                {[
                  "Alimentação",
                  "Mercado",
                  "Moradia",
                  "Transporte",
                  "Assinaturas",
                  "Saúde",
                  "Lazer",
                  "Compras",
                  "Receitas",
                  "Outros",
                ].map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-[var(--muted)] font-medium">Tipo</span>
              <select
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value as "DEBIT" | "CREDIT" })}
                className="w-full px-3 py-2 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-xs"
              >
                <option value="DEBIT">Saída (Gasto)</option>
                <option value="CREDIT">Entrada (Receita)</option>
              </select>
            </label>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-teal-400 text-slate-950 font-semibold text-xs hover:brightness-110 transition cursor-pointer disabled:opacity-60"
            >
              {saving ? "Salvando..." : "Salvar Lançamento"}
            </button>
          </div>
        </form>
      )}

      {barData.length > 0 && (
        <div className="card-surface p-5">
          <p className="text-xs font-medium text-[var(--muted)] mb-3">
            Distribuição por categoria (30 dias)
          </p>
          <div style={{ height: Math.max(200, barData.length * 32) }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={barData} layout="vertical" margin={{ left: 6, right: 16, top: 4, bottom: 4 }}>
                <XAxis type="number" hide />
                <YAxis
                  type="category"
                  dataKey="name"
                  stroke="#94A3B8"
                  fontSize={11}
                  width={122}
                  interval={0}
                  tickFormatter={(v: string) => (v.length > 15 ? `${v.slice(0, 14)}…` : v)}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip
                  separator=": "
                  cursor={{ fill: "rgba(34, 211, 238, 0.08)" }}
                  contentStyle={TOOLTIP_STYLE}
                  labelStyle={{ color: "#F9FAFB", fontWeight: 600 }}
                  itemStyle={{ color: "#F9FAFB" }}
                  formatter={(v: number) => [formatBRL(Number(v)), "Total"]}
                />
                <Bar
                  dataKey="total"
                  fill="#0EA5E9"
                  radius={[0, 8, 8, 0]}
                  barSize={18}
                  animationDuration={280}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      <div className="card-surface overflow-hidden">
        <div className="divide-y divide-[var(--border)]">
          {visibleTxs.map((tx) => (
            <div
              key={tx.id}
              className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-cyan-500/5 transition"
            >
              <div className="min-w-0">
                <p className="text-sm font-medium truncate">{tx.description}</p>
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--muted)] mt-0.5">
                  <span>{formatDateBR(tx.date)}</span>
                  <span>·</span>
                  <span className="px-2 py-0.5 rounded-md bg-cyan-500/10 text-cyan-400">
                    {tx.category}
                  </span>
                  {tx.isInternalMovement && (
                    <span className="px-2 py-0.5 rounded-md bg-slate-500/15 text-slate-400">
                      Mov. interna
                    </span>
                  )}
                  <span>·</span>
                  <span>{tx.accountName}</span>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span
                  className={`text-sm font-semibold tabular-nums ${
                    tx.amount < 0 ? "text-rose-400" : "text-teal-400"
                  }`}
                >
                  {tx.amount < 0 ? "-" : "+"}
                  {formatBRL(Math.abs(tx.amount))}
                </span>
                {tx.source === "manual" && (
                  <button
                    onClick={() => handleDeleteManual(tx.id)}
                    title="Excluir lançamento manual"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
          {allTxs.length === 0 && (
            <p className="p-6 text-center text-xs text-[var(--muted)]">
              Nenhum lançamento encontrado ainda.
            </p>
          )}
        </div>

        {allTxs.length > 12 && (
          <div className="px-4 py-3 border-t border-[var(--border)] flex items-center justify-between text-xs">
            <span className="text-[var(--muted)]">
              Mostrando {visibleTxs.length} de {allTxs.length} lançamentos
            </span>
            <button
              onClick={() => setShowAll((v) => !v)}
              className="text-cyan-400 hover:text-cyan-300 font-medium cursor-pointer"
            >
              {showAll ? "Mostrar menos" : "Ver todos"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
