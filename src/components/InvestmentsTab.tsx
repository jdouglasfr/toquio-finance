"use client";

import { useState } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { ArrowDown, ArrowUp, ArrowUpDown, Briefcase } from "lucide-react";
import { formatBRL, formatPercent } from "@/lib/format";
import type { FinancialSnapshot } from "@/lib/types";

const COLORS = ["#2DD4BF", "#0EA5E9", "#6366F1", "#22D3EE", "#10B981", "#F59E0B"];

const TOOLTIP_STYLE = {
  backgroundColor: "#0F172A",
  border: "1px solid #1E293B",
  borderRadius: "12px",
  color: "#F9FAFB",
  fontSize: "12px",
};

export function InvestmentsTab({
  snapshot,
  onOpenTargetPortfolio,
}: {
  snapshot: FinancialSnapshot;
  onOpenTargetPortfolio?: () => void;
}) {
  const [sortBy, setSortBy] = useState<"balance" | "name">("balance");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  function toggleSort(col: "balance" | "name") {
    if (sortBy === col) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(col);
      setSortDir(col === "balance" ? "desc" : "asc");
    }
  }

  const sortedItems = [...snapshot.investments].sort((a, b) => {
    const mult = sortDir === "asc" ? 1 : -1;
    if (sortBy === "balance") return (a.balance - b.balance) * mult;
    return a.name.localeCompare(b.name) * mult;
  });

  return (
    <div className="space-y-4">
      {onOpenTargetPortfolio && (
        <div className="card-surface p-4 flex flex-wrap items-center justify-between gap-3 border-teal-500/25">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-teal-500/15 border border-teal-500/30 flex items-center justify-center text-teal-400">
              <Briefcase className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-semibold">Planejamento & Rebalanceamento (Carteira Alvo)</p>
              <p className="text-[11px] text-[var(--muted)]">
                Acompanhe cotações ao vivo da B3 & Exterior, preço-teto e simule seu próximo aporte
              </p>
            </div>
          </div>
          <button
            onClick={onOpenTargetPortfolio}
            className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#0EA5E9] to-[#2DD4BF] text-slate-950 font-semibold text-xs hover:brightness-110 transition cursor-pointer"
          >
            Abrir Minha Carteira Alvo →
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="card-surface p-5">
          <p className="text-xs text-[var(--muted)]">Saldo Ativo</p>
          <p className="text-2xl font-bold tabular-nums mt-1 text-teal-400">
            {formatBRL(snapshot.activeInvestments)}
          </p>
        </div>
        <div className="card-surface p-5">
          <p className="text-xs text-[var(--muted)]">Total Bruto (incl. resgatados)</p>
          <p className="text-2xl font-bold tabular-nums mt-1">
            {formatBRL(snapshot.totalInvestments)}
          </p>
        </div>
        <div className="card-surface p-5">
          <p className="text-xs text-[var(--muted)]">Ativos na Carteira</p>
          <p className="text-2xl font-bold tabular-nums mt-1">
            {snapshot.investments.length}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="card-surface p-5 xl:col-span-5">
          <p className="text-xs font-medium text-[var(--muted)] mb-3">
            Distribuição por Classe
          </p>
          {snapshot.investmentsByClass.length > 0 ? (
            <>
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={snapshot.investmentsByClass}
                      dataKey="total"
                      nameKey="name"
                      innerRadius={56}
                      outerRadius={82}
                      paddingAngle={3}
                    >
                      {snapshot.investmentsByClass.map((entry, i) => (
                        <Cell key={entry.name} fill={COLORS[i % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      separator=": "
                      contentStyle={TOOLTIP_STYLE}
                      labelStyle={{ color: "#F9FAFB", fontWeight: 600 }}
                      itemStyle={{ color: "#F9FAFB" }}
                      formatter={(v: number, name: string, item: { payload?: { percentage?: number } }) => [
                        `${formatBRL(Number(v))} (${formatPercent(item?.payload?.percentage || 0)})`,
                        name,
                      ]}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="grid grid-cols-2 gap-2 mt-3">
                {snapshot.investmentsByClass.map((cls, i) => (
                  <div
                    key={cls.name}
                    className="flex items-center justify-between gap-2 text-xs px-2.5 py-1.5 rounded-lg bg-[var(--bg)] border border-[var(--border)]"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: COLORS[i % COLORS.length] }}
                      />
                      <span className="truncate">{cls.name}</span>
                    </span>
                    <span className="font-semibold tabular-nums text-cyan-400">
                      {formatPercent(cls.percentage)}
                    </span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="py-12 text-center space-y-1">
              <p className="text-xs font-medium text-[var(--text)]">
                Sem saldo ativo para distribuir no gráfico
              </p>
              <p className="text-[11px] text-[var(--muted)]">
                Assim que houver posições ativas com saldo acima de R$ 0,00, a rosca aparecerá aqui.
              </p>
            </div>
          )}
        </div>

        <div className="card-surface p-5 xl:col-span-7 overflow-x-auto">
          <p className="text-xs font-medium text-[var(--muted)] mb-3">
            Carteira Detalhada
          </p>
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--border)] text-[11px] uppercase tracking-wider text-[var(--muted)]">
                <th className="py-2 pr-3">
                  <button
                    onClick={() => toggleSort("name")}
                    className={`inline-flex items-center gap-1 cursor-pointer ${
                      sortBy === "name" ? "text-cyan-400 font-semibold" : ""
                    }`}
                  >
                    Ativo
                    {sortBy === "name" ? (
                      sortDir === "asc" ? (
                        <ArrowUp className="w-3.5 h-3.5" />
                      ) : (
                        <ArrowDown className="w-3.5 h-3.5" />
                      )
                    ) : (
                      <ArrowUpDown className="w-3 h-3 opacity-60" />
                    )}
                  </button>
                </th>
                <th className="py-2 px-2">Classe</th>
                <th className="py-2 px-2">Status</th>
                <th className="py-2 pl-2 text-right">
                  <button
                    onClick={() => toggleSort("balance")}
                    className={`inline-flex items-center gap-1 cursor-pointer ${
                      sortBy === "balance" ? "text-cyan-400 font-semibold" : ""
                    }`}
                  >
                    Saldo
                    {sortBy === "balance" ? (
                      sortDir === "asc" ? (
                        <ArrowUp className="w-3.5 h-3.5" />
                      ) : (
                        <ArrowDown className="w-3.5 h-3.5" />
                      )
                    ) : (
                      <ArrowUpDown className="w-3 h-3 opacity-60" />
                    )}
                  </button>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)] text-xs">
              {sortedItems.map((inv) => (
                <tr key={inv.id} className="hover:bg-cyan-500/5">
                  <td className="py-3 pr-3 font-medium">
                    <p className="truncate max-w-[220px]">{inv.name}</p>
                    <p className="text-[11px] text-[var(--muted)]">{inv.institutionName}</p>
                  </td>
                  <td className="py-3 px-2">
                    <span className="px-2 py-0.5 rounded-md bg-cyan-500/10 text-cyan-400">
                      {inv.subtypeLabel || inv.typeLabel}
                    </span>
                  </td>
                  <td className="py-3 px-2">
                    <span
                      className={`px-2 py-0.5 rounded-md ${
                        inv.statusLabel === "Resgatado"
                          ? "bg-slate-500/15 text-slate-400"
                          : "bg-teal-500/15 text-teal-400"
                      }`}
                    >
                      {inv.statusLabel}
                    </span>
                  </td>
                  <td className="py-3 pl-2 text-right font-semibold tabular-nums whitespace-nowrap">
                    {formatBRL(inv.balance)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
