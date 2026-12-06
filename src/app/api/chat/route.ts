import { NextResponse } from "next/server";
import { isAuthenticated } from "@/lib/auth";
import { runToquioChat, type ChatRequestInput } from "@/lib/gemini";

export async function POST(req: Request) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }
  try {
    const body = (await req.json()) as ChatRequestInput;
    const result = await runToquioChat(body);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      {
        content: `Tive um problema ao processar sua mensagem: ${(err as Error).message}`,
        widgets: [],
      },
      { status: 500 }
    );
  }
}
