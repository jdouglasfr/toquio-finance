"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  Briefcase,
  LineChart,
  MessageSquareText,
  Plus,
  RefreshCw,
  Star,
  TrendingUp,
  X,
} from "lucide-react";
import { formatBRL } from "@/lib/format";
import type { FinancialSnapshot, MarketMacroData, WatchlistItem } from "@/lib/types";
import { InvestmentCalculator } from "./InvestmentCalculator";
import { TargetPortfolioTab } from "./TargetPortfolioTab";

interface MarketTabProps {
  snapshot: FinancialSnapshot;
  lightMode: boolean;
  initialSubTab?: "overview" | "portfolio";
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
      className={`tradingview-widget-container relative z-0 isolate w-full overflow-hidden ${className}`}
      style={minHeight ? { height: `${minHeight}px` } : undefined}
    />
  );
});

export function MarketTab({
  snapshot,
  lightMode,
  initialSubTab = "overview",
  onAskToquio,
}: MarketTabProps) {
  const [subTab, setSubTab] = useState<"overview" | "portfolio">(initialSubTab);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);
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
      isTransparent: !lightMode,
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
      isTransparent: !lightMode,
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

  function handleOpenChartFromPortfolio(tvSymbol: string, label: string) {
    setSelectedSymbol(tvSymbol);
    setSelectedLabel(label);
    setSubTab("overview");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <div className="space-y-5">
      {/* Sub-tab Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex p-1 rounded-xl bg-[var(--surface)] border border-[var(--border)]">
          <button
            onClick={() => setSubTab("overview")}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
              subTab === "overview"
                ? "bg-cyan-500/20 text-cyan-400"
                : "text-[var(--muted)] hover:text-[var(--text)]"
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            Painel & Calculadora
          </button>
          <button
            onClick={() => setSubTab("portfolio")}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
              subTab === "portfolio"
                ? "bg-teal-500/20 text-teal-400"
                : "text-[var(--muted)] hover:text-[var(--text)]"
            }`}
          >
            <Briefcase className="w-3.5 h-3.5" />
            Minha Carteira Alvo
          </button>
        </div>
      </div>

      {subTab === "portfolio" ? (
        <TargetPortfolioTab
          onOpenChart={handleOpenChartFromPortfolio}
          onAskToquio={onAskToquio}
        />
      ) : (
        <>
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

      {/* 4. Calculadora Profissional do Investidor (Full Width) */}
      <InvestmentCalculator
        snapshot={snapshot}
        macro={macro}
        onAskToquio={onAskToquio}
      />

      {/* 5. TradingView Market Overview (Full Width) */}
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
        </>
      )}
    </div>
  );
}
