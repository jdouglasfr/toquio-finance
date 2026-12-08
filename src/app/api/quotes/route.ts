import { NextResponse } from "next/server";
import { isAuthenticated } from "@/lib/auth";
import type { LiveAssetQuote } from "@/lib/types";

const quoteCache = new Map<string, { quote: LiveAssetQuote; expiresAt: number }>();
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

const CRYPTO_COINGECKO_MAP: Record<string, string> = {
  BTC: "bitcoin",
  BITCOIN: "bitcoin",
  ETH: "ethereum",
  SOL: "solana",
};

function toYahooSymbol(ticker: string): string | null {
  const clean = ticker.trim().toUpperCase();
  if (!clean || clean.includes(" ") || clean.includes("/")) return null;
  if (CRYPTO_COINGECKO_MAP[clean]) return null;
  if (/^[A-Z]{4}\d{1,2}$/.test(clean)) return `${clean}.SA`;
  if (/^[A-Z]{2,5}$/.test(clean)) return clean;
  return null;
}

async function fetchCryptoQuote(ticker: string): Promise<LiveAssetQuote | null> {
  const cached = quoteCache.get(ticker);
  if (cached && Date.now() < cached.expiresAt) return cached.quote;

  const cgId = CRYPTO_COINGECKO_MAP[ticker];
  if (!cgId) return null;

  // 1. CoinGecko public simple price in BRL
  try {
    const res = await fetch(
      `https://api.coingecko.com/api/v3/simple/price?ids=${cgId}&vs_currencies=brl&include_24hr_change=true`,
      {
        signal: AbortSignal.timeout(4500),
        headers: { Accept: "application/json", "User-Agent": "ToquioFinance/1.0" },
        cache: "no-store",
      }
    );
    if (res.ok) {
      const data = (await res.json()) as Record<
        string,
        { brl?: number; brl_24h_change?: number }
      >;
      const entry = data?.[cgId];
      if (typeof entry?.brl === "number" && Number.isFinite(entry.brl)) {
        const quote: LiveAssetQuote = {
          ticker,
          price: entry.brl,
          changePct:
            typeof entry.brl_24h_change === "number" ? entry.brl_24h_change : null,
          currency: "BRL",
          updatedAt: new Date().toISOString(),
        };
        quoteCache.set(ticker, { quote, expiresAt: Date.now() + CACHE_TTL_MS });
        return quote;
      }
    }
  } catch {
    // fall through to Binance
  }

  // 2. Binance BRL pair fallback
  try {
    const pair = ticker === "BITCOIN" ? "BTCBRL" : `${ticker}BRL`;
    const res = await fetch(
      `https://api.binance.com/api/v3/ticker/24hr?symbol=${pair}`,
      { signal: AbortSignal.timeout(4500), cache: "no-store" }
    );
    if (res.ok) {
      const d = (await res.json()) as { lastPrice?: string; priceChangePercent?: string };
      const price = Number(d.lastPrice);
      if (Number.isFinite(price) && price > 0) {
        const quote: LiveAssetQuote = {
          ticker,
          price,
          changePct: d.priceChangePercent ? Number(d.priceChangePercent) : null,
          currency: "BRL",
          updatedAt: new Date().toISOString(),
        };
        quoteCache.set(ticker, { quote, expiresAt: Date.now() + CACHE_TTL_MS });
        return quote;
      }
    }
  } catch {
    // ignore
  }
  return null;
}

async function fetchYahooQuote(ticker: string): Promise<LiveAssetQuote | null> {
  const cached = quoteCache.get(ticker);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.quote;
  }

  const yahooSymbol = toYahooSymbol(ticker);
  if (!yahooSymbol) return null;

  try {
    const res = await fetch(
      `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooSymbol)}?interval=1d&range=2d`,
      {
        signal: AbortSignal.timeout(4500),
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
          Accept: "application/json",
        },
        cache: "no-store",
      }
    );
    if (!res.ok) return null;

    const data = (await res.json()) as {
      chart?: {
        result?: Array<{
          meta?: {
            regularMarketPrice?: number;
            chartPreviousClose?: number;
            previousClose?: number;
            currency?: string;
          };
        }>;
      };
    };

    const meta = data.chart?.result?.[0]?.meta;
    const price = meta?.regularMarketPrice;
    if (typeof price !== "number" || !Number.isFinite(price)) return null;

    const prev = meta?.previousClose ?? meta?.chartPreviousClose;
    const changePct =
      typeof prev === "number" && prev > 0 ? ((price - prev) / prev) * 100 : null;

    const quote: LiveAssetQuote = {
      ticker,
      price,
      changePct: changePct !== null && Number.isFinite(changePct) ? changePct : null,
      currency: meta?.currency === "USD" ? "USD" : "BRL",
      updatedAt: new Date().toISOString(),
    };

    quoteCache.set(ticker, { quote, expiresAt: Date.now() + CACHE_TTL_MS });
    return quote;
  } catch {
    return null;
  }
}

export async function GET(req: Request) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const rawTickers = (searchParams.get("tickers") || "")
    .split(",")
    .map((t) => t.trim().toUpperCase())
    .filter(Boolean);

  const unique = Array.from(new Set(rawTickers)).slice(0, 40);
  if (unique.length === 0) {
    return NextResponse.json({});
  }

  const results = await Promise.all(
    unique.map((t) => (CRYPTO_COINGECKO_MAP[t] ? fetchCryptoQuote(t) : fetchYahooQuote(t)))
  );
  const map: Record<string, LiveAssetQuote> = {};
  for (const q of results) {
    if (q) map[q.ticker] = q;
  }
  return NextResponse.json(map);
}
