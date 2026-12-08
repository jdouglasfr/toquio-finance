"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  Briefcase,
  Check,
  CheckCircle2,
  Download,
  Edit3,
  LineChart,
  MessageSquareText,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  Wallet,
  X,
} from "lucide-react";
import { formatBRL } from "@/lib/format";
import type {
  LiveAssetQuote,
  PortfolioPillar,
  TargetPortfolioAsset,
} from "@/lib/types";

interface TargetPortfolioTabProps {
  onOpenChart: (tvSymbol: string, label: string) => void;
  onAskToquio: (prompt: string) => void;
}

const PILLARS: PortfolioPillar[] = ["Ações", "FIIs", "Renda Fixa", "Exterior"];

const PILLAR_COLORS: Record<PortfolioPillar, string> = {
  Ações: "text-cyan-400 bg-cyan-500/10 border-cyan-500/30",
  FIIs: "text-teal-400 bg-teal-500/10 border-teal-500/30",
  "Renda Fixa": "text-amber-400 bg-amber-500/10 border-amber-500/30",
  Exterior: "text-indigo-400 bg-indigo-500/10 border-indigo-500/30",
};

interface AssetFormState {
  id?: string;
  portfolioName: string;
  pillar: PortfolioPillar;
  ticker: string;
  name: string;
  targetWeightPct: string;
  ceilingPrice: string;
  referenceNote: string;
  expectedDyPct: string;
  owned: boolean;
  notes: string;
}

const EMPTY_FORM = (portfolioName: string): AssetFormState => ({
  portfolioName,
  pillar: "Ações",
  ticker: "",
  name: "",
  targetWeightPct: "5",
  ceilingPrice: "",
  referenceNote: "",
  expectedDyPct: "",
  owned: false,
  notes: "",
});

export function TargetPortfolioTab({
  onOpenChart,
  onAskToquio,
}: TargetPortfolioTabProps) {
  const [assets, setAssets] = useState<TargetPortfolioAsset[]>([]);
  const [loading, setLoading] = useState(true);
  const [quotes, setQuotes] = useState<Record<string, LiveAssetQuote>>({});
  const [quotesLoading, setQuotesLoading] = useState(false);

  const [selectedPortfolio, setSelectedPortfolio] = useState<string>("Enxuta");
  const [selectedPillar, setSelectedPillar] = useState<PortfolioPillar | "Todos">("Todos");
  const [contributionAmount, setContributionAmount] = useState<number>(1000);
  const [onlyBelowCeiling, setOnlyBelowCeiling] = useState(false);

  // Add / Edit drawer
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<AssetFormState>(() => EMPTY_FORM("Enxuta"));
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const importInputRef = useRef<HTMLInputElement>(null);

  const loadQuotesFor = useCallback(async (list: TargetPortfolioAsset[]) => {
    const tickers = Array.from(
      new Set(
        list
          .map((a) => a.ticker.trim().toUpperCase())
          .filter((t) => t && !t.includes(" ") && !t.includes("/"))
      )
    );
    if (tickers.length === 0) return;
    setQuotesLoading(true);
    try {
      const res = await fetch(
        `/api/quotes?tickers=${encodeURIComponent(tickers.join(","))}`,
        { cache: "no-store" }
      );
      if (res.ok) {
        setQuotes((await res.json()) as Record<string, LiveAssetQuote>);
      }
    } finally {
      setQuotesLoading(false);
    }
  }, []);

  const loadPortfolio = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/portfolio", { cache: "no-store" });
      if (res.ok) {
        const list = (await res.json()) as TargetPortfolioAsset[];
        setAssets(list);
        const names = Array.from(new Set(list.map((a) => a.portfolioName)));
        if (names.length > 0 && !names.includes(selectedPortfolio)) {
          setSelectedPortfolio(names.includes("Enxuta") ? "Enxuta" : names[0]);
        }
        void loadQuotesFor(list);
      }
    } finally {
      setLoading(false);
    }
  }, [loadQuotesFor, selectedPortfolio]);

  useEffect(() => {
    void loadPortfolio();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const portfolioNames = useMemo(() => {
    const set = new Set(assets.map((a) => a.portfolioName));
    if (set.size === 0) set.add("Enxuta");
    const order = ["Enxuta", "Renda", "Valorização"];
    return Array.from(set).sort((a, b) => {
      const ia = order.indexOf(a);
      const ib = order.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b);
    });
  }, [assets]);

  const activeAssets = useMemo(
    () => assets.filter((a) => a.portfolioName === selectedPortfolio),
    [assets, selectedPortfolio]
  );

  const totalWeight = useMemo(
    () => activeAssets.reduce((sum, a) => sum + a.targetWeightPct, 0),
    [activeAssets]
  );

  const pillarTotals = useMemo(() => {
    const map: Record<PortfolioPillar, { weight: number; count: number }> = {
      Ações: { weight: 0, count: 0 },
      FIIs: { weight: 0, count: 0 },
      "Renda Fixa": { weight: 0, count: 0 },
      Exterior: { weight: 0, count: 0 },
    };
    for (const a of activeAssets) {
      if (map[a.pillar]) {
        map[a.pillar].weight += a.targetWeightPct;
        map[a.pillar].count += 1;
      }
    }
    return map;
  }, [activeAssets]);

  const filteredAssets = useMemo(() => {
    return activeAssets.filter((a) => {
      if (selectedPillar !== "Todos" && a.pillar !== selectedPillar) return false;
      if (onlyBelowCeiling) {
        const q = quotes[a.ticker];
        if (!a.ceilingPrice || !q || q.price > a.ceilingPrice) return false;
      }
      return true;
    });
  }, [activeAssets, selectedPillar, onlyBelowCeiling, quotes]);

  const belowCeilingCount = useMemo(() => {
    return activeAssets.filter((a) => {
      const q = quotes[a.ticker];
      return Boolean(a.ceilingPrice && q && q.price <= a.ceilingPrice);
    }).length;
  }, [activeAssets, quotes]);

  function openNewForm() {
    setForm(EMPTY_FORM(selectedPortfolio));
    setShowForm(true);
  }

  function openEditForm(asset: TargetPortfolioAsset) {
    setForm({
      id: asset.id,
      portfolioName: asset.portfolioName,
      pillar: asset.pillar,
      ticker: asset.ticker,
      name: asset.name,
      targetWeightPct: String(asset.targetWeightPct),
      ceilingPrice: asset.ceilingPrice !== null ? String(asset.ceilingPrice) : "",
      referenceNote: asset.referenceNote,
      expectedDyPct: asset.expectedDyPct !== null ? String(asset.expectedDyPct) : "",
      owned: asset.owned,
      notes: asset.notes,
    });
    setShowForm(true);
  }

  async function handleSubmitForm(e: React.FormEvent) {
    e.preventDefault();
    if (!form.ticker.trim() || saving) return;
    setSaving(true);
    try {
      const payload = {
        id: form.id,
        portfolioName: form.portfolioName.trim() || selectedPortfolio,
        pillar: form.pillar,
        ticker: form.ticker.trim().toUpperCase(),
        name: form.name.trim() || form.ticker.trim().toUpperCase(),
        targetWeightPct: Number(form.targetWeightPct.replace(",", ".")) || 0,
        ceilingPrice: form.ceilingPrice.trim()
          ? Number(form.ceilingPrice.replace(",", "."))
          : null,
        referenceNote: form.referenceNote.trim(),
        expectedDyPct: form.expectedDyPct.trim()
          ? Number(form.expectedDyPct.replace(",", "."))
          : null,
        owned: form.owned,
        notes: form.notes.trim(),
      };

      const res = await fetch("/api/portfolio", {
        method: form.id ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        const saved = (await res.json()) as TargetPortfolioAsset;
        setAssets((prev) =>
          form.id
            ? prev.map((a) => (a.id === saved.id ? saved : a))
            : [...prev, saved]
        );
        setSelectedPortfolio(saved.portfolioName);
        setShowForm(false);
        void loadQuotesFor([saved]);
      }
    } finally {
      setSaving(false);
    }
  }

  async function toggleOwned(asset: TargetPortfolioAsset) {
    const nextOwned = !asset.owned;
    setAssets((prev) =>
      prev.map((a) => (a.id === asset.id ? { ...a, owned: nextOwned } : a))
    );
    await fetch("/api/portfolio", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: asset.id, owned: nextOwned }),
    });
  }

  async function handleDelete(asset: TargetPortfolioAsset) {
    setAssets((prev) => prev.filter((a) => a.id !== asset.id));
    await fetch(`/api/portfolio?id=${encodeURIComponent(asset.id)}`, {
      method: "DELETE",
    });
  }

  function handleExportJson() {
    const blob = new Blob([JSON.stringify(assets, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "toquio-carteira-alvo.json";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleImportJson(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || importing) return;
    setImporting(true);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      if (!Array.isArray(parsed)) return;
      const res = await fetch("/api/portfolio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed),
      });
      if (res.ok) {
        await loadPortfolio();
      }
    } finally {
      setImporting(false);
    }
  }

  const contributionSummaryPrompt = useMemo(() => {
    const topOpportunities = activeAssets
      .map((a) => {
        const q = quotes[a.ticker];
        const below = Boolean(a.ceilingPrice && q && q.price <= a.ceilingPrice);
        const alloc = totalWeight > 0 ? (contributionAmount * a.targetWeightPct) / totalWeight : 0;
        return { a, q, below, alloc };
      })
      .slice(0, 8)
      .map(
        ({ a, q, below, alloc }) =>
          `${a.ticker} (${a.pillar}, ${a.targetWeightPct}%, aporte ~${formatBRL(alloc)}${
            q ? `, cotação ${formatBRL(q.price)}` : ""
          }${below ? " · abaixo do teto" : ""})`
      )
      .join("; ");

    return `Tóquio, quero fazer um aporte de ${formatBRL(contributionAmount)} na minha Carteira Alvo "${selectedPortfolio}" (${activeAssets.length} ativos). Principais ativos: ${topOpportunities}. Considerando meu orçamento e o que já tenho em carteira (${activeAssets
      .filter((a) => a.owned)
      .map((a) => a.ticker)
      .join(", ") || "começando agora"}), por quais ativos faz mais sentido começar esse aporte hoje?`;
  }, [activeAssets, quotes, totalWeight, contributionAmount, selectedPortfolio]);

  return (
    <div className="space-y-5">
      {/* Header & Portfolio Switcher */}
      <div className="card-surface p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-teal-500/15 border border-teal-500/30 flex items-center justify-center text-teal-400">
              <Briefcase className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold">
                Minha Carteira Alvo (ARCA · Privada no Neon)
              </h2>
              <p className="text-[11px] text-[var(--muted)]">
                Cotações ao vivo da B3 & Global · Preço-teto automático · Adicione, edite ou remova quando quiser
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={importInputRef}
              type="file"
              accept="application/json,.json"
              onChange={(e) => void handleImportJson(e)}
              className="hidden"
            />
            <button
              onClick={() => importInputRef.current?.click()}
              disabled={importing}
              title="Importar ativos de um arquivo JSON"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/5 border border-[var(--border)] text-xs text-[var(--muted)] hover:text-cyan-400 transition cursor-pointer disabled:opacity-50"
            >
              <Upload className="w-3.5 h-3.5" />
              {importing ? "Importando..." : "Importar JSON"}
            </button>
            {assets.length > 0 && (
              <button
                onClick={handleExportJson}
                title="Exportar backup da Carteira Alvo em JSON"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/5 border border-[var(--border)] text-xs text-[var(--muted)] hover:text-teal-400 transition cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Backup
              </button>
            )}
            <button
              onClick={() => void loadQuotesFor(activeAssets)}
              disabled={quotesLoading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/5 border border-[var(--border)] text-xs text-[var(--muted)] hover:text-cyan-400 transition cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${quotesLoading ? "animate-spin text-cyan-400" : ""}`} />
              Atualizar cotações
            </button>
            <button
              onClick={openNewForm}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-[#0EA5E9] to-[#2DD4BF] text-slate-950 font-semibold text-xs hover:brightness-110 transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Novo Ativo
            </button>
          </div>
        </div>

        {/* Portfolio Selector Pills */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {portfolioNames.map((name) => {
              const active = selectedPortfolio === name;
              const count = assets.filter((a) => a.portfolioName === name).length;
              return (
                <button
                  key={name}
                  onClick={() => {
                    setSelectedPortfolio(name);
                    setSelectedPillar("Todos");
                  }}
                  className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                    active
                      ? "bg-cyan-500/15 border-cyan-500/40 text-cyan-400"
                      : "bg-[var(--bg)] border-[var(--border)] text-[var(--muted)] hover:text-[var(--text)]"
                  }`}
                >
                  <span>Carteira {name}</span>
                  <span className="text-[10px] opacity-75 tabular-nums">({count})</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-3 text-xs">
            <span className="text-[var(--muted)]">
              Soma dos pesos:{" "}
              <strong
                className={`tabular-nums ${
                  Math.abs(totalWeight - 100) < 0.5 ? "text-teal-400" : "text-amber-400"
                }`}
              >
                {totalWeight.toFixed(1)}%
              </strong>
            </span>
            {belowCeilingCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-teal-500/15 text-teal-400 text-[11px] font-semibold">
                {belowCeilingCount} abaixo do teto
              </span>
            )}
          </div>
        </div>

        {/* 4 ARCA Pillar Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {PILLARS.map((pillar) => {
            const info = pillarTotals[pillar];
            const active = selectedPillar === pillar;
            return (
              <button
                key={pillar}
                onClick={() => setSelectedPillar(active ? "Todos" : pillar)}
                className={`text-left p-3.5 rounded-2xl border transition cursor-pointer ${
                  active
                    ? "bg-cyan-500/10 border-cyan-500/40"
                    : "bg-[var(--bg)] border-[var(--border)] hover:border-cyan-500/30"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-[10px] font-semibold px-2 py-0.5 rounded-md border ${PILLAR_COLORS[pillar]}`}
                  >
                    {pillar}
                  </span>
                  <span className="text-[11px] text-[var(--muted)] tabular-nums">
                    {info.count} ativo(s)
                  </span>
                </div>
                <p className="text-lg font-bold tabular-nums mt-2">
                  {info.weight.toFixed(1)}%
                </p>
                <p className="text-[11px] text-[var(--muted)] tabular-nums">
                  Aporte:{" "}
                  {formatBRL(
                    totalWeight > 0 ? (contributionAmount * info.weight) / totalWeight : 0
                  )}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Add / Edit Asset Form */}
      {showForm && (
        <form
          onSubmit={handleSubmitForm}
          className="card-surface p-4 sm:p-5 border-cyan-500/40 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-cyan-400">
              {form.id ? `Editar ${form.ticker}` : "Adicionar Ativo à Carteira Alvo"}
            </h3>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="p-1 text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-[var(--muted)]">Carteira</span>
              <input
                type="text"
                value={form.portfolioName}
                onChange={(e) => setForm({ ...form, portfolioName: e.target.value })}
                placeholder="Ex.: Enxuta, Renda, Valorização"
                required
                className="w-full px-3 py-2 rounded-xl bg-[var(--bg)] border border-[var(--border)]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[var(--muted)]">Pilar ARCA</span>
              <select
                value={form.pillar}
                onChange={(e) =>
                  setForm({ ...form, pillar: e.target.value as PortfolioPillar })
                }
                className="w-full px-3 py-2 rounded-xl bg-[var(--bg)] border border-[var(--border)]"
              >
                {PILLARS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[var(--muted)]">Código / Ticker</span>
              <input
                type="text"
                value={form.ticker}
                onChange={(e) => setForm({ ...form, ticker: e.target.value })}
                placeholder="Ex.: KEPL3, CPTS11, WRLD11"
                required
                className="w-full px-3 py-2 rounded-xl bg-[var(--bg)] border border-[var(--border)] uppercase"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[var(--muted)]">Nome do Ativo</span>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Ex.: Kepler Weber"
                required
                className="w-full px-3 py-2 rounded-xl bg-[var(--bg)] border border-[var(--border)]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[var(--muted)]">Peso Alvo (%)</span>
              <input
                type="number"
                step="0.25"
                min="0"
                max="100"
                value={form.targetWeightPct}
                onChange={(e) => setForm({ ...form, targetWeightPct: e.target.value })}
                required
                className="w-full px-3 py-2 rounded-xl bg-[var(--bg)] border border-[var(--border)] tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[var(--muted)]">Preço Máximo (R$, opcional)</span>
              <input
                type="number"
                step="0.01"
                min="0"
                value={form.ceilingPrice}
                onChange={(e) => setForm({ ...form, ceilingPrice: e.target.value })}
                placeholder="Ex.: 9.55"
                className="w-full px-3 py-2 rounded-xl bg-[var(--bg)] border border-[var(--border)] tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[var(--muted)]">Referência / Taxa (opcional)</span>
              <input
                type="text"
                value={form.referenceNote}
                onChange={(e) => setForm({ ...form, referenceNote: e.target.value })}
                placeholder="Ex.: P/VP até 1,05 ou IPCA + 6,5%"
                className="w-full px-3 py-2 rounded-xl bg-[var(--bg)] border border-[var(--border)]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[var(--muted)]">DY Estimado (%, opcional)</span>
              <input
                type="number"
                step="0.01"
                min="0"
                value={form.expectedDyPct}
                onChange={(e) => setForm({ ...form, expectedDyPct: e.target.value })}
                placeholder="Ex.: 9.30"
                className="w-full px-3 py-2 rounded-xl bg-[var(--bg)] border border-[var(--border)] tabular-nums"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={form.owned}
                onChange={(e) => setForm({ ...form, owned: e.target.checked })}
                className="accent-teal-400 cursor-pointer"
              />
              <span>Já possuo este ativo em carteira</span>
            </label>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="px-4 py-2 rounded-xl bg-white/5 border border-[var(--border)] text-xs cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-400 text-slate-950 font-semibold text-xs hover:brightness-110 disabled:opacity-50 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                {saving ? "Salvando..." : form.id ? "Salvar Alterações" : "Adicionar Ativo"}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Aporte Inteligente Bar */}
      <div className="card-surface p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-cyan-400">
            <Wallet className="w-4 h-4" />
            <span>Simular Aporte de Hoje:</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-[var(--muted)]">R$</span>
            <input
              type="number"
              min={50}
              step={50}
              value={contributionAmount}
              onChange={(e) =>
                setContributionAmount(Math.max(0, Number(e.target.value || 0)))
              }
              className="w-28 px-3 py-1.5 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-sm font-bold tabular-nums focus:outline-none focus:border-cyan-400"
            />
          </div>
          <label className="inline-flex items-center gap-1.5 text-xs text-[var(--muted)] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={onlyBelowCeiling}
              onChange={(e) => setOnlyBelowCeiling(e.target.checked)}
              className="accent-teal-400 cursor-pointer"
            />
            Só abaixo do preço-teto
          </label>
        </div>

        <button
          onClick={() => onAskToquio(contributionSummaryPrompt)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/5 border border-[var(--border)] hover:border-cyan-500/40 hover:text-cyan-400 text-xs font-semibold transition cursor-pointer"
        >
          <MessageSquareText className="w-3.5 h-3.5" />
          Discutir aporte no Chat com a Tóquio
        </button>
      </div>

      {/* Assets List */}
      <div className="card-surface overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-xs text-[var(--muted)]">
            Carregando sua Carteira Alvo...
          </div>
        ) : filteredAssets.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <p className="text-sm font-medium">Nenhum ativo encontrado neste filtro.</p>
            <p className="text-xs text-[var(--muted)]">
              Limpe os filtros ou clique em <strong>Novo Ativo</strong> para adicionar.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[var(--border)]">
            {filteredAssets.map((asset) => {
              const q = quotes[asset.ticker];
              const suggestedAlloc =
                totalWeight > 0
                  ? (contributionAmount * asset.targetWeightPct) / totalWeight
                  : 0;

              let statusBadge: React.ReactNode = null;
              if (asset.referenceNote.toLowerCase().includes("revis")) {
                statusBadge = (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-400 font-semibold">
                    Em revisão
                  </span>
                );
              } else if (asset.ceilingPrice && q) {
                const marginPct = ((asset.ceilingPrice - q.price) / asset.ceilingPrice) * 100;
                const isBelow = q.price <= asset.ceilingPrice;
                statusBadge = isBelow ? (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-teal-500/15 text-teal-400 font-semibold tabular-nums">
                    Abaixo do teto ({marginPct >= 0 ? `-${marginPct.toFixed(1)}%` : ""})
                  </span>
                ) : (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-400 font-semibold tabular-nums">
                    Acima (+{Math.abs(marginPct).toFixed(1)}%)
                  </span>
                );
              } else if (asset.referenceNote) {
                statusBadge = (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/5 text-[var(--muted)]">
                    {asset.referenceNote}
                  </span>
                );
              }

              return (
                <div
                  key={asset.id}
                  className="px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-cyan-500/5 transition"
                >
                  {/* Left: Ticker, Name, Badges */}
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm">{asset.ticker}</span>
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-md border ${PILLAR_COLORS[asset.pillar]}`}
                      >
                        {asset.pillar}
                      </span>
                      <span className="text-xs font-semibold text-cyan-400 tabular-nums">
                        {asset.targetWeightPct.toFixed(2).replace(/\.00$/, "")}%
                      </span>
                      <button
                        onClick={() => void toggleOwned(asset)}
                        title="Marcar/desmarcar como ativo em carteira"
                        className={`inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full border transition cursor-pointer ${
                          asset.owned
                            ? "bg-teal-500/15 border-teal-500/40 text-teal-400 font-semibold"
                            : "bg-transparent border-[var(--border)] text-[var(--muted)] hover:border-teal-500/40"
                        }`}
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        {asset.owned ? "Em carteira" : "Marcar posse"}
                      </button>
                      {statusBadge}
                    </div>
                    <p className="text-xs text-[var(--muted)] truncate">
                      {asset.name}
                      {asset.expectedDyPct !== null && asset.expectedDyPct > 0
                        ? ` · DY est.: ${asset.expectedDyPct.toFixed(2)}%`
                        : ""}
                      {asset.ceilingPrice !== null
                        ? ` · Teto: ${formatBRL(asset.ceilingPrice)}`
                        : ""}
                    </p>
                  </div>

                  {/* Right: Live Quote + Suggested Contribution + Actions */}
                  <div className="flex flex-wrap sm:flex-nowrap items-center justify-between sm:justify-end gap-4 shrink-0">
                    <div className="text-left sm:text-right">
                      <p className="text-sm font-bold tabular-nums whitespace-nowrap">
                        {q
                          ? q.currency === "USD"
                            ? `US$ ${q.price.toFixed(2)}`
                            : formatBRL(q.price)
                          : asset.ceilingPrice
                            ? "—"
                            : "Renda Fixa"}
                      </p>
                      {q?.changePct !== null && q?.changePct !== undefined ? (
                        <span
                          className={`inline-flex items-center gap-0.5 text-[11px] font-semibold tabular-nums ${
                            q.changePct >= 0 ? "text-teal-400" : "text-rose-400"
                          }`}
                        >
                          {q.changePct >= 0 ? (
                            <ArrowUpRight className="w-3 h-3" />
                          ) : (
                            <ArrowDownRight className="w-3 h-3" />
                          )}
                          {q.changePct >= 0 ? "+" : ""}
                          {q.changePct.toFixed(2)}%
                        </span>
                      ) : (
                        <span className="text-[11px] text-[var(--muted)] tabular-nums">
                          Aporte: {formatBRL(suggestedAlloc)}
                        </span>
                      )}
                    </div>

                    {q && (
                      <div className="hidden md:block text-right">
                        <p className="text-[10px] text-[var(--muted)]">Aporte sugerido</p>
                        <p className="text-xs font-semibold text-cyan-400 tabular-nums whitespace-nowrap">
                          {formatBRL(suggestedAlloc)}
                        </p>
                      </div>
                    )}

                    <div className="flex items-center gap-1">
                      {asset.tvSymbol && (
                        <button
                          onClick={() => onOpenChart(asset.tvSymbol, asset.ticker)}
                          title={`Ver gráfico de ${asset.ticker} no TradingView`}
                          className="p-2 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-[var(--muted)] hover:text-cyan-400 hover:border-cyan-500/40 transition cursor-pointer"
                        >
                          <LineChart className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        onClick={() => openEditForm(asset)}
                        title={`Editar ${asset.ticker}`}
                        className="p-2 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-[var(--muted)] hover:text-amber-400 hover:border-amber-500/40 transition cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => void handleDelete(asset)}
                        title={`Remover ${asset.ticker}`}
                        className="p-2 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-[var(--muted)] hover:text-rose-400 hover:border-rose-500/40 transition cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
