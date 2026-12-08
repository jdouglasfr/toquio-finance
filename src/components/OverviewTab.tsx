"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ArrowUpRight, Sparkles, TrendingDown, TrendingUp } from "lucide-react";
import { formatBRL, formatPercent } from "@/lib/format";
import type { FinancialSnapshot } from "@/lib/types";

interface OverviewTabProps {
  snapshot: FinancialSnapshot;
  onNavigate: (tab: string) => void;
}

function CircularRing({
  percentage,
  size = 112,
  stroke = 9,
  color = "#2DD4BF",
  label,
  sublabel,
}: {
  percentage: number;
  size?: number;
  stroke?: number;
  color?: string;
  label: string;
  sublabel: string;
}) {
  const clamped = Math.min(100, Math.max(0, percentage));
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div className="flex flex-col items-center justify-center">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="rgba(148,163,184,0.16)"
            strokeWidth={stroke}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth={stroke}
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            strokeLinecap="round"
            className="transition-all duration-700"
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="text-xl font-bold tabular-nums">{Math.round(clamped)}%</span>
        </div>
      </div>
      <p className="text-xs font-medium mt-3 text-center">{label}</p>
      <p className="text-[11px] text-[var(--muted)] mt-0.5 text-center truncate max-w-full">
        {sublabel}
      </p>
    </div>
  );
}

const TOOLTIP_STYLE = {
  backgroundColor: "#0F172A",
  border: "1px solid #1E293B",
  borderRadius: "12px",
  color: "#F9FAFB",
  fontSize: "12px",
};

export function OverviewTab({ snapshot, onNavigate }: OverviewTabProps) {
  // Primary goal progress
  const primaryGoal =
    snapshot.goals.find((g) => g.priority === "alta") || snapshot.goals[0] || null;
  const goalPct =
    primaryGoal && primaryGoal.targetAmount > 0
      ? (primaryGoal.currentAmount / primaryGoal.targetAmount) * 100
      : 0;

  // Debt payoff progress
  const totalDebtOriginal = snapshot.debts.reduce((s, d) => s + d.totalAmount, 0);
  const totalDebtPaid = Math.max(0, totalDebtOriginal - snapshot.totalDebtRemaining);
  const debtPayoffPct =
    totalDebtOriginal > 0 ? (totalDebtPaid / totalDebtOriginal) * 100 : 0;

  // Monthly commitment % based on configured monthly budget (fallback: monthly income)
  const hasBudget = Boolean(snapshot.monthlyBudget && snapshot.monthlyBudget > 0);
  const commitmentBase = hasBudget
    ? snapshot.monthlyBudget!
    : snapshot.monthlyIncome > 0
      ? snapshot.monthlyIncome
      : 0;
  const fixedAndDebts = snapshot.monthlyTotalCommitment ?? snapshot.monthlyDebtCommitment;
  const totalOutflow = snapshot.monthlyExpenses + fixedAndDebts;
  const commitmentPct =
    commitmentBase > 0 ? Math.min(100, (totalOutflow / commitmentBase) * 100) : 0;
  const fixedCommitmentPct =
    commitmentBase > 0 ? Math.min(100, (fixedAndDebts / commitmentBase) * 100) : 0;
  const commitmentColor = !hasBudget
    ? "#22D3EE"
    : commitmentPct >= 85
      ? "#F43F5E"
      : commitmentPct >= 70
        ? "#F59E0B"
        : "#2DD4BF";

  // Investments share of total wealth
  const totalReserves = snapshot.totalReserves || 0;
  const totalWealth = snapshot.availableBalance + totalReserves + snapshot.activeInvestments;
  const investSharePct =
    totalWealth > 0 ? (snapshot.activeInvestments / totalWealth) * 100 : 0;

  const barData = snapshot.spendingByCategory.slice(0, 6).map((c) => ({
    name: c.category,
    total: c.total,
  }));

  return (
    <div className="space-y-4">
      {snapshot.mode === "demo" && (
        <div className="card-surface px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-[var(--muted)]">
            Você está vendo <strong className="text-[var(--text)]">dados de demonstração</strong>. Configure seus Secrets do Meu Pluggy na Vercel (ou <code className="px-1 py-0.5 rounded bg-[var(--bg)] text-cyan-500">.env.local</code>) para carregar suas contas reais.
          </span>
          <button
            onClick={() => onNavigate("settings")}
            className="text-cyan-400 hover:text-cyan-300 font-medium cursor-pointer"
          >
            Ver instruções →
          </button>
        </div>
      )}

      {/* Row 1: KPI Principal + Evolução Mensal */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="card-surface p-5 lg:col-span-5 flex flex-col justify-between">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-medium text-[var(--muted)]">Saldo Disponível</p>
              <p className="text-3xl font-bold tabular-nums mt-1.5 tracking-tight">
                {formatBRL(snapshot.availableBalance)}
              </p>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-2 text-xs">
                {snapshot.freeCashflow >= 0 ? (
                  <span className="inline-flex items-center gap-1 text-teal-400 font-medium">
                    <TrendingUp className="w-3.5 h-3.5 shrink-0" />
                    <span>Livre estimado:</span>
                    <span className="tabular-nums whitespace-nowrap">{formatBRL(snapshot.freeCashflow)}</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-rose-400 font-medium">
                    <TrendingDown className="w-3.5 h-3.5 shrink-0" />
                    <span>Saldo após compromissos:</span>
                    <span className="tabular-nums whitespace-nowrap">{formatBRL(snapshot.freeCashflow)}</span>
                  </span>
                )}
                {totalReserves > 0 && (
                  <span className="text-cyan-400 font-medium tabular-nums whitespace-nowrap">
                    · +{formatBRL(totalReserves)} em cofrinhos
                  </span>
                )}
              </div>
            </div>
            <button
              onClick={() => onNavigate("chat")}
              className="px-2.5 py-1.5 rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 text-xs font-medium flex items-center gap-1.5 hover:bg-cyan-500/20 transition cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Perguntar
            </button>
          </div>

          <div className="h-16 mt-4">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={snapshot.monthlySeries}>
                <defs>
                  <linearGradient id="sparkGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#22D3EE" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#22D3EE" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <Area
                  type="monotone"
                  dataKey="gastos"
                  stroke="#22D3EE"
                  strokeWidth={2}
                  animationDuration={280}
                  fill="url(#sparkGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card-surface p-5 lg:col-span-7">
          <div className="flex items-center justify-between mb-3">
            <div>
              <p className="text-xs font-medium text-[var(--muted)]">Evolução Mensal</p>
              <p className="text-sm font-semibold mt-0.5">Gastos dos últimos 6 meses</p>
            </div>
            <span className="text-xs text-cyan-400 font-medium tabular-nums">
              30d: {formatBRL(snapshot.monthlyExpenses)}
            </span>
          </div>
          <div className="h-36">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={snapshot.monthlySeries}>
                <defs>
                  <linearGradient id="overviewArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0EA5E9" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#0EA5E9" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis
                  dataKey="month"
                  stroke="#64748B"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  padding={{ left: 14, right: 14 }}
                />
                <YAxis hide domain={[0, "dataMax + 100"]} />
                <Tooltip
                  separator=": "
                  contentStyle={TOOLTIP_STYLE}
                  labelStyle={{ color: "#F9FAFB", fontWeight: 600 }}
                  itemStyle={{ color: "#F9FAFB" }}
                  formatter={(v: number) => [formatBRL(Number(v)), "Gastos"]}
                />
                <Area
                  type="monotone"
                  dataKey="gastos"
                  stroke="#22D3EE"
                  strokeWidth={2.5}
                  animationDuration={280}
                  dot={{ r: 3.5, fill: "#22D3EE", strokeWidth: 0 }}
                  activeDot={{ r: 5, fill: "#2DD4BF" }}
                  fill="url(#overviewArea)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Row 2: 2 Anéis Grandes + 2 Mini-Indicadores */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-4">
        <button
          onClick={() => onNavigate("goals")}
          className="card-surface p-5 lg:col-span-4 hover:border-cyan-500/40 transition text-left cursor-pointer"
        >
          <CircularRing
            percentage={goalPct}
            color="#2DD4BF"
            label={primaryGoal ? primaryGoal.name : "Meta Principal"}
            sublabel={
              primaryGoal
                ? `${formatBRL(primaryGoal.currentAmount)} de ${formatBRL(primaryGoal.targetAmount)}`
                : "Clique para criar sua 1ª meta"
            }
          />
        </button>

        <button
          onClick={() => onNavigate("debts")}
          className="card-surface p-5 lg:col-span-4 hover:border-cyan-500/40 transition text-left cursor-pointer"
        >
          <CircularRing
            percentage={debtPayoffPct}
            color="#0EA5E9"
            label="Quitação de Dívidas"
            sublabel={
              snapshot.debts.length > 0
                ? `Falta ${formatBRL(snapshot.totalDebtRemaining)}`
                : "Nenhuma dívida cadastrada"
            }
          />
        </button>

        <button
          onClick={() => onNavigate("settings")}
          className="card-surface p-5 lg:col-span-2 flex flex-col items-center justify-center hover:border-cyan-500/40 transition cursor-pointer"
          title="Clique para definir ou editar seu orçamento mensal"
        >
          <CircularRing
            percentage={commitmentPct}
            size={84}
            stroke={7}
            color={commitmentColor}
            label="Uso do Orçamento"
            sublabel={
              hasBudget
                ? `de ${formatBRL(snapshot.monthlyBudget!)}`
                : "Definir orçamento →"
            }
          />
        </button>

        <button
          onClick={() => onNavigate("investments")}
          className="card-surface p-5 lg:col-span-2 flex flex-col justify-between hover:border-cyan-500/40 transition text-left cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs text-[var(--muted)]">Investimentos</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-cyan-400" />
          </div>
          <div>
            <p className="text-2xl font-bold tabular-nums text-[var(--teal)]">
              {Math.round(investSharePct)}%
            </p>
            <p className="text-[10px] text-[var(--muted)] mt-0.5">do patrimônio total</p>
            <div className="w-full h-1.5 rounded-full bg-[var(--track)] mt-2 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#0EA5E9] to-[#2DD4BF]"
                style={{ width: `${Math.min(100, investSharePct)}%` }}
              />
            </div>
            <p className="text-[11px] text-[var(--muted)] mt-2 tabular-nums">
              {formatBRL(snapshot.activeInvestments)}
            </p>
          </div>
        </button>
      </div>

      {/* Row 3: Barras de Gastos + Progresso & Consolidado */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="card-surface p-5 lg:col-span-7">
          <div className="flex items-center justify-between mb-3">
            <div>
              <p className="text-xs font-medium text-[var(--muted)]">Gastos por Categoria</p>
              <p className="text-sm font-semibold mt-0.5">Últimos 30 dias</p>
            </div>
            <button
              onClick={() => onNavigate("expenses")}
              className="text-xs text-cyan-400 hover:text-cyan-300 cursor-pointer"
            >
              Ver extrato →
            </button>
          </div>
          <div style={{ height: Math.max(176, barData.length * 32) }}>
            {barData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={barData} layout="vertical" margin={{ left: 6, right: 12, top: 4, bottom: 4 }}>
                  <XAxis type="number" hide />
                  <YAxis
                    type="category"
                    dataKey="name"
                    stroke="#64748B"
                    fontSize={11}
                    width={118}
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
                    barSize={16}
                    animationDuration={280}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-[var(--muted)]">
                Nenhum gasto registrado nos últimos 30 dias.
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 flex flex-col gap-4">
          <button
            onClick={() => onNavigate("debts")}
            className="card-surface p-5 text-left hover:border-cyan-500/40 transition cursor-pointer"
          >
            <div className="flex items-center justify-between text-xs mb-2">
              <span className="font-medium text-[var(--muted)] flex items-center gap-1">
                Compromissos Fixos do Mês
                <ArrowUpRight className="w-3.5 h-3.5 text-cyan-400" />
              </span>
              <span className="text-[var(--teal)] font-semibold tabular-nums">
                {formatBRL(fixedAndDebts)}
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-[var(--track)] overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#2DD4BF] to-[#0EA5E9] transition-all"
                style={{ width: `${Math.min(100, fixedCommitmentPct)}%` }}
              />
            </div>
            <p className="text-xs text-[var(--muted)] mt-2 tabular-nums">
              {fixedAndDebts > 0
                ? `${snapshot.fixedExpenses?.length || 0} fixo(s) + ${snapshot.debts.filter((d) => d.status === "active").length} dívida(s) · Clique para gerenciar →`
                : "Cadastre aluguel, pensão, terapias ou parcelas →"}
            </p>
          </button>

          <div className="card-surface p-5 flex-1 flex flex-col justify-between gap-3">
            <div className="flex items-baseline justify-between">
              <div>
                <p className="text-xs text-[var(--muted)]">Carteira Investida</p>
                <p className="text-xl font-bold tabular-nums mt-0.5">
                  {formatBRL(snapshot.activeInvestments)}
                </p>
              </div>
              <span className="text-xs text-teal-400 font-medium">
                {snapshot.investments.length} ativo(s)
              </span>
            </div>

            <div className="border-t border-[var(--border)] pt-3 flex items-baseline justify-between">
              <div>
                <p className="text-xs text-[var(--muted)]">Fatura Cartão Atual</p>
                <p className="text-xl font-bold tabular-nums mt-0.5">
                  {formatBRL(snapshot.creditCardDebt)}
                </p>
              </div>
              <span className="text-xs text-[var(--muted)]">
                {snapshot.connectedInstitutions.length} conexão(ões)
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
