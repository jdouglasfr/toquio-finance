import { NextResponse } from "next/server";
import { isAuthenticated } from "@/lib/auth";
import { addWatchlistItem, deleteWatchlistItem, listWatchlist } from "@/lib/storage";
import type { WatchlistItem } from "@/lib/types";

const ALLOWED_CATEGORIES: WatchlistItem["category"][] = [
  "Ações BR",
  "FIIs",
  "Cripto",
  "Exterior",
  "Índices",
  "Câmbio",
];

export async function GET() {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }
  return NextResponse.json(await listWatchlist());
}

export async function POST(req: Request) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }
  try {
    const b = (await req.json()) as {
      symbol?: string;
      label?: string;
      category?: string;
    };
    const rawSymbol = String(b.symbol || "").trim().toUpperCase();
    if (!rawSymbol || rawSymbol.length > 40) {
      return NextResponse.json({ error: "Símbolo inválido." }, { status: 400 });
    }
    const category = ALLOWED_CATEGORIES.includes(b.category as WatchlistItem["category"])
      ? (b.category as WatchlistItem["category"])
      : "Ações BR";

    // Auto-prefix bare B3 tickers (e.g. "ITUB4", "MXRF11") if no exchange prefix provided
    const symbol = rawSymbol.includes(":")
      ? rawSymbol
      : category === "Cripto"
        ? `BINANCE:${rawSymbol.endsWith("USDT") ? rawSymbol : `${rawSymbol}USDT`}`
        : category === "Ações BR" || category === "FIIs"
          ? `BMFBOVESPA:${rawSymbol}`
          : rawSymbol;

    const item = await addWatchlistItem({
      symbol,
      label: String(b.label || rawSymbol.split(":").pop() || rawSymbol).trim(),
      category,
    });
    return NextResponse.json(item, { status: 201 });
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
  await deleteWatchlistItem(id);
  return NextResponse.json({ ok: true });
}
