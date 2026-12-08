"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  CheckCircle2,
  ImagePlus,
  Loader2,
  Mic,
  Send,
  Square,
  X,
} from "lucide-react";
import {
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatBRL, formatDateBR, formatPercent } from "@/lib/format";
import type { ChatMessage, ChatWidget, ReceiptExtraction } from "@/lib/types";

interface ChatTabProps {
  onDataMutated: () => Promise<void>;
  initialPrompt?: string | null;
  onConsumeInitialPrompt?: () => void;
}

const PIE_COLORS = ["#2DD4BF", "#0EA5E9", "#6366F1", "#22D3EE", "#10B981", "#F59E0B"];

const TOOLTIP_STYLE = {
  backgroundColor: "#0F172A",
  border: "1px solid #1E293B",
  borderRadius: "12px",
  color: "#F9FAFB",
  fontSize: "12px",
};

const SUGGESTIONS = [
  "Qual meu saldo disponível?",
  "Quais foram meus últimos gastos?",
  "Resumo dos meus investimentos",
  "Quanto sobra se eu pagar a fatura do cartão?",
  "Analise meus gastos invisíveis e assinaturas",
  "Algum banco está com instabilidade?",
];

function renderInlineFormatting(text: string) {
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g);
  return tokens.map((token, i) => {
    if (token.startsWith("**") && token.endsWith("**")) {
      return (
        <strong key={i} className="font-semibold">
          {token.slice(2, -2)}
        </strong>
      );
    }
    if (token.startsWith("`") && token.endsWith("`")) {
      return (
        <code
          key={i}
          className="px-1.5 py-0.5 rounded bg-[var(--bg)] border border-[var(--border)] text-xs font-mono text-cyan-400"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    if (token.startsWith("*") && token.endsWith("*") && token.length > 2) {
      return (
        <em key={i} className="italic opacity-90">
          {token.slice(1, -1)}
        </em>
      );
    }
    return <span key={i}>{token}</span>;
  });
}

function renderFormattedText(text: string) {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  return (
    <div className="space-y-1.5">
      {lines.map((rawLine, idx) => {
        const trimmed = rawLine.trim();
        if (!trimmed) {
          return <div key={idx} className="h-1" />;
        }
        // Horizontal rules (---, ***, ___)
        if (/^([-*_])\1{2,}$/.test(trimmed)) {
          return <hr key={idx} className="border-[var(--border)] my-2" />;
        }
        // Markdown headings (#, ##, ###, ####) -> clean styled headings without '#'
        const headingMatch = trimmed.match(/^#{1,6}\s+(.+)$/);
        if (headingMatch) {
          const level = trimmed.indexOf(" ");
          return (
            <p
              key={idx}
              className={`font-bold ${
                level <= 2
                  ? "text-sm sm:text-[15px] text-cyan-400 pt-1.5"
                  : "text-sm text-[var(--text)] pt-1"
              }`}
            >
              {renderInlineFormatting(headingMatch[1])}
            </p>
          );
        }
        // Unordered list items (- , * , • )
        const bulletMatch = trimmed.match(/^[-*•]\s+(.+)$/);
        if (bulletMatch) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="text-cyan-400 mt-0.5 shrink-0">•</span>
              <p className="flex-1">{renderInlineFormatting(bulletMatch[1])}</p>
            </div>
          );
        }
        // Ordered list items (1. , 2. )
        const numMatch = trimmed.match(/^(\d+\.)\s+(.+)$/);
        if (numMatch) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="text-cyan-400 font-semibold tabular-nums shrink-0">
                {numMatch[1]}
              </span>
              <p className="flex-1">{renderInlineFormatting(numMatch[2])}</p>
            </div>
          );
        }
        return <p key={idx}>{renderInlineFormatting(rawLine)}</p>;
      })}
    </div>
  );
}

function SpendingCard({
  widget,
}: {
  widget: Extract<ChatWidget, { type: "spending_breakdown" }>;
}) {
  const [expanded, setExpanded] = useState(false);
  const visible = expanded ? widget.transactions : widget.transactions.slice(0, 12);

  return (
    <div className="card-surface p-4 mt-3 space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold text-cyan-400">
          Gastos por categoria {widget.filterLabel ? `(${widget.filterLabel})` : "(30 dias)"}
        </p>
        <p className="text-sm font-bold tabular-nums">{formatBRL(widget.totalSpent)}</p>
      </div>

      {widget.byCategory.length > 0 && (
        <div style={{ height: Math.max(150, widget.byCategory.slice(0, 6).length * 32) }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={widget.byCategory.slice(0, 6)}
              layout="vertical"
              margin={{ left: 4, right: 12, top: 4, bottom: 4 }}
            >
              <XAxis type="number" hide />
              <YAxis
                type="category"
                dataKey="category"
                stroke="#94A3B8"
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
              <Bar dataKey="total" fill="#0EA5E9" radius={[0, 6, 6, 0]} barSize={16} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      <div className="divide-y divide-[var(--border)] text-xs">
        {visible.length === 0 ? (
          <p className="py-3 text-[var(--muted)]">
            Nenhum gasto registrado neste período.
          </p>
        ) : (
          visible.map((tx) => (
            <div key={tx.id} className="py-2 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-medium truncate">{tx.description}</p>
                <p className="text-[11px] text-[var(--muted)]">
                  {formatDateBR(tx.date)} · {tx.category}
                </p>
              </div>
              <span className="font-semibold tabular-nums text-rose-400 shrink-0">
                -{formatBRL(Math.abs(tx.amount))}
              </span>
            </div>
          ))
        )}
      </div>

      {widget.transactions.length > 12 && (
        <div className="pt-2 border-t border-[var(--border)] flex items-center justify-between text-xs">
          <span className="text-[var(--muted)]">
            Mostrando {visible.length} de {widget.transactions.length} lançamentos
          </span>
          <button
            onClick={() => setExpanded((e) => !e)}
            className="text-cyan-400 hover:text-cyan-300 font-medium cursor-pointer"
          >
            {expanded ? "Mostrar menos" : "Ver todos"}
          </button>
        </div>
      )}
    </div>
  );
}

function ReceiptConfirmCard({
  extraction,
  onSaved,
}: {
  extraction: ReceiptExtraction;
  onSaved: () => Promise<void>;
}) {
  const [savedLabel, setSavedLabel] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function saveAsExpense() {
    setBusy(true);
    try {
      const res = await fetch("/api/manual-transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          description: extraction.description,
          amount: extraction.amount,
          type: "DEBIT",
          category: extraction.category,
          date: extraction.date,
        }),
      });
      if (res.ok) {
        setSavedLabel("Salvo nos seus Gastos!");
        await onSaved();
      }
    } finally {
      setBusy(false);
    }
  }

  async function saveAsDebt() {
    setBusy(true);
    try {
      const day = Number((extraction.date || "").split("-")[2]) || 10;
      const res = await fetch("/api/debts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: extraction.description,
          creditor: extraction.category,
          category: "Outro",
          monthlyInstallment: extraction.amount,
          paidInstallments: 0,
          totalInstallments: 1,
          totalAmount: extraction.amount,
          remainingAmount: extraction.amount,
          dueDay: day,
        }),
      });
      if (res.ok) {
        setSavedLabel("Salvo no Painel de Dívidas!");
        await onSaved();
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card-surface p-4 mt-3 border-teal-500/30 space-y-3">
      <div className="flex items-center justify-between text-xs">
        <span className="font-semibold text-teal-400">Comprovante / Boleto Lido</span>
        <span className="font-bold text-sm tabular-nums">{formatBRL(extraction.amount)}</span>
      </div>
      <div className="text-xs text-[var(--muted)] space-y-0.5">
        <p>
          <strong className="text-[var(--text)]">{extraction.description}</strong>
        </p>
        <p>
          Categoria: {extraction.category} · Data: {formatDateBR(extraction.date)}
        </p>
      </div>
      {savedLabel ? (
        <div className="flex items-center gap-1.5 text-xs font-medium text-teal-400">
          <CheckCircle2 className="w-4 h-4" />
          {savedLabel}
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button
            onClick={saveAsExpense}
            disabled={busy}
            className="px-3 py-1.5 rounded-xl bg-cyan-500 text-slate-950 font-semibold text-xs hover:brightness-110 cursor-pointer disabled:opacity-60"
          >
            Salvar como Gasto
          </button>
          <button
            onClick={saveAsDebt}
            disabled={busy}
            className="px-3 py-1.5 rounded-xl bg-teal-500/15 border border-teal-500/30 text-teal-400 font-medium text-xs hover:bg-teal-500/25 cursor-pointer disabled:opacity-60"
          >
            Salvar em Dívidas
          </button>
        </div>
      )}
    </div>
  );
}

export function ChatTab({
  onDataMutated,
  initialPrompt,
  onConsumeInitialPrompt,
}: ChatTabProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (initialPrompt) {
      setInput(initialPrompt);
      onConsumeInitialPrompt?.();
    }
  }, [initialPrompt, onConsumeInitialPrompt]);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imagePayload, setImagePayload] = useState<{ base64: string; mime: string } | null>(null);
  const [recording, setRecording] = useState(false);
  const [showScrollBtn, setShowScrollBtn] = useState(false);

  const listRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [messages, loading]);

  function handleScroll() {
    const el = listRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowScrollBtn(distanceFromBottom > 180);
  }

  function handlePickImage(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      alert("Escolha uma imagem de até 5MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      const [meta, base64] = dataUrl.split(",");
      const mime = meta.match(/data:(.*);base64/)?.[1] || file.type || "image/jpeg";
      setImagePreview(dataUrl);
      setImagePayload({ base64, mime });
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  }

  async function toggleRecording() {
    if (recording) {
      recorderRef.current?.stop();
      setRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : "audio/mp4";
      const recorder = new MediaRecorder(stream, { mimeType });
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: mimeType });
        const reader = new FileReader();
        reader.onload = () => {
          const dataUrl = String(reader.result || "");
          const base64 = dataUrl.split(",")[1] || "";
          void sendMessage("🎤 Comando de voz enviado", { audioBase64: base64, audioMimeType: mimeType });
        };
        reader.readAsDataURL(blob);
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      alert("Não foi possível acessar o microfone. Verifique a permissão no navegador.");
    }
  }

  async function sendMessage(
    overrideText?: string,
    audio?: { audioBase64: string; audioMimeType: string }
  ) {
    const trimmed = (overrideText ?? input).trim();
    if (!trimmed && !imagePayload && !audio) return;
    if (loading) return;

    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content: trimmed || "📎 Imagem enviada para análise",
      createdAt: new Date().toISOString(),
      imagePreview: imagePreview || undefined,
    };

    const currentHistory = messages.map((m) => ({ role: m.role, content: m.content }));
    const imgToSend = imagePayload;

    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setImagePreview(null);
    setImagePayload(null);
    setLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: audio ? "" : trimmed,
          history: currentHistory,
          imageBase64: imgToSend?.base64,
          imageMimeType: imgToSend?.mime,
          audioBase64: audio?.audioBase64,
          audioMimeType: audio?.audioMimeType,
        }),
      });
      const data = (await res.json()) as {
        content?: string;
        widgets?: ChatWidget[];
        didMutateData?: boolean;
      };

      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: data.content || "Pronto!",
          createdAt: new Date().toISOString(),
          widgets: data.widgets || [],
        },
      ]);

      if (data.didMutateData) {
        await onDataMutated();
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: "Não consegui responder agora. Tente novamente em instantes.",
          createdAt: new Date().toISOString(),
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="card-surface flex flex-col h-[calc(100vh-140px)] min-h-[520px] relative overflow-hidden">
      {/* Timeline */}
      <div
        ref={listRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5"
      >
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto py-8">
            <div className="w-20 h-20 rounded-full p-[2px] bg-gradient-to-tr from-[#0EA5E9] to-[#2DD4BF] mb-4 shadow-lg shadow-cyan-500/20">
              <img
                src="/avatar-toquio.jpg"
                alt="Tóquio"
                className="w-full h-full rounded-full object-cover"
              />
            </div>
            <h2 className="text-lg font-bold">Olá! Eu sou a Tóquio</h2>
            <p className="text-xs text-[var(--muted)] mt-1.5 leading-relaxed">
              Consulte seus saldos, simule decisões, peça para cadastrar metas e dívidas, envie fotos de boletos/cupons ou fale pelo microfone.
            </p>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex gap-3 ${msg.role === "user" ? "justify-end" : "justify-start"}`}
            >
              {msg.role === "assistant" && (
                <img
                  src="/avatar-toquio.jpg"
                  alt="Tóquio"
                  className="w-8 h-8 rounded-full object-cover border border-cyan-500/40 shrink-0 mt-0.5"
                />
              )}

              <div
                className={`max-w-[88%] sm:max-w-[78%] ${
                  msg.role === "user"
                    ? "bg-gradient-to-r from-[#0EA5E9] to-[#06B6D4] text-slate-950 font-medium rounded-2xl rounded-tr-sm px-4 py-2.5 text-sm"
                    : "flex-1 text-sm"
                }`}
              >
                {msg.imagePreview && (
                  <img
                    src={msg.imagePreview}
                    alt="Anexo"
                    className="max-h-44 rounded-xl mb-2 border border-black/15"
                  />
                )}
                <div className="leading-relaxed">
                  {msg.role === "assistant" ? (
                    renderFormattedText(msg.content)
                  ) : (
                    <span className="whitespace-pre-wrap">{msg.content}</span>
                  )}
                </div>

                {/* Inline Financial Cards (NO debug pills or JSON!) */}
                {msg.widgets?.map((w, idx) => {
                  if (w.type === "balance_summary") {
                    return (
                      <div key={idx} className="card-surface p-4 mt-3 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-cyan-400">
                            Resumo de Saldos
                          </span>
                          <span className="text-base font-bold text-teal-400 tabular-nums">
                            {formatBRL(w.availableBalance)}
                          </span>
                        </div>
                        <div className="divide-y divide-[var(--border)] text-xs">
                          {w.accounts.map((acc) => {
                            const typeLabel =
                              acc.type === "CREDIT"
                                ? "Cartão de Crédito"
                                : acc.subtype === "SAVINGS_ACCOUNT"
                                  ? "Poupança"
                                  : "Conta Bancária";
                            return (
                              <div key={acc.id} className="py-2 flex items-center justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2">
                                    <p className="font-medium truncate">{acc.name}</p>
                                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-cyan-500/10 text-cyan-400 shrink-0">
                                      {typeLabel}
                                    </span>
                                  </div>
                                  <p className="text-[11px] text-[var(--muted)]">
                                    {acc.institutionName}
                                  </p>
                                </div>
                                <span
                                  className={`font-semibold tabular-nums shrink-0 ${
                                    acc.type === "CREDIT" ? "text-rose-400" : "text-teal-400"
                                  }`}
                                >
                                  {acc.type === "CREDIT" ? "-" : ""}
                                  {formatBRL(Math.abs(acc.balance))}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  }

                  if (w.type === "spending_breakdown") {
                    return <SpendingCard key={idx} widget={w} />;
                  }

                  if (w.type === "investments_portfolio") {
                    return (
                      <div key={idx} className="card-surface p-4 mt-3 space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-cyan-400">
                            Carteira de Investimentos
                          </span>
                          <span className="text-sm font-bold text-teal-400 tabular-nums">
                            {formatBRL(w.activeBalance)} ativos
                          </span>
                        </div>
                        {w.byClass.length > 0 && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                            <div className="h-40">
                              <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                  <Pie
                                    data={w.byClass}
                                    dataKey="total"
                                    nameKey="name"
                                    innerRadius={40}
                                    outerRadius={62}
                                    paddingAngle={3}
                                  >
                                    {w.byClass.map((c, i) => (
                                      <Cell key={c.name} fill={PIE_COLORS[i % PIE_COLORS.length]} />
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
                            <div className="space-y-1.5 text-xs">
                              {w.byClass.map((cls, i) => (
                                <div key={cls.name} className="flex items-center justify-between">
                                  <span className="flex items-center gap-2">
                                    <span
                                      className="w-2.5 h-2.5 rounded-full"
                                      style={{ backgroundColor: PIE_COLORS[i % PIE_COLORS.length] }}
                                    />
                                    {cls.name}
                                  </span>
                                  <span className="font-semibold tabular-nums">
                                    {formatPercent(cls.percentage)}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  }

                  if (w.type === "connector_incidents") {
                    return (
                      <div key={idx} className="card-surface p-4 mt-3 space-y-2">
                        <p className="text-xs font-semibold text-cyan-400">
                          Status Reais Pluggy ({w.count} incidente(s) ativo(s))
                        </p>
                        {w.incidents.length === 0 ? (
                          <p className="text-xs text-teal-400">
                            Nenhuma instabilidade reportada no momento.
                          </p>
                        ) : (
                          <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                            {w.incidents.map((inc) => (
                              <div
                                key={inc.id}
                                className="p-2.5 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-xs"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <strong className="truncate">{inc.bankName}</strong>
                                  <span className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-400 text-[10px] shrink-0">
                                    {inc.severity} · {inc.status}
                                  </span>
                                </div>
                                <p className="text-[11px] text-[var(--muted)] mt-1">
                                  {inc.description}
                                </p>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  }

                  if (w.type === "action_confirmation") {
                    return (
                      <div
                        key={idx}
                        className="mt-3 px-3.5 py-2.5 rounded-xl bg-teal-500/10 border border-teal-500/25 flex items-start gap-2.5 text-xs"
                      >
                        <CheckCircle2 className="w-4 h-4 text-teal-400 shrink-0 mt-0.5" />
                        <div>
                          <p className="font-semibold text-teal-300">{w.title}</p>
                          <p className="text-[var(--muted)] mt-0.5">{w.details}</p>
                        </div>
                      </div>
                    );
                  }

                  if (w.type === "receipt_confirmation") {
                    return (
                      <ReceiptConfirmCard
                        key={idx}
                        extraction={w.extraction}
                        onSaved={onDataMutated}
                      />
                    );
                  }

                  return null;
                })}
              </div>
            </div>
          ))
        )}

        {loading && (
          <div className="flex items-center gap-3 text-xs text-[var(--muted)]">
            <img
              src="/avatar-toquio.jpg"
              alt="Tóquio"
              className="w-8 h-8 rounded-full object-cover border border-cyan-500/40"
            />
            <span className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-[var(--bg)] border border-[var(--border)]">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-cyan-400" />
              Tóquio está analisando seus dados...
            </span>
          </div>
        )}
      </div>

      {/* Scroll-to-bottom button aligned right-4 (never overlaps center text) */}
      {showScrollBtn && (
        <button
          onClick={() =>
            listRef.current?.scrollTo({
              top: listRef.current.scrollHeight,
              behavior: "smooth",
            })
          }
          className="absolute right-4 bottom-36 p-2 rounded-full bg-[#0D1522] border border-cyan-500/40 text-cyan-400 shadow-lg hover:bg-cyan-500/15 transition cursor-pointer z-10"
          title="Ir para o final"
        >
          <ArrowDown className="w-4 h-4" />
        </button>
      )}

      {/* Composer */}
      <div className="border-t border-[var(--border)] p-3 sm:p-4 space-y-2.5 bg-[var(--surface)]">
        {/* Wrapped suggestion chips (zero horizontal scrollbar!) */}
        <div className="flex flex-wrap gap-1.5">
          {SUGGESTIONS.map((chip) => (
            <button
              key={chip}
              onClick={() => void sendMessage(chip)}
              disabled={loading}
              className="text-[11px] px-2.5 py-1 rounded-full bg-[var(--bg)] border border-[var(--border)] hover:border-cyan-500/50 text-[var(--muted)] hover:text-[var(--text)] transition cursor-pointer disabled:opacity-50"
            >
              {chip}
            </button>
          ))}
        </div>

        {imagePreview && (
          <div className="relative inline-block">
            <img
              src={imagePreview}
              alt="Prévia"
              className="h-16 rounded-xl border border-cyan-500/40"
            />
            <button
              onClick={() => {
                setImagePreview(null);
                setImagePayload(null);
              }}
              className="absolute -top-2 -right-2 p-1 rounded-full bg-slate-900 border border-slate-700 text-slate-200 cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        )}

        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handlePickImage}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Enviar foto de boleto ou cupom"
            className="p-2.5 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-[var(--muted)] hover:text-cyan-400 hover:border-cyan-500/40 transition cursor-pointer"
          >
            <ImagePlus className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={toggleRecording}
            title={recording ? "Parar e enviar áudio" : "Falar com a Tóquio"}
            className={`p-2.5 rounded-xl border transition cursor-pointer ${
              recording
                ? "bg-rose-500/20 border-rose-500 text-rose-400 animate-pulse"
                : "bg-[var(--bg)] border-[var(--border)] text-[var(--muted)] hover:text-cyan-400 hover:border-cyan-500/40"
            }`}
          >
            {recording ? <Square className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>

          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void sendMessage();
              }
            }}
            placeholder={
              recording
                ? "Gravando áudio... clique no quadrado para enviar"
                : "Pergunte sobre saldos, dívidas, metas ou envie uma foto..."
            }
            className="flex-1 px-3.5 py-2.5 rounded-xl bg-[var(--bg)] border border-[var(--border)] text-sm focus:outline-none focus:border-cyan-400 transition"
          />

          <button
            type="button"
            aria-label="Enviar mensagem"
            onClick={() => void sendMessage()}
            disabled={loading || (!input.trim() && !imagePayload)}
            className="p-2.5 rounded-xl bg-gradient-to-r from-[#0EA5E9] to-[#06B6D4] text-slate-950 font-semibold hover:brightness-110 transition disabled:opacity-40 cursor-pointer"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>

        <p className="text-[10px] text-center text-[var(--muted)]">
          Tóquio apenas consulta suas contas bancárias. PIX, transferências e pagamentos nunca são executados.
        </p>
      </div>
    </div>
  );
}
