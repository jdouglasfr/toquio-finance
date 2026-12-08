"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Bell,
  CreditCard,
  Home,
  LogOut,
  MessageSquareText,
  Moon,
  PieChart as PieIcon,
  RefreshCw,
  Settings,
  Sun,
  Target,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { formatBRL } from "@/lib/format";
import type { FinancialSnapshot } from "@/lib/types";
import { ChatTab } from "./ChatTab";
import { DebtsTab } from "./DebtsTab";
import { ExpensesTab } from "./ExpensesTab";
import { GoalsTab } from "./GoalsTab";
import { InvestmentsTab } from "./InvestmentsTab";
import { MarketTab } from "./MarketTab";
import { OverviewTab } from "./OverviewTab";
import { SettingsTab } from "./SettingsTab";

type TabId =
  | "overview"
  | "chat"
  | "expenses"
  | "investments"
  | "market"
  | "debts"
  | "goals"
  | "settings";

const NAV_ITEMS: Array<{
  id: TabId;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "overview", label: "Visão Geral", shortLabel: "Visão", icon: Home },
  { id: "chat", label: "Chat Tóquio", shortLabel: "Chat", icon: MessageSquareText },
  { id: "expenses", label: "Gastos", shortLabel: "Gastos", icon: Wallet },
  { id: "investments", label: "Investimentos", shortLabel: "Invest.", icon: PieIcon },
  { id: "market", label: "Mercado", shortLabel: "Mercado", icon: TrendingUp },
  { id: "debts", label: "Fixos & Dívidas", shortLabel: "Fixos", icon: CreditCard },
  { id: "goals", label: "Metas & Cofrinhos", shortLabel: "Metas", icon: Target },
];

export function ToquioApp({ onLogout }: { onLogout: () => void }) {
  const [activeTab, setActiveTab] = useState<TabId>("overview");
  const [snapshot, setSnapshot] = useState<FinancialSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [lightMode, setLightMode] = useState(false);
  const [showAlerts, setShowAlerts] = useState(false);
  const [pendingChatPrompt, setPendingChatPrompt] = useState<string | null>(null);
  const [marketInitialSubTab, setMarketInitialSubTab] = useState<"overview" | "portfolio">("overview");
  const alertsContainerRef = useRef<HTMLDivElement>(null);

  const openTargetPortfolio = useCallback(() => {
    setMarketInitialSubTab("portfolio");
    setShowAlerts(false);
    setActiveTab("market");
    window.scrollTo({ top: 0, behavior: "instant" });
  }, []);

  const handleAskToquio = useCallback((prompt: string) => {
    setPendingChatPrompt(prompt);
    setShowAlerts(false);
    setActiveTab("chat");
    window.scrollTo({ top: 0, behavior: "instant" });
  }, []);

  const clearPendingPrompt = useCallback(() => {
    setPendingChatPrompt(null);
  }, []);

  const loadSnapshot = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setLoadError(null);
    try {
      let res = await fetch("/api/overview", { cache: "no-store" });
      if (res.status >= 500) {
        // One silent retry to absorb serverless / Neon Postgres cold-start
        await new Promise((r) => setTimeout(r, 1200));
        res = await fetch("/api/overview", { cache: "no-store" });
      }
      if (res.status === 401) {
        onLogout();
        return;
      }
      if (res.ok) {
        setSnapshot((await res.json()) as FinancialSnapshot);
      } else {
        setLoadError("Não foi possível carregar seus dados agora. Tente atualizar.");
      }
    } catch {
      setLoadError("Sem conexão com o servidor. Tente novamente.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [onLogout]);

  useEffect(() => {
    void loadSnapshot(false);
  }, [loadSnapshot]);

  useEffect(() => {
    if (!showAlerts) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setShowAlerts(false);
    }
    function onPointerDown(e: MouseEvent) {
      if (
        alertsContainerRef.current &&
        !alertsContainerRef.current.contains(e.target as Node)
      ) {
        setShowAlerts(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onPointerDown);
    };
  }, [showAlerts]);

  function selectTab(tab: TabId) {
    setShowAlerts(false);
    if (tab === "market") setMarketInitialSubTab("overview");
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function toggleTheme() {
    const next = !lightMode;
    setLightMode(next);
    document.documentElement.classList.toggle("light", next);
  }

  async function handleLogout() {
    await fetch("/api/auth", { method: "DELETE" });
    onLogout();
  }

  const currentTitle =
    NAV_ITEMS.find((n) => n.id === activeTab)?.label ||
    (activeTab === "settings" ? "Configurações" : "Tóquio");

  return (
    <div className="min-h-screen flex bg-[var(--bg)] text-[var(--text)] pb-16 md:pb-0">
      {/* Desktop Narrow Icon Sidebar (faithful to reference image) */}
      <aside className="hidden md:flex flex-col items-center justify-between w-[72px] shrink-0 py-4 bg-[var(--surface)] border-r border-[var(--border)] sticky top-0 h-screen">
        <div className="flex flex-col items-center gap-5">
          <button
            onClick={() => setActiveTab("overview")}
            title="Tóquio — Agente Financeira IA"
            className="w-11 h-11 rounded-full p-[2px] bg-gradient-to-tr from-[#0EA5E9] to-[#2DD4BF] shadow-md shadow-cyan-500/20 cursor-pointer"
          >
            <img
              src="/avatar-toquio.jpg"
              alt="Tóquio"
              className="w-full h-full rounded-full object-cover"
            />
          </button>

          <nav className="flex flex-col items-center gap-2">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => selectTab(item.id)}
                  title={item.label}
                  className={`w-11 h-11 rounded-xl flex items-center justify-center transition cursor-pointer ${
                    active
                      ? "bg-cyan-500/15 text-cyan-400 border border-cyan-500/30"
                      : "text-[var(--muted)] hover:text-[var(--text)] hover:bg-white/5"
                  }`}
                >
                  <Icon className="w-5 h-5" />
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex flex-col items-center gap-2">
          <button
            onClick={() => setActiveTab("settings")}
            title="Configurações"
            className={`w-11 h-11 rounded-xl flex items-center justify-center transition cursor-pointer ${
              activeTab === "settings"
                ? "bg-cyan-500/15 text-cyan-400 border border-cyan-500/30"
                : "text-[var(--muted)] hover:text-[var(--text)] hover:bg-white/5"
            }`}
          >
            <Settings className="w-5 h-5" />
          </button>
          <button
            onClick={handleLogout}
            title="Sair"
            className="w-11 h-11 rounded-xl flex items-center justify-center text-[var(--muted)] hover:text-rose-400 hover:bg-rose-500/10 transition cursor-pointer"
          >
            <LogOut className="w-5 h-5" />
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Minimalist Header */}
        <header className="h-16 px-4 sm:px-6 border-b border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur sticky top-0 z-50 [transform:translateZ(0)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/avatar-toquio.jpg"
              alt="Tóquio"
              className="md:hidden w-8 h-8 rounded-full object-cover border border-cyan-400/60 shrink-0"
            />
            <h1 className="text-base sm:text-lg font-bold truncate">{currentTitle}</h1>
            {snapshot && (
              <span
                className={`hidden sm:inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-0.5 rounded-full border ${
                  snapshot.mode === "live"
                    ? "bg-teal-500/10 border-teal-500/30 text-teal-400"
                    : "bg-cyan-500/10 border-cyan-500/30 text-cyan-400"
                }`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-current" />
                {snapshot.mode === "live" ? "Meu Pluggy · Conectado" : "Modo Demo"}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 relative">
            <button
              onClick={() => void loadSnapshot(true)}
              title="Atualizar dados"
              className="p-2 rounded-xl text-[var(--muted)] hover:text-cyan-400 hover:bg-white/5 transition cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin text-cyan-400" : ""}`} />
            </button>

            <div ref={alertsContainerRef} className="relative">
              <button
                onClick={() => setShowAlerts((v) => !v)}
                title="Próximos vencimentos"
                className="p-2 rounded-xl text-[var(--muted)] hover:text-cyan-400 hover:bg-white/5 transition relative cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {snapshot && (snapshot.upcomingBills?.length || 0) > 0 && (
                  <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-amber-400" />
                )}
              </button>

              {showAlerts && (
                <div className="absolute right-0 top-12 w-72 card-surface p-4 shadow-2xl z-30 space-y-2">
                  <p className="text-xs font-semibold text-cyan-400">
                    Próximos Vencimentos (7 dias)
                  </p>
                  {snapshot && (snapshot.upcomingBills?.length || 0) > 0 ? (
                    <div className="space-y-2">
                      {snapshot.upcomingBills.map((b) => (
                        <div
                          key={`${b.kind}-${b.id}`}
                          className="p-2.5 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-xs flex items-center justify-between"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <p className="font-medium truncate">{b.name}</p>
                              <span className="text-[9px] px-1.5 py-0.5 rounded bg-cyan-500/10 text-cyan-400 shrink-0">
                                {b.kind === "fixed" ? "Fixo" : "Dívida"}
                              </span>
                            </div>
                            <p className="text-[11px] text-amber-400">
                              {b.daysUntilDue === 0
                                ? "Vence hoje!"
                                : `Em ${b.daysUntilDue} dia(s) (dia ${b.dueDay})`}
                            </p>
                          </div>
                          <span className="font-bold tabular-nums whitespace-nowrap shrink-0 ml-2">
                            {formatBRL(b.amount)}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-[var(--muted)]">
                      Nenhuma conta fixa ou parcela vencendo nos próximos 7 dias.
                    </p>
                  )}
                </div>
              )}
            </div>

            <button
              onClick={toggleTheme}
              title="Alternar tema"
              className="p-2 rounded-xl text-[var(--muted)] hover:text-cyan-400 hover:bg-white/5 transition cursor-pointer"
            >
              {lightMode ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>

            <button
              onClick={() => selectTab("settings")}
              title="Perfil e Configurações"
              className="w-8 h-8 rounded-full p-[1.5px] bg-gradient-to-tr from-[#0EA5E9] to-[#2DD4BF] cursor-pointer"
            >
              <img
                src="/avatar-toquio.jpg"
                alt="Tóquio"
                className="w-full h-full rounded-full object-cover"
              />
            </button>
          </div>
        </header>

        {/* Active View */}
        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-pulse">
              <div className="card-surface h-44" />
              <div className="card-surface h-44" />
              <div className="card-surface h-56 md:col-span-2" />
            </div>
          ) : !snapshot ? (
            <div className="card-surface p-8 text-center space-y-3">
              <p className="text-sm font-medium">{loadError || "Erro ao carregar dados."}</p>
              <button
                onClick={() => void loadSnapshot(false)}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#0EA5E9] to-[#06B6D4] text-slate-950 font-semibold text-xs cursor-pointer"
              >
                Tentar novamente
              </button>
            </div>
          ) : (
            <>
              {activeTab === "overview" && (
                <OverviewTab
                  snapshot={snapshot}
                  onNavigate={(tab) => selectTab(tab as TabId)}
                />
              )}
              {activeTab === "chat" && (
                <ChatTab
                  onDataMutated={() => loadSnapshot(true)}
                  initialPrompt={pendingChatPrompt}
                  onConsumeInitialPrompt={clearPendingPrompt}
                />
              )}
              {activeTab === "expenses" && (
                <ExpensesTab snapshot={snapshot} onRefresh={() => loadSnapshot(true)} />
              )}
              {activeTab === "investments" && (
                <InvestmentsTab
                  snapshot={snapshot}
                  onOpenTargetPortfolio={openTargetPortfolio}
                />
              )}
              {activeTab === "market" && (
                <MarketTab
                  snapshot={snapshot}
                  lightMode={lightMode}
                  initialSubTab={marketInitialSubTab}
                  onAskToquio={handleAskToquio}
                />
              )}
              {activeTab === "debts" && (
                <DebtsTab snapshot={snapshot} onRefresh={() => loadSnapshot(true)} />
              )}
              {activeTab === "goals" && (
                <GoalsTab snapshot={snapshot} onRefresh={() => loadSnapshot(true)} />
              )}
              {activeTab === "settings" && (
                <SettingsTab snapshot={snapshot} onRefresh={() => loadSnapshot(true)} />
              )}
            </>
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 h-16 bg-[var(--surface)]/95 backdrop-blur border-t border-[var(--border)] flex items-center justify-around px-1 z-30">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => selectTab(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 px-1 py-1 rounded-xl text-[9px] cursor-pointer ${
                active ? "text-cyan-400 font-semibold" : "text-[var(--muted)]"
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="truncate max-w-[52px]">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
