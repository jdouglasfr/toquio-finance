import { NextResponse } from "next/server";
import { isAuthenticated } from "@/lib/auth";
import {
  createFixedExpense,
  deleteFixedExpense,
  listFixedExpenses,
  toggleFixedExpensePaid,
} from "@/lib/storage";

export async function GET() {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }
  return NextResponse.json(await listFixedExpenses());
}

export async function POST(req: Request) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }
  try {
    const b = await req.json();
    const item = await createFixedExpense({
      name: String(b.name || "Gasto Fixo").trim(),
      category: b.category || "Outro",
      amount: Math.max(0.01, Number(b.amount || 0)),
      dueDay: Math.min(31, Math.max(1, Math.round(Number(b.dueDay || 10)))),
    });
    return NextResponse.json(item, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 400 });
  }
}

export async function PATCH(req: Request) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }
  const b = (await req.json()) as { id?: string; monthKey?: string };
  if (!b.id) return NextResponse.json({ error: "ID obrigatório." }, { status: 400 });
  const monthKey = b.monthKey || new Date().toISOString().slice(0, 7);
  const updated = await toggleFixedExpensePaid(b.id, monthKey);
  if (!updated) return NextResponse.json({ error: "Item não encontrado." }, { status: 404 });
  return NextResponse.json(updated);
}

export async function DELETE(req: Request) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "ID obrigatório." }, { status: 400 });
  await deleteFixedExpense(id);
  return NextResponse.json({ ok: true });
}
