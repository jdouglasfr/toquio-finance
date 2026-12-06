import { NextResponse } from "next/server";
import { isAuthenticated } from "@/lib/auth";
import { getMonthlyBudget, setMonthlyBudget } from "@/lib/storage";

export async function GET() {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }
  return NextResponse.json({ monthlyBudget: await getMonthlyBudget() });
}

export async function POST(req: Request) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }
  try {
    const body = (await req.json()) as { monthlyBudget?: number | null };
    const value =
      body.monthlyBudget === null || body.monthlyBudget === undefined
        ? null
        : Number(body.monthlyBudget);
    const saved = await setMonthlyBudget(value);
    return NextResponse.json({ monthlyBudget: saved });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 400 });
  }
}
