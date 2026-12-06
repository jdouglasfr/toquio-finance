import { NextResponse } from "next/server";
import { isAuthenticated } from "@/lib/auth";
import { getFinancialSnapshot } from "@/lib/pluggy";

export async function GET() {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }
  try {
    const snapshot = await getFinancialSnapshot();
    return NextResponse.json(snapshot);
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error).message || "Erro ao carregar dados financeiros." },
      { status: 500 }
    );
  }
}
