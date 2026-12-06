"use client";

import { useState } from "react";
import { Lock, ArrowRight, ShieldCheck, Eye, EyeOff } from "lucide-react";

interface LoginViewProps {
  usingDefaultPassword: boolean;
  onSuccess: () => void;
}

export function LoginView({ usingDefaultPassword, onSuccess }: LoginViewProps) {
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        setError(data.error || "Senha inválida.");
        return;
      }
      onSuccess();
    } catch {
      setError("Erro ao conectar ao servidor.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-[#060B14] relative overflow-hidden">
      <div className="pointer-events-none absolute -top-32 left-1/2 -translate-x-1/2 w-[520px] h-[520px] rounded-full bg-cyan-500/10 blur-[120px]" />

      <div className="w-full max-w-sm rounded-2xl bg-[#0D1522] border border-[#1A2639] p-7 shadow-2xl relative z-10">
        <div className="flex flex-col items-center text-center mb-6">
          <div className="w-20 h-20 rounded-full p-[2px] bg-gradient-to-tr from-[#0EA5E9] to-[#2DD4BF] shadow-lg shadow-cyan-500/20 mb-3">
            <img
              src="/avatar-toquio.jpg"
              alt="Tóquio"
              className="w-full h-full rounded-full object-cover"
            />
          </div>
          <h1 className="text-xl font-bold text-slate-50 tracking-tight">Tóquio</h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Agente Financeira IA · Acesso Privado
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Senha pessoal
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Digite sua senha"
                autoFocus
                required
                className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-[#060B14] border border-[#1A2639] text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400 transition"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-cyan-400 transition cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {error && (
            <p className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#0EA5E9] to-[#06B6D4] hover:brightness-110 text-slate-950 font-semibold text-sm flex items-center justify-center gap-2 transition disabled:opacity-60 cursor-pointer"
          >
            {loading ? "Entrando..." : "Entrar na Tóquio"}
            {!loading && <ArrowRight className="w-4 h-4" />}
          </button>
        </form>

        <div className="mt-5 pt-4 border-t border-[#1A2639] flex items-start gap-2 text-[11px] text-slate-400">
          <ShieldCheck className="w-4 h-4 text-teal-400 shrink-0 mt-0.5" />
          <span>
            {usingDefaultPassword
              ? "Ambiente local: senha padrão é toquio123. Defina TOQUIO_PASSWORD nos Secrets da Vercel antes de publicar."
              : "Acesso protegido por sessão criptografada HttpOnly no servidor."}
          </span>
        </div>
      </div>
    </div>
  );
}
