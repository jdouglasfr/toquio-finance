import { NextResponse } from "next/server";
import { isAuthenticated } from "@/lib/auth";
import type { MarketMacroData, MarketQuote } from "@/lib/types";

let cachedData: MarketMacroData | null = null;
let cachedAt = 0;
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 5000): Promise<T | null> {
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        Accept: "application/json",
        "User-Agent": "ToquioFinance/1.0",
      },
      cache: "no-store",
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

type OpenErResponse = {
  rates?: Record<string, number>;
  time_last_update_utc?: string;
};

type CoinGeckoBtcResponse = {
  bitcoin?: {
    brl?: number;
    brl_24h_change?: number;
    usd?: number;
    usd_24h_change?: number;
  };
};

type BinanceTicker = {
  lastPrice?: string;
  priceChangePercent?: string;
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

  const [fxUsd, fxEur, cgBtc, binanceBtcUsd, binanceBtcBrl, selicRows, ipcaRows] =
    await Promise.all([
      fetchJsonWithTimeout<OpenErResponse>("https://open.er-api.com/v6/latest/USD"),
      fetchJsonWithTimeout<OpenErResponse>("https://open.er-api.com/v6/latest/EUR"),
      fetchJsonWithTimeout<CoinGeckoBtcResponse>(
        "https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=brl,usd&include_24hr_change=true"
      ),
      fetchJsonWithTimeout<BinanceTicker>(
        "https://api.binance.com/api/v3/ticker/24hr?symbol=BTCUSDT"
      ),
      fetchJsonWithTimeout<BinanceTicker>(
        "https://api.binance.com/api/v3/ticker/24hr?symbol=BTCBRL"
      ),
      fetchJsonWithTimeout<BcbRow[]>(
        "https://api.bcb.gov.br/dados/serie/bcdata.sgs.432/dados/ultimos/1?formato=json"
      ),
      fetchJsonWithTimeout<BcbRow[]>(
        "https://api.bcb.gov.br/dados/serie/bcdata.sgs.13522/dados/ultimos/1?formato=json"
      ),
    ]);

  const usdBrlVal = fxUsd?.rates?.BRL;
  const eurBrlVal = fxEur?.rates?.BRL;

  const usdBrl: MarketQuote | null =
    typeof usdBrlVal === "number" && Number.isFinite(usdBrlVal)
      ? {
          value: usdBrlVal,
          changePct: null,
          label: "Dólar Comercial",
          date: fxUsd?.time_last_update_utc,
        }
      : null;

  const eurBrl: MarketQuote | null =
    typeof eurBrlVal === "number" && Number.isFinite(eurBrlVal)
      ? {
          value: eurBrlVal,
          changePct: null,
          label: "Euro Comercial",
          date: fxEur?.time_last_update_utc,
        }
      : null;

  let btcUsd: MarketQuote | null = null;
  if (typeof cgBtc?.bitcoin?.usd === "number" && Number.isFinite(cgBtc.bitcoin.usd)) {
    btcUsd = {
      value: cgBtc.bitcoin.usd,
      changePct:
        typeof cgBtc.bitcoin.usd_24h_change === "number"
          ? cgBtc.bitcoin.usd_24h_change
          : null,
      label: "Bitcoin (USD)",
    };
  } else if (binanceBtcUsd?.lastPrice && Number.isFinite(Number(binanceBtcUsd.lastPrice))) {
    btcUsd = {
      value: Number(binanceBtcUsd.lastPrice),
      changePct: binanceBtcUsd.priceChangePercent
        ? Number(binanceBtcUsd.priceChangePercent)
        : null,
      label: "Bitcoin (USD)",
    };
  }

  let btcBrl: MarketQuote | null = null;
  if (typeof cgBtc?.bitcoin?.brl === "number" && Number.isFinite(cgBtc.bitcoin.brl)) {
    btcBrl = {
      value: cgBtc.bitcoin.brl,
      changePct:
        typeof cgBtc.bitcoin.brl_24h_change === "number"
          ? cgBtc.bitcoin.brl_24h_change
          : null,
      label: "Bitcoin (BRL)",
    };
  } else if (binanceBtcBrl?.lastPrice && Number.isFinite(Number(binanceBtcBrl.lastPrice))) {
    btcBrl = {
      value: Number(binanceBtcBrl.lastPrice),
      changePct: binanceBtcBrl.priceChangePercent
        ? Number(binanceBtcBrl.priceChangePercent)
        : null,
      label: "Bitcoin (BRL)",
    };
  } else if (btcUsd && usdBrl) {
    btcBrl = {
      value: btcUsd.value * usdBrl.value,
      changePct: btcUsd.changePct,
      label: "Bitcoin (BRL)",
    };
  }

  const selicVal = selicRows?.[0]?.valor ? Number(selicRows[0].valor) : null;
  const ipcaVal = ipcaRows?.[0]?.valor ? Number(ipcaRows[0].valor) : null;

  const data: MarketMacroData = {
    usdBrl,
    eurBrl,
    btcBrl,
    btcUsd,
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
