"use client";

import { useState } from "react";
import {
  Check,
  CheckCircle2,
  Database,
  Eye,
  EyeOff,
  Landmark,
  Lock,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
} from "lucide-react";
import { formatBRL } from "@/lib/format";
import type { FinancialSnapshot } from "@/lib/types";

interface SettingsTabProps {
  snapshot: FinancialSnapshot;
  onRefresh: () => Promise<void>;
}

export function SettingsTab({ snapshot, onRefresh }: SettingsTabProps) {
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [savingAliasId, setSavingAliasId] = useState<string | null>(null);
  const [savedAliasId, setSavedAliasId] = useState<string | null>(null);
  const [aliasDrafts, setAliasDrafts] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    for (const acc of snapshot.allAccounts || snapshot.accounts) {
      initial[acc.id] = acc.customName || "";
    }
    return initial;
  });

  const [budgetInput, setBudgetInput] = useState<string>(
    snapshot.monthlyBudget ? String(snapshot.monthlyBudget) : ""
  );
  const [savingBudget, setSavingBudget] = useState(false);
  const [budgetSaved, setBudgetSaved] = useState(false);

  async function toggleAccount(accountId: string, currentlyHidden: boolean) {
    setTogglingId(accountId);
    try {
      const res = await fetch("/api/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accountId, hidden: !currentlyHidden }),
      });
      if (res.ok) {
        await onRefresh();
      }
    } finally {
      setTogglingId(null);
    }
  }

  async function saveAlias(accountId: string) {
    setSavingAliasId(accountId);
    setSavedAliasId(null);
    try {
      const res = await fetch("/api/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accountId, alias: aliasDrafts[accountId] || "" }),
      });
      if (res.ok) {
        setSavedAliasId(accountId);
        await onRefresh();
        setTimeout(() => setSavedAliasId((curr) => (curr === accountId ? null : curr)), 2000);
      }
    } finally {
      setSavingAliasId(null);
    }
  }

  async function handleSaveBudget(e: React.FormEvent) {
    e.preventDefault();
    setSavingBudget(true);
    setBudgetSaved(false);
    try {
      const parsed = budgetInput.trim()
        ? Number(budgetInput.replace(",", "."))
        : null;
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ monthlyBudget: parsed }),
      });
      if (res.ok) {
        setBudgetSaved(true);
        await onRefresh();
        setTimeout(() => setBudgetSaved(false), 2500);
      }
    } finally {
      setSavingBudget(false);
    }
  }

  return (
    <div className="space-y-4 max-w-5xl">
      <div>
        <h2 className="text-lg font-semibold">Configurações & Conexões</h2>
        <p className="text-xs text-[var(--muted)]">
          Personalize seu orçamento mensal, renomeie contas iguais (ex.: sua conta vs. conta da Alicia) e gerencie o Open Finance.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="card-surface p-5 space-y-2">
          <div className="flex items-center gap-2 text-cyan-400 text-xs font-semibold">
            <ShieldCheck className="w-4 h-4" />
            Conexão Open Finance (Meu Pluggy)
          </div>
          <p className="text-sm font-bold">
            {snapshot.mode === "live" ? "Conectado ao Vivo" : "Modo Demonstração"}
          </p>
          <p className="text-xs text-[var(--muted)]">
            Instituições ativas: {snapshot.connectedInstitutions.join(", ") || "Nenhuma"}
          </p>
        </div>

        <div className="card-surface p-5 space-y-2">
          <div className="flex items-center gap-2 text-teal-400 text-xs font-semibold">
            <Database className="w-4 h-4" />
            Banco de Dados (Dívidas & Metas)
          </div>
          <p className="text-sm font-bold">
            {snapshot.persistenceMode === "postgres"
              ? "Postgres na Nuvem (Neon)"
              : snapshot.persistenceMode === "local"
                ? "Armazenamento Local"
                : "Memória Temporária"}
          </p>
          <p className="text-xs text-[var(--muted)]">
            {snapshot.persistenceMode === "postgres"
              ? "Sincronizado automaticamente entre computador e celular."
              : "Conecte um banco Postgres na Vercel para sincronizar entre dispositivos."}
          </p>
        </div>
      </div>

      {/* Orçamento Mensal Alvo */}
      <form onSubmit={handleSaveBudget} className="card-surface p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-teal-400">
            <SlidersHorizontal className="w-4 h-4" />
            Orçamento Mensal Alvo
          </div>
          {snapshot.monthlyBudget && (
            <span className="text-xs font-semibold tabular-nums text-cyan-400">
              Atual: {formatBRL(snapshot.monthlyBudget)}/mês
            </span>
          )}
        </div>
        <p className="text-xs text-[var(--muted)]">
          Define a base usada no anel de <strong>Uso do Orçamento</strong> da Visão Geral (em vez de depender apenas das receitas detectadas pelo banco).
        </p>
        <div className="flex flex-wrap items-end gap-2.5">
          <label className="flex-1 min-w-[180px] space-y-1 text-xs">
            <span className="text-[var(--muted)] font-medium">Limite / Renda Mensal (R$)</span>
            <input
              type="number"
              step="0.01"
              min="0"
              placeholder="Ex.: 4000"
              value={budgetInput}
              onChange={(e) => setBudgetInput(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-xs"
            />
          </label>
          <button
            type="submit"
            disabled={savingBudget}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#2DD4BF] to-[#0EA5E9] text-slate-950 font-semibold text-xs hover:brightness-110 transition cursor-pointer disabled:opacity-60 flex items-center gap-1.5"
          >
            {budgetSaved ? (
              <>
                <Check className="w-3.5 h-3.5" />
                Salvo!
              </>
            ) : savingBudget ? (
              "Salvando..."
            ) : (
              "Salvar Orçamento"
            )}
          </button>
        </div>
      </form>

      {/* Contas Sincronizadas — Apelido + Número final + Ocultar */}
      <div className="card-surface p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-cyan-400">
            <Landmark className="w-4 h-4" />
            Contas & Cartões Sincronizados
          </div>
          <span className="text-[11px] text-[var(--muted)]">
            Dê apelidos (ex.: Rico — Jorge / Rico — Alicia) ou oculte contas canceladas
          </span>
        </div>

        <div className="divide-y divide-[var(--border)]">
          {(snapshot.allAccounts || snapshot.accounts).map((acc) => {
            const isCredit = acc.type.toUpperCase() === "CREDIT";
            const isHidden = Boolean(acc.hidden);
            const subtypeLabel =
              acc.subtype === "CHECKING_ACCOUNT"
                ? "Conta Corrente"
                : acc.subtype === "SAVINGS_ACCOUNT"
                  ? "Poupança"
                  : acc.subtype === "CREDIT_CARD"
                    ? "Cartão de Crédito"
                    : isCredit
                      ? "Cartão de Crédito"
                      : "Conta Bancária";
            const shortId = acc.id.slice(-4).toUpperCase();
            return (
              <div
                key={acc.id}
                className={`py-3 space-y-2.5 text-xs ${isHidden ? "opacity-60" : ""}`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold truncate">{acc.name}</p>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-cyan-500/10 text-cyan-400 shrink-0">
                        {subtypeLabel}
                      </span>
                      {acc.accountNumber && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg)] border border-[var(--border)] text-[var(--muted)] font-mono shrink-0">
                          {acc.accountNumber} · #{shortId}
                        </span>
                      )}
                      {isHidden && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-500/20 text-slate-400 shrink-0">
                          Oculta
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[var(--muted)] mt-0.5">
                      {acc.institutionName}
                      {acc.originalName && acc.originalName !== acc.name
                        ? ` (${acc.originalName})`
                        : ""}{" "}
                      · Saldo reportado: {isCredit ? "-" : ""}
                      {formatBRL(Math.abs(acc.balance))}
                    </p>
                  </div>

                  <button
                    onClick={() => void toggleAccount(acc.id, isHidden)}
                    disabled={togglingId === acc.id}
                    className={`px-3 py-1.5 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition shrink-0 cursor-pointer disabled:opacity-50 ${
                      isHidden
                        ? "bg-teal-500/15 border-teal-500/30 text-teal-400 hover:bg-teal-500/25"
                        : "bg-[var(--bg)] border-[var(--border)] text-[var(--muted)] hover:text-rose-400 hover:border-rose-500/30"
                    }`}
                  >
                    {isHidden ? (
                      <>
                        <Eye className="w-3.5 h-3.5" />
                        Mostrar
                      </>
                    ) : (
                      <>
                        <EyeOff className="w-3.5 h-3.5" />
                        Ocultar
                      </>
                    )}
                  </button>
                </div>

                {!isHidden && (
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      aria-label={`Apelido para ${acc.name}`}
                      placeholder="Apelido personalizado (ex.: Rico — Jorge ou Rico — Alicia)"
                      value={aliasDrafts[acc.id] ?? ""}
                      onChange={(e) =>
                        setAliasDrafts((prev) => ({ ...prev, [acc.id]: e.target.value }))
                      }
                      className="flex-1 px-3 py-1.5 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => void saveAlias(acc.id)}
                      disabled={savingAliasId === acc.id}
                      className="px-3 py-1.5 rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-400 hover:bg-cyan-500/25 text-xs font-medium transition cursor-pointer disabled:opacity-50 flex items-center gap-1"
                    >
                      {savedAliasId === acc.id ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          Salvo
                        </>
                      ) : savingAliasId === acc.id ? (
                        "..."
                      ) : (
                        "Salvar nome"
                      )}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {snapshot.syncWarnings.length > 0 && (
        <div className="card-surface p-4 border-amber-500/30 text-xs text-amber-300 space-y-1">
          <p className="font-semibold">Avisos de sincronização:</p>
          {snapshot.syncWarnings.map((w, i) => (
            <p key={i}>• {w}</p>
          ))}
        </div>
      )}

      <div className="card-surface p-5 space-y-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-cyan-400">
          <Lock className="w-4 h-4" />
          Segurança & Privacidade
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          {[
            "Credenciais trancadas apenas no servidor (nunca no navegador)",
            "Sessão privada protegida por cookie criptografado HttpOnly",
            "Modo somente consulta bancária (PIX e transferências bloqueados)",
            "Cálculos financeiros executados de forma determinística no back-end",
          ].map((item) => (
            <div
              key={item}
              className="flex items-start gap-2 p-2.5 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-[var(--muted)]"
            >
              <CheckCircle2 className="w-4 h-4 text-teal-400 shrink-0 mt-0.5" />
              <span>{item}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="card-surface p-5 flex items-start gap-3">
        <Smartphone className="w-5 h-5 text-teal-400 shrink-0 mt-0.5" />
        <div className="text-xs space-y-1">
          <p className="font-semibold text-[var(--text)]">Instalar a Tóquio no Celular (PWA)</p>
          <p className="text-[var(--muted)]">
            Abra este endereço no Chrome (Android) ou Safari (iPhone) e toque em{" "}
            <strong>Adicionar à tela inicial / Instalar aplicativo</strong>. A Tóquio abre em tela cheia com o ícone oficial dela.
          </p>
        </div>
      </div>
    </div>
  );
}
