import { NextResponse } from "next/server";
import { isAuthenticated } from "@/lib/auth";
import {
  createManualTransaction,
  deleteManualTransaction,
  listManualTransactions,
} from "@/lib/storage";

export async function GET() {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }
  return NextResponse.json(await listManualTransactions());
}

export async function POST(req: Request) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }
  try {
    const b = await req.json();
    const item = await createManualTransaction({
      description: String(b.description || "Lançamento").trim(),
      amount: Math.max(0.01, Number(b.amount || 0)),
      type: b.type === "CREDIT" ? "CREDIT" : "DEBIT",
      category: String(b.category || "Outros"),
      date: String(b.date || new Date().toISOString().slice(0, 10)),
      notes: String(b.notes || ""),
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
  await deleteManualTransaction(id);
  return NextResponse.json({ ok: true });
}
