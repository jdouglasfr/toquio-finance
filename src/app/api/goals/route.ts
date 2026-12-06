import { NextResponse } from "next/server";
import { isAuthenticated } from "@/lib/auth";
import { addGoalContribution, createGoal, deleteGoal, listGoals } from "@/lib/storage";

export async function GET() {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }
  return NextResponse.json(await listGoals());
}

export async function POST(req: Request) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }
  try {
    const b = await req.json();
    const item = await createGoal({
      name: String(b.name || "Meta").trim(),
      category: b.category || "Outro",
      targetAmount: Math.max(1, Number(b.targetAmount || 1000)),
      currentAmount: Math.max(0, Number(b.currentAmount || 0)),
      targetDate: String(b.targetDate || `${new Date().getFullYear() + 1}-12-31`),
      priority: b.priority || "alta",
      notes: String(b.notes || ""),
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
  const b = (await req.json()) as { id?: string; amount?: number };
  if (!b.id || !b.amount) {
    return NextResponse.json({ error: "ID e valor são obrigatórios." }, { status: 400 });
  }
  const updated = await addGoalContribution(b.id, Number(b.amount));
  if (!updated) return NextResponse.json({ error: "Meta não encontrada." }, { status: 404 });
  return NextResponse.json(updated);
}

export async function DELETE(req: Request) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "ID obrigatório." }, { status: 400 });
  await deleteGoal(id);
  return NextResponse.json({ ok: true });
}
