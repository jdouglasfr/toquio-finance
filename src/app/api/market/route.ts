import { NextResponse } from "next/server";
import { isAuthenticated } from "@/lib/auth";
import { getMarketMacroData } from "@/lib/market";

export async function GET(req: Request) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }
  const { searchParams } = new URL(req.url);
  const forceRefresh = searchParams.get("refresh") === "1";
  return NextResponse.json(await getMarketMacroData(forceRefresh));
}
