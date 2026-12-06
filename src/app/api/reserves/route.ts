import { NextResponse } from "next/server";
import { isAuthenticated } from "@/lib/auth";
import {
  createReserve,
  deleteReserve,
  listReserves,
  updateReserveBalance,
} from "@/lib/storage";

export async function GET() {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }
  return NextResponse.json(await listReserves());
}

export async function POST(req: Request) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }
  try {
    const b = await req.json();
    const item = await createReserve({
      name: String(b.name || "Reserva").trim(),
      institution: String(b.institution || "").trim(),
      balance: Math.max(0, Number(b.balance || 0)),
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
  const b = (await req.json()) as { id?: string; balance?: number };
  if (!b.id || b.balance === undefined) {
    return NextResponse.json({ error: "ID e saldo obrigatórios." }, { status: 400 });
  }
  const updated = await updateReserveBalance(b.id, Number(b.balance));
  if (!updated) return NextResponse.json({ error: "Reserva não encontrada." }, { status: 404 });
  return NextResponse.json(updated);
}

export async function DELETE(req: Request) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "ID obrigatório." }, { status: 400 });
  await deleteReserve(id);
  return NextResponse.json({ ok: true });
}
