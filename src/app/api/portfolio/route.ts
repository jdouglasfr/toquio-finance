import { NextResponse } from "next/server";
import { isAuthenticated } from "@/lib/auth";
import {
  createTargetPortfolioAsset,
  deleteTargetPortfolioAsset,
  listTargetPortfolio,
  updateTargetPortfolioAsset,
} from "@/lib/storage";
import type { PortfolioPillar } from "@/lib/types";

const ALLOWED_PILLARS: PortfolioPillar[] = ["Ações", "FIIs", "Renda Fixa", "Exterior"];

function inferTvSymbol(ticker: string, pillar: PortfolioPillar): string {
  const clean = ticker.trim().toUpperCase();
  if (!clean || clean.includes(" ")) return "";
  if (clean === "BTC" || clean === "BITCOIN") return "BINANCE:BTCUSDT";
  if (clean === "ETH") return "BINANCE:ETHUSDT";
  if (clean.includes(":")) return clean;
  if (/^[A-Z]{4}\d{1,2}$/.test(clean)) return `BMFBOVESPA:${clean}`;
  if (pillar === "Exterior" && /^[A-Z]{2,5}$/.test(clean)) return `NASDAQ:${clean}`;
  return "";
}

export async function GET() {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }
  return NextResponse.json(await listTargetPortfolio());
}

export async function POST(req: Request) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }
  try {
    const raw = (await req.json()) as unknown;

    const normalizeOne = (b: Record<string, unknown>) => {
      const ticker = String(b.ticker || "").trim().toUpperCase();
      const name = String(b.name || ticker).trim();
      if (!ticker) return null;
      const pillar: PortfolioPillar = ALLOWED_PILLARS.includes(b.pillar as PortfolioPillar)
        ? (b.pillar as PortfolioPillar)
        : "Ações";

      const ceilingPrice =
        b.ceilingPrice !== undefined &&
        b.ceilingPrice !== null &&
        String(b.ceilingPrice).trim() !== ""
          ? Number(b.ceilingPrice)
          : null;
      const expectedDyPct =
        b.expectedDyPct !== undefined &&
        b.expectedDyPct !== null &&
        String(b.expectedDyPct).trim() !== ""
          ? Number(b.expectedDyPct)
          : null;

      return {
        portfolioName: String(b.portfolioName || "Enxuta").trim(),
        pillar,
        ticker,
        name,
        targetWeightPct: Math.max(0, Number(b.targetWeightPct || 0)),
        ceilingPrice:
          ceilingPrice !== null && Number.isFinite(ceilingPrice) ? ceilingPrice : null,
        referenceNote: String(b.referenceNote || "").trim(),
        expectedDyPct:
          expectedDyPct !== null && Number.isFinite(expectedDyPct) ? expectedDyPct : null,
        tvSymbol: String(b.tvSymbol || "").trim() || inferTvSymbol(ticker, pillar),
        owned: Boolean(b.owned) || Number(b.quantity || 0) > 0 || Number(b.manualValue || 0) > 0,
        quantity: Math.max(0, Number(b.quantity || 0)),
        manualValue: Math.max(0, Number(b.manualValue || 0)),
        notes: String(b.notes || "").trim(),
      };
    };

    if (Array.isArray(raw)) {
      const normalized = raw
        .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === "object"))
        .map(normalizeOne)
        .filter((x): x is NonNullable<typeof x> => x !== null)
        .slice(0, 120);

      const created = [];
      for (const item of normalized) {
        created.push(await createTargetPortfolioAsset(item));
      }
      return NextResponse.json({ imported: created.length, items: created }, { status: 201 });
    }

    const single = normalizeOne((raw || {}) as Record<string, unknown>);
    if (!single) {
      return NextResponse.json({ error: "Ticker ou código obrigatório." }, { status: 400 });
    }
    const item = await createTargetPortfolioAsset(single);
    return NextResponse.json(item, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 400 });
  }
}

export async function PATCH(req: Request) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }
  try {
    const b = (await req.json()) as Record<string, unknown>;
    const id = String(b.id || "").trim();
    if (!id) {
      return NextResponse.json({ error: "ID obrigatório." }, { status: 400 });
    }
    const patch: Record<string, unknown> = {};
    if (b.portfolioName !== undefined) patch.portfolioName = String(b.portfolioName).trim();
    if (b.pillar !== undefined && ALLOWED_PILLARS.includes(b.pillar as PortfolioPillar)) {
      patch.pillar = b.pillar;
    }
    if (b.ticker !== undefined) patch.ticker = String(b.ticker).trim().toUpperCase();
    if (b.name !== undefined) patch.name = String(b.name).trim();
    if (b.targetWeightPct !== undefined) {
      patch.targetWeightPct = Math.max(0, Number(b.targetWeightPct || 0));
    }
    if (b.ceilingPrice !== undefined) {
      const val =
        b.ceilingPrice === null || String(b.ceilingPrice).trim() === ""
          ? null
          : Number(b.ceilingPrice);
      patch.ceilingPrice = val !== null && Number.isFinite(val) ? val : null;
    }
    if (b.referenceNote !== undefined) patch.referenceNote = String(b.referenceNote).trim();
    if (b.expectedDyPct !== undefined) {
      const val =
        b.expectedDyPct === null || String(b.expectedDyPct).trim() === ""
          ? null
          : Number(b.expectedDyPct);
      patch.expectedDyPct = val !== null && Number.isFinite(val) ? val : null;
    }
    if (b.tvSymbol !== undefined) patch.tvSymbol = String(b.tvSymbol).trim();
    if (b.owned !== undefined) patch.owned = Boolean(b.owned);
    if (b.quantity !== undefined) patch.quantity = Math.max(0, Number(b.quantity || 0));
    if (b.manualValue !== undefined) patch.manualValue = Math.max(0, Number(b.manualValue || 0));
    if (b.notes !== undefined) patch.notes = String(b.notes).trim();

    const updated = await updateTargetPortfolioAsset(id, patch);
    if (!updated) {
      return NextResponse.json({ error: "Ativo não encontrado." }, { status: 404 });
    }
    return NextResponse.json(updated);
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 400 });
  }
}

export async function DELETE(req: Request) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "ID obrigatório." }, { status: 400 });
  await deleteTargetPortfolioAsset(id);
  return NextResponse.json({ ok: true });
}
