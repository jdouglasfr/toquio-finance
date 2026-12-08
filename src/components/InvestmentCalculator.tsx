"use client";

import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Award,
  Calculator,
  MessageSquareText,
  Percent,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
} from "lucide-react";
import { formatBRL } from "@/lib/format";
import type { FinancialSnapshot, MarketMacroData } from "@/lib/types";

interface InvestmentCalculatorProps {
  snapshot: FinancialSnapshot;
  macro: MarketMacroData | null;
  onAskToquio: (prompt: string) => void;
}

type CalcMode = "wealth" | "goal";
type ProductId = "cdb_100" | "cdb_110" | "lci_90" | "ipca_6" | "poupanca" | "custom";

interface SimulationPoint {
  month: number;
  label: string;
  invested: number;
  netBalance: number;
  grossBalance: number;
}

interface SimulationSummary {
  months: number;
  capped: boolean;
  totalInvested: number;
  grossFinal: number;
  grossInterest: number;
  irRatePct: number;
  irAmount: number;
  netInterest: number;
  netFinal: number;
  monthlyPassiveIncome: number;
  series: SimulationPoint[];
}

function getRegressiveIrRate(months: number, taxFree: boolean): number {
  if (taxFree) return 0;
  const days = months * 30;
  if (days <= 180) return 22.5;
  if (days <= 360) return 20.0;
  if (days <= 720) return 17.5;
  return 15.0;
}

function deflateRate(nominalAnnualPct: number, ipcaAnnualPct: number): number {
  const real = (1 + nominalAnnualPct / 100) / (1 + ipcaAnnualPct / 100) - 1;
  return real * 100;
}

function simulateHorizon(params: {
  initialAmount: number;
  monthlyContribution: number;
  months: number;
  annualNominalPct: number;
  taxFree: boolean;
  discountInflation: boolean;
  ipcaAnnualPct: number;
}): SimulationSummary {
  const {
    initialAmount,
    monthlyContribution,
    months,
    annualNominalPct,
    taxFree,
    discountInflation,
    ipcaAnnualPct,
  } = params;

  const safeMonths = Math.max(1, Math.min(600, Math.round(months)));
  const monthlyGrossRate = Math.pow(1 + annualNominalPct / 100, 1 / 12) - 1;
  const monthlyInflation = Math.pow(1 + ipcaAnnualPct / 100, 1 / 12) - 1;

  let grossBalance = initialAmount;
  let invested = initialAmount;

  const irRateFinal = getRegressiveIrRate(safeMonths, taxFree);
  const step = safeMonths <= 24 ? 1 : safeMonths <= 60 ? 3 : safeMonths <= 120 ? 6 : 12;

  const series: SimulationPoint[] = [
    {
      month: 0,
      label: "Hoje",
      invested: Number(initialAmount.toFixed(2)),
      netBalance: Number(initialAmount.toFixed(2)),
      grossBalance: Number(initialAmount.toFixed(2)),
    },
  ];

  for (let m = 1; m <= safeMonths; m++) {
    grossBalance = grossBalance * (1 + monthlyGrossRate) + monthlyContribution;
    invested += monthlyContribution;

    if (m % step === 0 || m === safeMonths) {
      const grossGain = Math.max(0, grossBalance - invested);
      const irAtM = getRegressiveIrRate(m, taxFree);
      const netNominal = invested + grossGain * (1 - irAtM / 100);
      const deflator = discountInflation ? Math.pow(1 + monthlyInflation, m) : 1;

      const yearLabel =
        safeMonths <= 24
          ? `M${m}`
          : m % 12 === 0
            ? `${m / 12}a`
            : `${Math.floor(m / 12)}a${m % 12}m`;

      series.push({
        month: m,
        label: yearLabel,
        invested: Number((invested / deflator).toFixed(2)),
        netBalance: Number((netNominal / deflator).toFixed(2)),
        grossBalance: Number((grossBalance / deflator).toFixed(2)),
      });
    }
  }

  const grossInterestNominal = Math.max(0, grossBalance - invested);
  const irAmountNominal = grossInterestNominal * (irRateFinal / 100);
  const netInterestNominal = grossInterestNominal - irAmountNominal;
  const netFinalNominal = invested + netInterestNominal;

  const finalDeflator = discountInflation
    ? Math.pow(1 + monthlyInflation, safeMonths)
    : 1;

  const netFinal = netFinalNominal / finalDeflator;
  const totalInvested = invested / finalDeflator;
  const grossFinal = grossBalance / finalDeflator;
  const grossInterest = grossInterestNominal / finalDeflator;
  const irAmount = irAmountNominal / finalDeflator;
  const netInterest = netInterestNominal / finalDeflator;

  // Monthly passive income (net of 15% long-term IR or 0% if tax-free; real if inflation-adjusted)
  const effectiveAnnual = discountInflation
    ? deflateRate(annualNominalPct, ipcaAnnualPct)
    : annualNominalPct;
  const monthlyEffGross = Math.pow(1 + Math.max(0, effectiveAnnual) / 100, 1 / 12) - 1;
  const monthlyPassiveRate = monthlyEffGross * (1 - (taxFree ? 0 : 0.15));
  const monthlyPassiveIncome = Math.max(0, netFinal * monthlyPassiveRate);

  return {
    months: safeMonths,
    capped: false,
    totalInvested,
    grossFinal,
    grossInterest,
    irRatePct: irRateFinal,
    irAmount,
    netInterest,
    netFinal,
    monthlyPassiveIncome,
    series,
  };
}

function simulateGoalTimeline(params: {
  initialAmount: number;
  targetAmount: number;
  monthlyContribution: number;
  annualNominalPct: number;
  taxFree: boolean;
  discountInflation: boolean;
  ipcaAnnualPct: number;
}): SimulationSummary {
  const {
    initialAmount,
    targetAmount,
    monthlyContribution,
    annualNominalPct,
    taxFree,
    discountInflation,
    ipcaAnnualPct,
  } = params;

  if (initialAmount >= targetAmount) {
    return simulateHorizon({
      initialAmount,
      monthlyContribution: 0,
      months: 1,
      annualNominalPct,
      taxFree,
      discountInflation,
      ipcaAnnualPct,
    });
  }

  const monthlyGrossRate = Math.pow(1 + annualNominalPct / 100, 1 / 12) - 1;
  const monthlyInflation = Math.pow(1 + ipcaAnnualPct / 100, 1 / 12) - 1;

  let grossBalance = initialAmount;
  let invested = initialAmount;
  let months = 0;
  const MAX_MONTHS = 600;

  while (months < MAX_MONTHS) {
    months += 1;
    grossBalance = grossBalance * (1 + monthlyGrossRate) + monthlyContribution;
    invested += monthlyContribution;
    const grossGain = Math.max(0, grossBalance - invested);
    const irAtM = getRegressiveIrRate(months, taxFree);
    const netNominal = invested + grossGain * (1 - irAtM / 100);
    const deflator = discountInflation ? Math.pow(1 + monthlyInflation, months) : 1;
    if (netNominal / deflator >= targetAmount) break;
  }

  const capped = months >= MAX_MONTHS;
  const result = simulateHorizon({
    initialAmount,
    monthlyContribution,
    months,
    annualNominalPct,
    taxFree,
    discountInflation,
    ipcaAnnualPct,
  });
  return { ...result, capped };
}

function formatDuration(months: number, capped: boolean): string {
  if (capped) return "+50 anos";
  if (months <= 0) return "Meta atingida!";
  const y = Math.floor(months / 12);
  const m = months % 12;
  if (y === 0) return `${m} ${m === 1 ? "mês" : "meses"}`;
  if (m === 0) return `${y} ${y === 1 ? "ano" : "anos"}`;
  return `${y}a ${m}m`;
}

const TOOLTIP_STYLE = {
  backgroundColor: "#0F172A",
  border: "1px solid #1E293B",
  borderRadius: "12px",
  color: "#F9FAFB",
  fontSize: "12px",
};

export function InvestmentCalculator({
  snapshot,
  macro,
  onAskToquio,
}: InvestmentCalculatorProps) {
  const baseCdi = macro?.cdi?.value ?? 13.65;
  const baseSelic = macro?.selic?.value ?? 13.75;
  const baseIpca = macro?.ipca12m?.value ?? 4.63;

  const [mode, setMode] = useState<CalcMode>("wealth");
  const [product, setProduct] = useState<ProductId>("cdb_100");

  // Inputs
  const [initialAmount, setInitialAmount] = useState<number>(2000);
  const [monthlyDeposit, setMonthlyDeposit] = useState<number>(1000);
  const [horizonYears, setHorizonYears] = useState<number>(5);
  const [customAnnualRate, setCustomAnnualRate] = useState<number>(14);
  const [customTaxFree, setCustomTaxFree] = useState<boolean>(false);
  const [discountInflation, setDiscountInflation] = useState<boolean>(false);

  // Goal mode inputs
  const [selectedGoalId, setSelectedGoalId] = useState<string>(
    snapshot.goals[0]?.id || "custom"
  );
  const [customGoalTarget, setCustomGoalTarget] = useState<number>(40000);

  const products = useMemo(() => {
    const poupancaRate = baseSelic > 8.5 ? 7.67 : Number((baseSelic * 0.7).toFixed(2));
    const ipca6Rate = Number((((1 + baseIpca / 100) * 1.06 - 1) * 100).toFixed(2));
    return {
      cdb_100: {
        id: "cdb_100" as ProductId,
        name: "CDB / Selic 100% CDI",
        short: "100% CDI",
        rate: Number(baseCdi.toFixed(2)),
        taxFree: false,
      },
      cdb_110: {
        id: "cdb_110" as ProductId,
        name: "CDB 110% CDI",
        short: "110% CDI",
        rate: Number((baseCdi * 1.1).toFixed(2)),
        taxFree: false,
      },
      lci_90: {
        id: "lci_90" as ProductId,
        name: "LCI / LCA 90% CDI",
        short: "LCI/LCA 90%",
        rate: Number((baseCdi * 0.9).toFixed(2)),
        taxFree: true,
      },
      ipca_6: {
        id: "ipca_6" as ProductId,
        name: "Tesouro IPCA+ 6%",
        short: "IPCA+ 6%",
        rate: ipca6Rate,
        taxFree: false,
      },
      poupanca: {
        id: "poupanca" as ProductId,
        name: "Poupança",
        short: "Poupança",
        rate: poupancaRate,
        taxFree: true,
      },
      custom: {
        id: "custom" as ProductId,
        name: "Taxa Personalizada",
        short: "Personalizada",
        rate: customAnnualRate,
        taxFree: customTaxFree,
      },
    };
  }, [baseCdi, baseSelic, baseIpca, customAnnualRate, customTaxFree]);

  const activeProduct = products[product];
  const activeGoal = snapshot.goals.find((g) => g.id === selectedGoalId) || null;
  const effectiveInitial =
    mode === "goal" && activeGoal ? activeGoal.currentAmount : initialAmount;
  const effectiveTarget =
    mode === "goal"
      ? activeGoal
        ? activeGoal.targetAmount
        : customGoalTarget
      : 0;

  const mainSim = useMemo(() => {
    if (mode === "goal") {
      return simulateGoalTimeline({
        initialAmount: effectiveInitial,
        targetAmount: effectiveTarget,
        monthlyContribution: monthlyDeposit,
        annualNominalPct: activeProduct.rate,
        taxFree: activeProduct.taxFree,
        discountInflation,
        ipcaAnnualPct: baseIpca,
      });
    }
    return simulateHorizon({
      initialAmount: effectiveInitial,
      monthlyContribution: monthlyDeposit,
      months: horizonYears * 12,
      annualNominalPct: activeProduct.rate,
      taxFree: activeProduct.taxFree,
      discountInflation,
      ipcaAnnualPct: baseIpca,
    });
  }, [
    mode,
    effectiveInitial,
    effectiveTarget,
    monthlyDeposit,
    horizonYears,
    activeProduct,
    discountInflation,
    baseIpca,
  ]);

  const idleGoalSim = useMemo(() => {
    if (mode !== "goal") return null;
    return simulateGoalTimeline({
      initialAmount: effectiveInitial,
      targetAmount: effectiveTarget,
      monthlyContribution: monthlyDeposit,
      annualNominalPct: 0,
      taxFree: true,
      discountInflation: false,
      ipcaAnnualPct: baseIpca,
    });
  }, [mode, effectiveInitial, effectiveTarget, monthlyDeposit, baseIpca]);

  const comparisonMonths = mainSim.months;

  const comparisons = useMemo(() => {
    const scenarios = [
      products.poupanca,
      products.cdb_100,
      products.lci_90,
      products.ipca_6,
    ];
    const results = scenarios.map((sc) => {
      const sim = simulateHorizon({
        initialAmount: effectiveInitial,
        monthlyContribution: monthlyDeposit,
        months: comparisonMonths,
        annualNominalPct: sc.rate,
        taxFree: sc.taxFree,
        discountInflation,
        ipcaAnnualPct: baseIpca,
      });
      return { ...sc, sim };
    });
    const poupancaFinal = results[0].sim.netFinal;
    const bestFinal = Math.max(...results.map((r) => r.sim.netFinal));
    return results.map((r) => ({
      ...r,
      diffVsPoupanca: r.sim.netFinal - poupancaFinal,
      isBest: Math.abs(r.sim.netFinal - bestFinal) < 0.5,
    }));
  }, [
    products,
    effectiveInitial,
    monthlyDeposit,
    comparisonMonths,
    discountInflation,
    baseIpca,
  ]);

  const monthsSaved = idleGoalSim
    ? Math.max(0, idleGoalSim.months - mainSim.months)
    : 0;

  return (
    <div className="card-surface p-4 sm:p-6 space-y-5">
      {/* Header + Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
            <Calculator className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-bold">
              Calculadora Profissional do Investidor
            </h3>
            <p className="text-[11px] text-[var(--muted)]">
              CDI {baseCdi.toFixed(2)}% · IPCA {baseIpca.toFixed(2)}% (BCB ao vivo) · Tabela regressiva de IR
            </p>
          </div>
        </div>

        <div className="inline-flex p-1 rounded-xl bg-[var(--bg)] border border-[var(--border)]">
          <button
            onClick={() => setMode("wealth")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
              mode === "wealth"
                ? "bg-cyan-500/20 text-cyan-400"
                : "text-[var(--muted)] hover:text-[var(--text)]"
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            Construir Patrimônio
          </button>
          <button
            onClick={() => setMode("goal")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
              mode === "goal"
                ? "bg-cyan-500/20 text-cyan-400"
                : "text-[var(--muted)] hover:text-[var(--text)]"
            }`}
          >
            <Target className="w-3.5 h-3.5" />
            Bater Meta
          </button>
        </div>
      </div>

      {/* Product Presets */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-medium text-[var(--muted)]">
            Tipo de investimento
          </span>
          <label className="inline-flex items-center gap-2 text-xs cursor-pointer select-none">
            <input
              type="checkbox"
              checked={discountInflation}
              onChange={(e) => setDiscountInflation(e.target.checked)}
              className="accent-cyan-400 rounded cursor-pointer"
            />
            <span className="text-[var(--muted)]">
              Descontar inflação (IPCA {baseIpca.toFixed(2)}%)
            </span>
          </label>
        </div>

        <div className="flex flex-wrap gap-2">
          {(Object.values(products) as Array<typeof products.cdb_100>).map((p) => {
            const active = product === p.id;
            return (
              <button
                key={p.id}
                onClick={() => setProduct(p.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs transition cursor-pointer ${
                  active
                    ? "bg-cyan-500/15 border-cyan-500/40 text-cyan-400 font-semibold"
                    : "bg-[var(--bg)] border-[var(--border)] text-[var(--text)] hover:border-cyan-500/30"
                }`}
              >
                <span>{p.name}</span>
                <span className="text-[10px] opacity-70 tabular-nums">
                  {p.rate.toFixed(1)}%
                </span>
                {p.taxFree && (
                  <span className="text-[9px] px-1.5 py-0.5 rounded bg-teal-500/15 text-teal-400 font-semibold">
                    Isento
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Controls Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {mode === "goal" ? (
          <div className="space-y-1 sm:col-span-2">
            <label className="text-xs text-[var(--muted)]">Meta alvo</label>
            <select
              value={selectedGoalId}
              onChange={(e) => setSelectedGoalId(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-xs font-medium focus:outline-none focus:border-cyan-400"
            >
              {snapshot.goals.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name} ({formatBRL(g.currentAmount)} / {formatBRL(g.targetAmount)})
                </option>
              ))}
              <option value="custom">Meta personalizada</option>
            </select>
          </div>
        ) : (
          <div className="space-y-1">
            <label className="text-xs text-[var(--muted)]">Valor inicial (R$)</label>
            <input
              type="number"
              min={0}
              step={100}
              value={initialAmount}
              onChange={(e) => setInitialAmount(Math.max(0, Number(e.target.value || 0)))}
              className="w-full px-3 py-2 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-sm font-semibold tabular-nums focus:outline-none focus:border-cyan-400"
            />
          </div>
        )}

        {mode === "goal" && selectedGoalId === "custom" && (
          <>
            <div className="space-y-1">
              <label className="text-xs text-[var(--muted)]">Já tenho (R$)</label>
              <input
                type="number"
                min={0}
                step={100}
                value={initialAmount}
                onChange={(e) => setInitialAmount(Math.max(0, Number(e.target.value || 0)))}
                className="w-full px-3 py-2 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-sm font-semibold tabular-nums focus:outline-none focus:border-cyan-400"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-[var(--muted)]">Objetivo da meta (R$)</label>
              <input
                type="number"
                min={500}
                step={500}
                value={customGoalTarget}
                onChange={(e) =>
                  setCustomGoalTarget(Math.max(100, Number(e.target.value || 0)))
                }
                className="w-full px-3 py-2 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-sm font-semibold tabular-nums focus:outline-none focus:border-cyan-400"
              />
            </div>
          </>
        )}

        <div className="space-y-1">
          <label className="text-xs text-[var(--muted)]">Aporte mensal (R$)</label>
          <input
            type="number"
            min={0}
            step={50}
            value={monthlyDeposit}
            onChange={(e) => setMonthlyDeposit(Math.max(0, Number(e.target.value || 0)))}
            className="w-full px-3 py-2 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-sm font-semibold tabular-nums focus:outline-none focus:border-cyan-400"
          />
        </div>

        {mode === "wealth" && (
          <div className="space-y-1 sm:col-span-2">
            <label className="text-xs text-[var(--muted)]">
              Prazo: <strong className="text-[var(--text)]">{horizonYears} {horizonYears === 1 ? "ano" : "anos"}</strong> ({horizonYears * 12} meses)
            </label>
            <div className="flex flex-wrap items-center gap-1.5">
              {[1, 3, 5, 10, 15, 20].map((y) => (
                <button
                  key={y}
                  onClick={() => setHorizonYears(y)}
                  className={`px-3 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                    horizonYears === y
                      ? "bg-cyan-500/15 border-cyan-500/40 text-cyan-400"
                      : "bg-[var(--bg)] border-[var(--border)] text-[var(--muted)] hover:text-[var(--text)]"
                  }`}
                >
                  {y} {y === 1 ? "ano" : "anos"}
                </button>
              ))}
            </div>
          </div>
        )}

        {product === "custom" && (
          <div className="space-y-1">
            <label className="text-xs text-[var(--muted)] flex items-center gap-1">
              <Percent className="w-3 h-3" /> Taxa anual (% a.a.)
            </label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={0}
                max={60}
                step={0.25}
                value={customAnnualRate}
                onChange={(e) =>
                  setCustomAnnualRate(Math.max(0, Number(e.target.value || 0)))
                }
                className="w-24 px-3 py-2 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-sm font-semibold tabular-nums"
              />
              <label className="inline-flex items-center gap-1.5 text-xs text-[var(--muted)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={customTaxFree}
                  onChange={(e) => setCustomTaxFree(e.target.checked)}
                  className="accent-teal-400 cursor-pointer"
                />
                Isento IR
              </label>
            </div>
          </div>
        )}
      </div>

      {/* 4 KPI Summary Cards (Raio-X Líquido) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-2xl bg-gradient-to-br from-cyan-500/15 to-teal-500/10 border border-cyan-500/30 space-y-1">
          <p className="text-[11px] text-cyan-400 font-semibold">
            {mode === "goal" ? "Tempo até a Meta" : "Patrimônio Líquido Final"}
          </p>
          <p className="text-lg sm:text-xl font-bold tabular-nums whitespace-nowrap">
            {mode === "goal"
              ? formatDuration(mainSim.months, mainSim.capped)
              : formatBRL(mainSim.netFinal)}
          </p>
          <p className="text-[11px] text-[var(--muted)]">
            {mode === "goal"
              ? monthsSaved > 0
                ? `${monthsSaved} ${monthsSaved === 1 ? "mês" : "meses"} antes vs. parado`
                : `Meta: ${formatBRL(effectiveTarget)}`
              : discountInflation
                ? "Em poder de compra de hoje"
                : `Bruto: ${formatBRL(mainSim.grossFinal)}`}
          </p>
        </div>

        <div className="p-3.5 rounded-2xl bg-[var(--bg)] border border-[var(--border)] space-y-1">
          <p className="text-[11px] text-[var(--muted)]">Total Aportado (do bolso)</p>
          <p className="text-lg sm:text-xl font-bold tabular-nums whitespace-nowrap">
            {formatBRL(mainSim.totalInvested)}
          </p>
          <p className="text-[11px] text-[var(--muted)] tabular-nums">
            {mainSim.netFinal > 0
              ? `${((mainSim.totalInvested / mainSim.netFinal) * 100).toFixed(0)}% do total final`
              : "—"}
          </p>
        </div>

        <div className="p-3.5 rounded-2xl bg-[var(--bg)] border border-[var(--border)] space-y-1">
          <div className="flex items-center justify-between gap-1">
            <p className="text-[11px] text-teal-400 font-medium">Juros Líquidos Ganhos</p>
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/5 text-[var(--muted)] tabular-nums">
              {mainSim.irRatePct === 0 ? "IR 0%" : `IR ${mainSim.irRatePct}%`}
            </span>
          </div>
          <p className="text-lg sm:text-xl font-bold tabular-nums text-teal-400 whitespace-nowrap">
            +{formatBRL(mainSim.netInterest)}
          </p>
          <p className="text-[11px] text-[var(--muted)] tabular-nums">
            {mainSim.irRatePct === 0
              ? "Isento de Imposto de Renda"
              : `IR est.: -${formatBRL(mainSim.irAmount)}`}
          </p>
        </div>

        <div className="p-3.5 rounded-2xl bg-[var(--bg)] border border-[var(--border)] space-y-1">
          <p className="text-[11px] text-[var(--muted)]">Renda Passiva Mensal Líq.</p>
          <p className="text-lg sm:text-xl font-bold tabular-nums text-cyan-400 whitespace-nowrap">
            {formatBRL(mainSim.monthlyPassiveIncome)}/mês
          </p>
          <p className="text-[11px] text-[var(--muted)]">
            {discountInflation ? "Renda real estimada no final" : "Rendimento mensal no final"}
          </p>
        </div>
      </div>

      {/* Chart + Side-by-Side Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Area Chart (7 cols) */}
        <div className="lg:col-span-7 p-4 rounded-2xl bg-[var(--bg)] border border-[var(--border)] flex flex-col justify-between gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold">
                Curva de Juros Compostos ({activeProduct.name})
              </p>
              <p className="text-[11px] text-[var(--muted)]">
                Patrimônio líquido vs. valor que saiu do seu bolso
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px]">
              <span className="inline-flex items-center gap-1.5 text-teal-400">
                <span className="w-2.5 h-2.5 rounded-full bg-teal-400" />
                Líquido com juros
              </span>
              <span className="inline-flex items-center gap-1.5 text-[var(--muted)]">
                <span className="w-2.5 h-2.5 rounded-full bg-slate-500" />
                Total aportado
              </span>
            </div>
          </div>

          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={mainSim.series}
                margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="netGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2DD4BF" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#0EA5E9" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="invGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#64748B" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#64748B" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" />
                <XAxis
                  dataKey="label"
                  stroke="#94A3B8"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  stroke="#94A3B8"
                  fontSize={11}
                  width={68}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v: number) =>
                    v >= 1_000_000
                      ? `R$${(v / 1_000_000).toFixed(1)}M`
                      : v >= 1000
                        ? `R$${(v / 1000).toFixed(0)}k`
                        : `R$${v}`
                  }
                />
                <Tooltip
                  contentStyle={TOOLTIP_STYLE}
                  formatter={(value: unknown, name: unknown) => [
                    formatBRL(Number(value || 0)),
                    name === "netBalance" ? "Patrimônio líquido" : "Total aportado",
                  ]}
                />
                <Area
                  type="monotone"
                  dataKey="netBalance"
                  stroke="#2DD4BF"
                  strokeWidth={2.5}
                  fill="url(#netGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="invested"
                  stroke="#64748B"
                  strokeWidth={1.8}
                  strokeDasharray="4 4"
                  fill="url(#invGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 4-Scenario Side-by-Side Comparison (5 cols) */}
        <div className="lg:col-span-5 p-4 rounded-2xl bg-[var(--bg)] border border-[var(--border)] flex flex-col justify-between gap-3">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Award className="w-4 h-4 text-amber-400" />
                <p className="text-xs font-semibold">
                  Comparativo em {formatDuration(comparisonMonths, false)}
                </p>
              </div>
              <span className="text-[10px] text-[var(--muted)]">Líquido de IR</span>
            </div>

            <div className="space-y-2">
              {comparisons.map((c) => {
                const selected = product === c.id;
                return (
                  <button
                    key={c.id}
                    onClick={() => setProduct(c.id)}
                    className={`w-full text-left p-2.5 rounded-xl border transition cursor-pointer ${
                      selected
                        ? "bg-cyan-500/10 border-cyan-500/40"
                        : "bg-[var(--surface)] border-[var(--border)] hover:border-cyan-500/30"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-xs font-semibold truncate">{c.short}</span>
                        {c.taxFree && (
                          <ShieldCheck className="w-3.5 h-3.5 text-teal-400 shrink-0" />
                        )}
                        {c.isBest && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-teal-500/15 text-teal-400 font-semibold shrink-0">
                            Melhor
                          </span>
                        )}
                      </div>
                      <span className="text-xs font-bold tabular-nums whitespace-nowrap">
                        {formatBRL(c.sim.netFinal)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-1 text-[10px] text-[var(--muted)]">
                      <span>
                        {c.rate.toFixed(1)}% a.a. ·{" "}
                        {c.taxFree ? "Isento" : `IR ${c.sim.irRatePct}%`}
                      </span>
                      <span
                        className={`tabular-nums font-medium ${
                          c.diffVsPoupanca > 1 ? "text-teal-400" : "text-[var(--muted)]"
                        }`}
                      >
                        {c.id === "poupanca"
                          ? "Referência"
                          : `+${formatBRL(c.diffVsPoupanca)} vs Poupança`}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <button
            onClick={() =>
              onAskToquio(
                mode === "goal"
                  ? `Tóquio, usei a Calculadora Profissional para minha meta "${activeGoal?.name || "Meta personalizada"}" (${formatBRL(effectiveTarget)}) investindo ${formatBRL(monthlyDeposit)}/mês em ${activeProduct.name} (${activeProduct.rate.toFixed(2)}% a.a.). Deu ${formatDuration(mainSim.months, mainSim.capped)} com ${formatBRL(mainSim.netInterest)} de juros líquidos. Olhando meu fluxo de caixa real, essa estratégia faz sentido para mim?`
                  : `Tóquio, simulei investir ${formatBRL(effectiveInitial)} inicial + ${formatBRL(monthlyDeposit)}/mês por ${horizonYears} anos em ${activeProduct.name} (${activeProduct.rate.toFixed(2)}% a.a.), chegando em ${formatBRL(mainSim.netFinal)} líquidos e ~${formatBRL(mainSim.monthlyPassiveIncome)}/mês de renda passiva. Olhando minha realidade financeira atual, como posso tirar esse plano do papel?`
              )
            }
            className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#0EA5E9] to-[#2DD4BF] text-slate-950 font-semibold text-xs hover:brightness-110 transition cursor-pointer inline-flex items-center justify-center gap-2"
          >
            <MessageSquareText className="w-3.5 h-3.5" />
            Validar essa estratégia no Chat com a Tóquio
          </button>
        </div>
      </div>

      {/* Educational Footnote */}
      <div className="flex items-center gap-2 text-[11px] text-[var(--muted)] pt-1">
        <Sparkles className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
        <span>
          Simulação educativa baseada nas taxas atuais do Banco Central (Selic{" "}
          {baseSelic.toFixed(2)}% e IPCA {baseIpca.toFixed(2)}%). Rentabilidade passada ou
          estimada não garante retorno futuro.
        </span>
      </div>
    </div>
  );
}
