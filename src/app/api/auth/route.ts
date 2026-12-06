import { NextResponse } from "next/server";
import {
  clearSessionCookie,
  getExpectedPassword,
  isAuthenticated,
  isUsingDefaultPassword,
  setSessionCookie,
} from "@/lib/auth";

export async function GET() {
  const authed = await isAuthenticated();
  return NextResponse.json({
    authenticated: authed,
    usingDefaultPassword: isUsingDefaultPassword(),
  });
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { password?: string };
    const provided = (body.password || "").trim();
    if (!provided || provided !== getExpectedPassword()) {
      return NextResponse.json(
        { error: "Senha incorreta. Tente novamente." },
        { status: 401 }
      );
    }
    await setSessionCookie();
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Requisição inválida." }, { status: 400 });
  }
}

export async function DELETE() {
  await clearSessionCookie();
  return NextResponse.json({ ok: true });
}
