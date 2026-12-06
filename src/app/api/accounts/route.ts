import { NextResponse } from "next/server";
import { isAuthenticated } from "@/lib/auth";
import { setAccountAlias, setAccountHidden } from "@/lib/storage";

export async function POST(req: Request) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }
  try {
    const body = (await req.json()) as {
      accountId?: string;
      hidden?: boolean;
      alias?: string;
    };
    if (!body.accountId) {
      return NextResponse.json({ error: "accountId obrigatório." }, { status: 400 });
    }
    const result: Record<string, unknown> = {};
    if (typeof body.hidden === "boolean") {
      result.hiddenAccountIds = await setAccountHidden(body.accountId, body.hidden);
    }
    if (typeof body.alias === "string") {
      result.accountAliases = await setAccountAlias(body.accountId, body.alias);
    }
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 400 });
  }
}
