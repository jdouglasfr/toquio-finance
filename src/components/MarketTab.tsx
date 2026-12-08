"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  Calculator,
  LineChart,
  MessageSquareText,
  Plus,
  RefreshCw,
  Sparkles,
  Star,
  TrendingUp,
  X,
} from "lucide-react";
import { formatBRL } from "@/lib/format";
import type { FinancialSnapshot, MarketMacroData, WatchlistItem } from "@/lib/types";

interface MarketTabProps {
  snapshot: FinancialSnapshot;
  lightMode: boolean;
  onAskToquio: (prompt: string) => void;
}

const QUICK_PRESETS: Array<{
  symbol: string;
  label: string;
  category: WatchlistItem["category"];
}> = [
  { symbol: "BMFBOVESPA:ITUB4", label: "ITUB4", category: "Ações BR" },
  { symbol: "BMFBOVESPA:VALE3", label: "VALE3", category: "Ações BR" },
  { symbol: "BMFBOVESPA:WEGE3", label: "WEGE3", category: "Ações BR" },
  { symbol: "BMFBOVESPA:HGLG11", label: "HGLG11", category: "FIIs" },
  { symbol: "BINANCE:ETHUSDT", label: "Ethereum", category: "Cripto" },
  { symbol: "BINANCE:SOLUSDT", label: "Solana", category: "Cripto" },
  { symbol: "NASDAQ:AAPL", label: "Apple", category: "Exterior" },
  { symbol: "FOREXCOM:SPXUSD", label: "S&P 500", category: "Índices" },
];

const CATEGORIES: WatchlistItem["category"][] = [
  "Ações BR",
  "FIIs",
  "Cripto",
  "Exterior",
  "Índices",
  "Câmbio",
];

const TradingViewEmbed = memo(function TradingViewEmbed({
  scriptUrl,
  config,
  className = "",
  minHeight,
}: {
  scriptUrl: string;
  config: Record<string, unknown>;
  className?: string;
  minHeight?: number;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const configJson = JSON.stringify(config);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    container.innerHTML = "";

    const widgetSlot = document.createElement("div");
    widgetSlot.className = "tradingview-widget-container__widget";
    widgetSlot.style.width = "100%";
    widgetSlot.style.height = "100%";
    container.appendChild(widgetSlot);

    const script = document.createElement("script");
    script.src = scriptUrl;
    script.type = "text/javascript";
    script.async = true;
    script.innerHTML = configJson;
    container.appendChild(script);

    return () => {
      container.innerHTML = "";
    };
  }, [scriptUrl, configJson]);

  return (
    <div
      ref={containerRef}
      className={`tradingview-widget-container w-full overflow-hidden ${className}`}
      style={minHeight ? { height: `${minHeight}px` } : undefined}
    />
  );
});

function simulateMonthsToGoal(
  currentAmount: number,
  targetAmount: number,
  monthlyContribution: number,
  annualRatePct: number,
  netTaxFactor = 0.85 // 15% IR de longo prazo sobre o rendimento
): { months: number; totalInvested: number; totalInterest: number; capped: boolean } {
  const remaining = Math.max(0, targetAmount - currentAmount);
  if (remaining <= 0) {
    return { months: 0, totalInvested: 0, totalInterest: 0, capped: false };
  }
  if (monthlyContribution <= 0 && annualRatePct <= 0) {
    return { months: 600, totalInvested: 0, totalInterest: 0, capped: true };
  }

  const monthlyGross = Math.pow(1 + annualRatePct / 100, 1 / 12) - 1;
  const monthlyNet = monthlyGross * netTaxFactor;

  let balance = currentAmount;
  let contributed = 0;
  let months = 0;
  const MAX_MONTHS = 600; // 50 years cap

  while (balance < targetAmount && months < MAX_MONTHS) {
    balance = balance * (1 + monthlyNet) + monthlyContribution;
    contributed += monthlyContribution;
    months += 1;
  }

  const totalInterest = Math.max(0, balance - currentAmount - contributed);
  return {
    months,
    totalInvested: contributed,
    totalInterest,
    capped: months >= MAX_MONTHS && balance < targetAmount,
  };
}

function formatMonthsLabel(months: number, capped: boolean): string {
  if (capped) return "+50 anos";
  if (months <= 0) return "Meta atingida!";
  const years = Math.floor(months / 12);
  const rem = months % 12;
  if (years === 0) return `${rem} ${rem === 1 ? "mês" : "meses"}`;
  if (rem === 0) return `${years} ${years === 1 ? "ano" : "anos"}`;
  return `${years}a ${rem}m`;
}

export function MarketTab({ snapshot, lightMode, onAskToquio }: MarketTabProps) {
  const [macro, setMacro] = useState<MarketMacroData | null>(null);
  const [macroLoading, setMacroLoading] = useState(true);
  const [watchlist, setWatchlist] = useState<WatchlistItem[]>([]);
  const [selectedSymbol, setSelectedSymbol] = useState<string>("BMFBOVESPA:IBOV");
  const [selectedLabel, setSelectedLabel] = useState<string>("Ibovespa");

  // Add-asset form
  const [showAddForm, setShowAddForm] = useState(false);
  const [newSymbol, setNewSymbol] = useState("");
  const [newLabel, setNewLabel] = useState("");
  const [newCategory, setNewCategory] = useState<WatchlistItem["category"]>("Ações BR");
  const [savingAsset, setSavingAsset] = useState(false);

  // Simulator state
  const [selectedGoalId, setSelectedGoalId] = useState<string>(
    snapshot.goals[0]?.id || "custom"
  );
  const [customTarget, setCustomTarget] = useState<number>(30000);
  const [customCurrent, setCustomCurrent] = useState<number>(2000);
  const [monthlyDeposit, setMonthlyDeposit] = useState<number>(1000);
  const [cdiPercent, setCdiPercent] = useState<number>(100);

  const loadMacro = useCallback(async (force = false) => {
    setMacroLoading(true);
    try {
      const res = await fetch(`/api/market${force ? "?refresh=1" : ""}`, {
        cache: "no-store",
      });
      if (res.ok) {
        setMacro((await res.json()) as MarketMacroData);
      }
    } catch {
      // Keep previous macro data gracefully
    } finally {
      setMacroLoading(false);
    }
  }, []);

  const loadWatchlist = useCallback(async () => {
    try {
      const res = await fetch("/api/watchlist", { cache: "no-store" });
      if (res.ok) {
        const list = (await res.json()) as WatchlistItem[];
        setWatchlist(list);
        if (list.length > 0) {
          setSelectedSymbol((prev) =>
            list.some((w) => w.symbol === prev) ? prev : list[0].symbol
          );
          setSelectedLabel((prev) => {
            const found = list.find((w) => w.symbol === selectedSymbol);
            return found ? found.label : list[0].label;
          });
        }
      }
    } catch {
      // ignore
    }
  }, [selectedSymbol]);

  useEffect(() => {
    void loadMacro(false);
    void loadWatchlist();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleAddWatchlist(
    sym = newSymbol,
    lbl = newLabel,
    cat = newCategory
  ) {
    if (!sym.trim() || savingAsset) return;
    setSavingAsset(true);
    try {
      const res = await fetch("/api/watchlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ symbol: sym, label: lbl, category: cat }),
      });
      if (res.ok) {
        const created = (await res.json()) as WatchlistItem;
        setWatchlist((prev) =>
          prev.some((w) => w.id === created.id) ? prev : [...prev, created]
        );
        setSelectedSymbol(created.symbol);
        setSelectedLabel(created.label);
        setNewSymbol("");
        setNewLabel("");
        setShowAddForm(false);
      }
    } finally {
      setSavingAsset(false);
    }
  }

  async function handleDeleteWatchlist(id: string) {
    setWatchlist((prev) => prev.filter((w) => w.id !== id));
    await fetch(`/api/watchlist?id=${encodeURIComponent(id)}`, { method: "DELETE" });
  }

  const tvTheme = lightMode ? "light" : "dark";

  const tickerConfig = useMemo(
    () => ({
      symbols: [
        { proName: "BMFBOVESPA:IBOV", title: "Ibovespa" },
        { proName: "FX_IDC:USDBRL", title: "Dólar" },
        { proName: "BINANCE:BTCUSDT", title: "Bitcoin" },
        { proName: "BINANCE:ETHUSDT", title: "Ethereum" },
        { proName: "FOREXCOM:SPXUSD", title: "S&P 500" },
        { proName: "BMFBOVESPA:PETR4", title: "PETR4" },
        { proName: "BMFBOVESPA:VALE3", title: "VALE3" },
        { proName: "BMFBOVESPA:ITUB4", title: "ITUB4" },
        { proName: "NASDAQ:NVDA", title: "NVIDIA" },
      ],
      showSymbolLogo: true,
      isTransparent: true,
      displayMode: "adaptive",
      colorTheme: tvTheme,
      locale: "br",
    }),
    [tvTheme]
  );

  const chartConfig = useMemo(
    () => ({
      width: "100%",
      height: 480,
      autosize: false,
      symbol: selectedSymbol,
      interval: "D",
      timezone: "America/Sao_Paulo",
      theme: tvTheme,
      style: "1",
      locale: "br",
      allow_symbol_change: true,
      calendar: false,
      hide_top_toolbar: false,
      hide_legend: false,
      save_image: false,
      backgroundColor: lightMode ? "#FFFFFF" : "#0B1220",
      gridColor: lightMode ? "rgba(15, 23, 42, 0.06)" : "rgba(148, 163, 184, 0.08)",
      support_host: "https://www.tradingview.com",
    }),
    [selectedSymbol, tvTheme, lightMode]
  );

  const overviewConfig = useMemo(
    () => ({
      colorTheme: tvTheme,
      dateRange: "1M",
      showChart: true,
      locale: "br",
      width: "100%",
      height: 440,
      isTransparent: true,
      showSymbolLogo: true,
      showFloatingTooltip: true,
      plotLineColorGrowing: "rgba(45, 212, 191, 1)",
      plotLineColorFalling: "rgba(251, 113, 133, 1)",
      gridLineColor: "rgba(148, 163, 184, 0.08)",
      scaleFontColor: lightMode ? "#475569" : "#94A3B8",
      belowLineFillColorGrowing: "rgba(45, 212, 191, 0.12)",
      belowLineFillColorFalling: "rgba(251, 113, 133, 0.12)",
      tabs: [
        {
          title: "Índices",
          symbols: [
            { s: "BMFBOVESPA:IBOV", d: "Ibovespa" },
            { s: "FOREXCOM:SPXUSD", d: "S&P 500" },
            { s: "FOREXCOM:NSXUSD", d: "Nasdaq 100" },
            { s: "BMFBOVESPA:IFIX", d: "IFIX (FIIs)" },
          ],
        },
        {
          title: "Ações BR",
          symbols: [
            { s: "BMFBOVESPA:PETR4", d: "Petrobras" },
            { s: "BMFBOVESPA:VALE3", d: "Vale" },
            { s: "BMFBOVESPA:ITUB4", d: "Itaú" },
            { s: "BMFBOVESPA:WEGE3", d: "WEG" },
            { s: "BMFBOVESPA:MXRF11", d: "MXRF11 (FII)" },
          ],
        },
        {
          title: "Cripto",
          symbols: [
            { s: "BINANCE:BTCUSDT", d: "Bitcoin" },
            { s: "BINANCE:ETHUSDT", d: "Ethereum" },
            { s: "BINANCE:SOLUSDT", d: "Solana" },
          ],
        },
        {
          title: "Câmbio",
          symbols: [
            { s: "FX_IDC:USDBRL", d: "Dólar / Real" },
            { s: "FX_IDC:EURBRL", d: "Euro / Real" },
          ],
        },
      ],
    }),
    [tvTheme, lightMode]
  );

  // Simulator calculation
  const activeGoal = snapshot.goals.find((g) => g.id === selectedGoalId) || null;
  const simTarget = activeGoal ? activeGoal.targetAmount : customTarget;
  const simCurrent = activeGoal ? activeGoal.currentAmount : customCurrent;
  const baseCdiRate = macro?.cdi?.value ?? 13.65;
  const effectiveAnnualRate = (baseCdiRate * cdiPercent) / 100;

  const noYieldSim = useMemo(
    () => simulateMonthsToGoal(simCurrent, simTarget, monthlyDeposit, 0, 1),
    [simCurrent, simTarget, monthlyDeposit]
  );
  const cdiSim = useMemo(
    () =>
      simulateMonthsToGoal(
        simCurrent,
        simTarget,
        monthlyDeposit,
        effectiveAnnualRate,
        0.85
      ),
    [simCurrent, simTarget, monthlyDeposit, effectiveAnnualRate]
  );
  const monthsSaved = Math.max(0, noYieldSim.months - cdiSim.months);

  function renderChangeBadge(pct: number | null | undefined) {
    if (pct === null || pct === undefined) return null;
    const positive = pct >= 0;
    return (
      <span
        className={`inline-flex items-center gap-0.5 text-[11px] font-semibold px-1.5 py-0.5 rounded-md tabular-nums ${
          positive
            ? "bg-teal-500/15 text-teal-400"
            : "bg-rose-500/15 text-rose-400"
        }`}
      >
        {positive ? (
          <ArrowUpRight className="w-3 h-3" />
        ) : (
          <ArrowDownRight className="w-3 h-3" />
        )}
        {positive ? "+" : ""}
        {pct.toFixed(2)}%
      </span>
    );
  }

  return (
    <div className="space-y-5">
      {/* 1. Ticker Tape */}
      <div className="card-surface overflow-hidden py-1">
        <TradingViewEmbed
          scriptUrl="https://s3.tradingview.com/external-embedding/embed-widget-ticker-tape.js"
          config={tickerConfig}
          minHeight={46}
        />
      </div>

      {/* 2. Macro BR Live Cards */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-cyan-400" />
            <h2 className="text-sm font-semibold">Termômetro de Mercado (Brasil & Global)</h2>
          </div>
          <button
            onClick={() => void loadMacro(true)}
            disabled={macroLoading}
            className="inline-flex items-center gap-1.5 text-xs text-[var(--muted)] hover:text-cyan-400 transition cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${macroLoading ? "animate-spin text-cyan-400" : ""}`} />
            Atualizar
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Dólar */}
          <div className="card-surface p-4 space-y-1.5">
            <div className="flex items-center justify-between gap-1">
              <span className="text-xs text-[var(--muted)]">Dólar (USD/BRL)</span>
              {renderChangeBadge(macro?.usdBrl?.changePct)}
            </div>
            <p className="text-lg sm:text-xl font-bold tabular-nums whitespace-nowrap">
              {macro?.usdBrl ? formatBRL(macro.usdBrl.value) : macroLoading ? "..." : "—"}
            </p>
            <p className="text-[11px] text-[var(--muted)]">
              {macro?.eurBrl ? `Euro: ${formatBRL(macro.eurBrl.value)}` : "Câmbio comercial"}
            </p>
          </div>

          {/* Bitcoin */}
          <div className="card-surface p-4 space-y-1.5">
            <div className="flex items-center justify-between gap-1">
              <span className="text-xs text-[var(--muted)]">Bitcoin (BTC)</span>
              {renderChangeBadge(macro?.btcBrl?.changePct)}
            </div>
            <p className="text-lg sm:text-xl font-bold tabular-nums whitespace-nowrap">
              {macro?.btcBrl ? formatBRL(macro.btcBrl.value) : macroLoading ? "..." : "—"}
            </p>
            <p className="text-[11px] text-[var(--muted)] tabular-nums">
              {macro?.btcUsd
                ? `US$ ${macro.btcUsd.value.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}`
                : "Cotação 24h"}
            </p>
          </div>

          {/* Selic / CDI */}
          <div className="card-surface p-4 space-y-1.5">
            <div className="flex items-center justify-between gap-1">
              <span className="text-xs text-[var(--muted)]">Taxa Selic</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-cyan-500/10 text-cyan-400 font-medium">
                BCB
              </span>
            </div>
            <p className="text-lg sm:text-xl font-bold tabular-nums text-cyan-400">
              {macro?.selic ? `${macro.selic.value.toFixed(2)}% a.a.` : macroLoading ? "..." : "—"}
            </p>
            <p className="text-[11px] text-[var(--muted)] tabular-nums">
              {macro?.cdi ? `CDI est.: ${macro.cdi.value.toFixed(2)}% a.a.` : "Renda fixa Brasil"}
            </p>
          </div>

          {/* IPCA 12m */}
          <div className="card-surface p-4 space-y-1.5">
            <div className="flex items-center justify-between gap-1">
              <span className="text-xs text-[var(--muted)]">IPCA (12 meses)</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-teal-500/10 text-teal-400 font-medium">
                Inflação
              </span>
            </div>
            <p className="text-lg sm:text-xl font-bold tabular-nums">
              {macro?.ipca12m ? `${macro.ipca12m.value.toFixed(2)}%` : macroLoading ? "..." : "—"}
            </p>
            <p className="text-[11px] text-[var(--muted)]">
              {macro?.selic && macro?.ipca12m
                ? `Juro real ~${(macro.selic.value - macro.ipca12m.value).toFixed(1)}% a.a.`
                : "Acumulado 12m · BCB"}
            </p>
          </div>
        </div>
      </div>

      {/* 3. Watchlist Pessoal (Neon Postgres) + Gráfico TradingView */}
      <div className="card-surface p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Star className="w-4 h-4 text-amber-400" />
            <div>
              <h3 className="text-sm font-semibold">Minha Watchlist & Gráfico TradingView</h3>
              <p className="text-[11px] text-[var(--muted)]">
                Salva no seu Neon Postgres · clique em um ativo para trocar o gráfico
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setShowAddForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/5 border border-[var(--border)] text-xs font-medium hover:border-cyan-500/40 hover:text-cyan-400 transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Adicionar ativo
            </button>
            <button
              onClick={() =>
                onAskToquio(
                  `Tóquio, estou analisando ${selectedLabel} (${selectedSymbol}) na aba Mercado. Me explique de forma simples o que é esse ativo, qual o nível de risco e como ele se encaixa considerando minhas metas atuais e meu orçamento.`
                )
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-[#0EA5E9] to-[#2DD4BF] text-slate-950 font-semibold text-xs hover:brightness-110 transition cursor-pointer"
            >
              <MessageSquareText className="w-3.5 h-3.5" />
              Perguntar à Tóquio sobre {selectedLabel}
            </button>
          </div>
        </div>

        {/* Watchlist Chips */}
        <div className="flex flex-wrap gap-2">
          {watchlist.map((item) => {
            const active = item.symbol === selectedSymbol;
            return (
              <div
                key={item.id}
                className={`group inline-flex items-center gap-1.5 pl-3 pr-2 py-1.5 rounded-xl border text-xs transition ${
                  active
                    ? "bg-cyan-500/15 border-cyan-500/40 text-cyan-400 font-semibold"
                    : "bg-[var(--bg)] border-[var(--border)] text-[var(--text)] hover:border-cyan-500/30"
                }`}
              >
                <button
                  onClick={() => {
                    setSelectedSymbol(item.symbol);
                    setSelectedLabel(item.label);
                  }}
                  className="inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span>{item.label}</span>
                  <span className="text-[10px] opacity-60">{item.category}</span>
                </button>
                <button
                  onClick={() => void handleDeleteWatchlist(item.id)}
                  title={`Remover ${item.label}`}
                  className="p-0.5 rounded-md opacity-40 hover:opacity-100 hover:text-rose-400 transition cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            );
          })}
        </div>

        {/* Inline Add Asset Drawer */}
        {showAddForm && (
          <div className="p-3.5 rounded-2xl bg-[var(--bg)] border border-[var(--border)] space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              <input
                type="text"
                value={newSymbol}
                onChange={(e) => setNewSymbol(e.target.value)}
                placeholder="Código (ex: ITUB4, BTC, AAPL)"
                className="px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs focus:outline-none focus:border-cyan-400"
              />
              <input
                type="text"
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                placeholder="Nome (opcional, ex: Itaú)"
                className="px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs focus:outline-none focus:border-cyan-400"
              />
              <select
                value={newCategory}
                onChange={(e) =>
                  setNewCategory(e.target.value as WatchlistItem["category"])
                }
                className="px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs focus:outline-none focus:border-cyan-400"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <button
                onClick={() => void handleAddWatchlist()}
                disabled={savingAsset || !newSymbol.trim()}
                className="px-4 py-2 rounded-xl bg-cyan-500 text-slate-950 font-semibold text-xs hover:brightness-110 disabled:opacity-50 cursor-pointer"
              >
                {savingAsset ? "Salvando..." : "Salvar na Watchlist"}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-[var(--muted)] mr-1">Sugestões rápidas:</span>
              {QUICK_PRESETS.filter(
                (p) => !watchlist.some((w) => w.symbol === p.symbol)
              ).map((preset) => (
                <button
                  key={preset.symbol}
                  onClick={() =>
                    void handleAddWatchlist(preset.symbol, preset.label, preset.category)
                  }
                  className="text-[11px] px-2.5 py-1 rounded-lg bg-[var(--surface)] border border-[var(--border)] hover:border-cyan-500/40 hover:text-cyan-400 transition cursor-pointer"
                >
                  + {preset.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Interactive TradingView Advanced Chart */}
        <div className="rounded-2xl overflow-hidden border border-[var(--border)] h-[480px]">
          <TradingViewEmbed
            scriptUrl="https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js"
            config={chartConfig}
            minHeight={480}
          />
        </div>
      </div>

      {/* 4. Bottom Grid: Market Overview + Simulador de Meta com CDI Real */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* TradingView Market Overview */}
        <div className="card-surface p-4 sm:p-5 space-y-3">
          <div className="flex items-center gap-2">
            <LineChart className="w-4 h-4 text-teal-400" />
            <div>
              <h3 className="text-sm font-semibold">Resumo de Mercado</h3>
              <p className="text-[11px] text-[var(--muted)]">
                Índices, ações brasileiras, cripto e câmbio via TradingView
              </p>
            </div>
          </div>
          <TradingViewEmbed
            scriptUrl="https://s3.tradingview.com/external-embedding/embed-widget-market-overview.js"
            config={overviewConfig}
            minHeight={440}
          />
        </div>

        {/* Simulador de Meta com CDI Real */}
        <div className="card-surface p-4 sm:p-5 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Calculator className="w-4 h-4 text-cyan-400" />
                <div>
                  <h3 className="text-sm font-semibold">Simulador de Meta com CDI Real</h3>
                  <p className="text-[11px] text-[var(--muted)]">
                    Compare guardar parado vs. rendendo no CDI atual ({baseCdiRate.toFixed(2)}% a.a.)
                  </p>
                </div>
              </div>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-teal-500/10 border border-teal-500/30 text-teal-400 font-medium">
                IR 15% incluso
              </span>
            </div>

            {/* Goal selector */}
            <div className="space-y-1.5">
              <label className="text-xs text-[var(--muted)]">Escolha uma meta sua</label>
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

            {selectedGoalId === "custom" && (
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] text-[var(--muted)]">Já tenho (R$)</label>
                  <input
                    type="number"
                    min={0}
                    step={100}
                    value={customCurrent}
                    onChange={(e) => setCustomCurrent(Math.max(0, Number(e.target.value || 0)))}
                    className="w-full px-3 py-2 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-xs tabular-nums"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] text-[var(--muted)]">Objetivo (R$)</label>
                  <input
                    type="number"
                    min={100}
                    step={500}
                    value={customTarget}
                    onChange={(e) => setCustomTarget(Math.max(100, Number(e.target.value || 0)))}
                    className="w-full px-3 py-2 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-xs tabular-nums"
                  />
                </div>
              </div>
            )}

            {/* Monthly deposit + CDI % */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs text-[var(--muted)]">Aporte mensal (R$)</label>
                <input
                  type="number"
                  min={50}
                  step={50}
                  value={monthlyDeposit}
                  onChange={(e) =>
                    setMonthlyDeposit(Math.max(0, Number(e.target.value || 0)))
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-sm font-semibold tabular-nums focus:outline-none focus:border-cyan-400"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs text-[var(--muted)]">Rendimento (% do CDI)</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {[100, 105, 110].map((pct) => (
                    <button
                      key={pct}
                      onClick={() => setCdiPercent(pct)}
                      className={`py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                        cdiPercent === pct
                          ? "bg-cyan-500/15 border-cyan-500/40 text-cyan-400"
                          : "bg-[var(--bg)] border-[var(--border)] text-[var(--muted)] hover:text-[var(--text)]"
                      }`}
                    >
                      {pct}%
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Comparison Cards */}
            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="p-3.5 rounded-2xl bg-[var(--bg)] border border-[var(--border)] space-y-1">
                <p className="text-[11px] text-[var(--muted)]">Parado na conta (0%)</p>
                <p className="text-lg font-bold tabular-nums">
                  {formatMonthsLabel(noYieldSim.months, noYieldSim.capped)}
                </p>
                <p className="text-[11px] text-[var(--muted)] tabular-nums">
                  Falta: {formatBRL(Math.max(0, simTarget - simCurrent))}
                </p>
              </div>

              <div className="p-3.5 rounded-2xl bg-teal-500/10 border border-teal-500/30 space-y-1">
                <p className="text-[11px] text-teal-400 font-medium">
                  Rendendo {cdiPercent}% do CDI
                </p>
                <p className="text-lg font-bold tabular-nums text-teal-400">
                  {formatMonthsLabel(cdiSim.months, cdiSim.capped)}
                </p>
                <p className="text-[11px] text-[var(--muted)] tabular-nums">
                  Juros ganhos: +{formatBRL(cdiSim.totalInterest)}
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-cyan-500/10 border border-cyan-500/25 flex items-start gap-2.5 text-xs">
              <Sparkles className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                {monthsSaved > 0 ? (
                  <>
                    Investindo em renda fixa a <strong>{cdiPercent}% do CDI</strong> (
                    {effectiveAnnualRate.toFixed(2)}% a.a.), você chega na sua meta{" "}
                    <strong className="text-cyan-400">
                      {monthsSaved} {monthsSaved === 1 ? "mês" : "meses"} antes
                    </strong>{" "}
                    e ganha cerca de{" "}
                    <strong className="text-teal-400">
                      {formatBRL(cdiSim.totalInterest)}
                    </strong>{" "}
                    só de juros compostos!
                  </>
                ) : (
                  <>
                    Com aporte de <strong>{formatBRL(monthlyDeposit)}/mês</strong>, o rendimento
                    de <strong>{cdiPercent}% do CDI</strong> já gera cerca de{" "}
                    <strong className="text-teal-400">
                      {formatBRL(cdiSim.totalInterest)}
                    </strong>{" "}
                    em juros líquidos até bater a meta.
                  </>
                )}
              </p>
            </div>
          </div>

          <button
            onClick={() =>
              onAskToquio(
                `Tóquio, simulei minha meta "${activeGoal?.name || "Meta personalizada"}" (${formatBRL(simTarget)}) com aportes de ${formatBRL(monthlyDeposit)}/mês a ${cdiPercent}% do CDI (Selic atual de ${macro?.selic?.value?.toFixed(2) ?? "14"}%). Olhando meu fluxo de caixa livre e meus gastos atuais, esse aporte mensal cabe com folga?`
              )
            }
            className="w-full py-2.5 rounded-xl bg-white/5 border border-[var(--border)] hover:border-cyan-500/40 hover:text-cyan-400 text-xs font-semibold transition cursor-pointer inline-flex items-center justify-center gap-2"
          >
            <MessageSquareText className="w-3.5 h-3.5" />
            Validar esse plano no Chat com a Tóquio
          </button>
        </div>
      </div>
    </div>
  );
}
