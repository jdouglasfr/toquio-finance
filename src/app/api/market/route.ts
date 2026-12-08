import { NextResponse } from "next/server";
import { isAuthenticated } from "@/lib/auth";
import type { MarketMacroData } from "@/lib/types";

let cachedData: MarketMacroData | null = null;
let cachedAt = 0;
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 4500): Promise<T | null> {
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(timeoutMs),
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

type AwesomeQuote = {
  bid?: string;
  pctChange?: string;
  create_date?: string;
};

type BcbRow = {
  data?: string;
  valor?: string;
};

export async function GET(req: Request) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const forceRefresh = searchParams.get("refresh") === "1";

  if (!forceRefresh && cachedData && Date.now() - cachedAt < CACHE_TTL_MS) {
    return NextResponse.json(cachedData);
  }

  const [awesome, selicRows, ipcaRows] = await Promise.all([
    fetchJsonWithTimeout<Record<string, AwesomeQuote>>(
      "https://economia.awesomeapi.com.br/json/last/USD-BRL,EUR-BRL,BTC-BRL,BTC-USD"
    ),
    fetchJsonWithTimeout<BcbRow[]>(
      "https://api.bcb.gov.br/dados/serie/bcdata.sgs.432/dados/ultimos/1?formato=json"
    ),
    fetchJsonWithTimeout<BcbRow[]>(
      "https://api.bcb.gov.br/dados/serie/bcdata.sgs.13522/dados/ultimos/1?formato=json"
    ),
  ]);

  const parseAwesome = (key: string, label: string) => {
    const q = awesome?.[key];
    if (!q?.bid) return null;
    const value = Number(q.bid);
    if (!Number.isFinite(value)) return null;
    const pct = q.pctChange !== undefined ? Number(q.pctChange) : null;
    return {
      value,
      changePct: pct !== null && Number.isFinite(pct) ? pct : null,
      label,
      date: q.create_date,
    };
  };

  const selicVal = selicRows?.[0]?.valor ? Number(selicRows[0].valor) : null;
  const ipcaVal = ipcaRows?.[0]?.valor ? Number(ipcaRows[0].valor) : null;

  const data: MarketMacroData = {
    usdBrl: parseAwesome("USDBRL", "Dólar Comercial"),
    eurBrl: parseAwesome("EURBRL", "Euro Comercial"),
    btcBrl: parseAwesome("BTCBRL", "Bitcoin (BRL)"),
    btcUsd: parseAwesome("BTCUSD", "Bitcoin (USD)"),
    selic:
      selicVal !== null && Number.isFinite(selicVal)
        ? {
            value: selicVal,
            changePct: null,
            label: "Meta Selic (a.a.)",
            date: selicRows?.[0]?.data,
          }
        : null,
    cdi:
      selicVal !== null && Number.isFinite(selicVal)
        ? {
            value: Math.max(0, Number((selicVal - 0.1).toFixed(2))),
            changePct: null,
            label: "CDI Est. (a.a.)",
            date: selicRows?.[0]?.data,
          }
        : null,
    ipca12m:
      ipcaVal !== null && Number.isFinite(ipcaVal)
        ? {
            value: ipcaVal,
            changePct: null,
            label: "IPCA 12 meses",
            date: ipcaRows?.[0]?.data,
          }
        : null,
    updatedAt: new Date().toISOString(),
  };

  cachedData = data;
  cachedAt = Date.now();

  return NextResponse.json(data);
}
