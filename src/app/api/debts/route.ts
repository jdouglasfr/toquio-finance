import { NextResponse } from "next/server";
import { isAuthenticated } from "@/lib/auth";
import { createDebt, deleteDebt, listDebts, payDebtInstallment } from "@/lib/storage";

export async function GET() {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }
  return NextResponse.json(await listDebts());
}

export async function POST(req: Request) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }
  try {
    const b = await req.json();
    const monthly = Math.max(1, Number(b.monthlyInstallment || 0));
    const totalInst = Math.max(1, Math.round(Number(b.totalInstallments || 1)));
    const paidInst = Math.max(0, Math.round(Number(b.paidInstallments || 0)));
    const totalAmount = Number(b.totalAmount || monthly * totalInst);
    const remainingAmount = Number(
      b.remainingAmount !== undefined
        ? b.remainingAmount
        : Math.max(0, totalAmount - paidInst * monthly)
    );
    const item = await createDebt({
      name: String(b.name || "Dívida").trim(),
      creditor: String(b.creditor || "").trim(),
      category: b.category || "Outro",
      totalAmount,
      remainingAmount,
      monthlyInstallment: monthly,
      paidInstallments: paidInst,
      totalInstallments: totalInst,
      dueDay: Math.min(31, Math.max(1, Math.round(Number(b.dueDay || 10)))),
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
  const b = (await req.json()) as { id?: string };
  if (!b.id) return NextResponse.json({ error: "ID obrigatório." }, { status: 400 });
  const updated = await payDebtInstallment(b.id);
  if (!updated) return NextResponse.json({ error: "Dívida não encontrada." }, { status: 404 });
  return NextResponse.json(updated);
}

export async function DELETE(req: Request) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "ID obrigatório." }, { status: 400 });
  await deleteDebt(id);
  return NextResponse.json({ ok: true });
}
