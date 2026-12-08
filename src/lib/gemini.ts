import { formatBRL, normalizeText } from "./format";
import { getMarketMacroData } from "./market";
import {
  fetchPluggyIncidents,
  filterTransactionsByCategories,
  getFinancialSnapshot,
} from "./pluggy";
import {
  addGoalContribution,
  createDebt,
  createFixedExpense,
  createGoal,
  createManualTransaction,
  createReserve,
  listTargetPortfolio,
  payDebtInstallment,
  updateReserveBalance,
} from "./storage";
import type {
  ChatWidget,
  FinancialSnapshot,
  MarketMacroData,
  ReceiptExtraction,
  TargetPortfolioAsset,
} from "./types";

const GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta/models";

/**
 * Smart Read-Only Financial Guardrail:
 * Blocks ONLY imperative financial execution requests (PIX, transfers, payments).
 * ALLOWS hypothetical questions and simulations ("se eu pagar", "quanto sobra se", "posso comprar").
 */
export function isImperativePaymentRequest(message: string): boolean {
  const norm = normalizeText(message);
  if (!norm) return false;

  // Hypothetical / simulation markers explicitly allowed
  const simulationPatterns = [
    /\bse eu pagar\b/,
    /\bse pagar\b/,
    /\bquanto sobra\b/,
    /\bposso comprar\b/,
    /\bconsigo pagar\b/,
    /\bsimul/,
    /\bvale a pena\b/,
    /\bcomo fica\b/,
    /\bse eu parcelar\b/,
    /\bse eu transferir\b/,
    /\bregistra(?:r)? que paguei\b/,
    /\bmarcar? parcela\b/,
    /\bpaguei a parcela\b/,
  ];
  if (simulationPatterns.some((re) => re.test(norm))) {
    return false;
  }

  const imperativePatterns = [
    /\b(?:faca|faz|fazer|envie|enviar|mande|mandar)\s+(?:um\s+)?pix\b/,
    /\b(?:transfira|transferir)\s+(?:r\$|\d)/,
    /\b(?:pague|pagar)\s+(?:a\s+|minha\s+|este\s+|esse\s+)?(?:fatura|conta|boleto)\b/,
    /\b(?:agende|agendar)\s+(?:um\s+)?pagamento\b/,
    /\benvie\s+(?:r\$|\d+|dinheiro)\b/,
  ];
  return imperativePatterns.some((re) => re.test(norm));
}

const FUNCTION_DECLARATIONS = [
  {
    name: "create_goal",
    description:
      "Cria uma nova meta financeira ou conquista material (ex.: Trocar de carro, Viagem, Reserva) no painel pessoal do usuário.",
    parameters: {
      type: "OBJECT",
      properties: {
        name: { type: "STRING", description: "Nome da meta, ex: Trocar de Carro" },
        category: {
          type: "STRING",
          description: "Carro, Viagem, Casa, Reserva, Compra ou Outro",
        },
        targetAmount: { type: "NUMBER", description: "Valor objetivo em reais" },
        currentAmount: { type: "NUMBER", description: "Valor já guardado em reais (padrão 0)" },
        targetDate: { type: "STRING", description: "Data alvo no formato YYYY-MM-DD" },
        priority: { type: "STRING", description: "alta, media ou baixa" },
      },
      required: ["name", "targetAmount"],
    },
  },
  {
    name: "add_goal_contribution",
    description:
      "Registra um novo aporte (dinheiro guardado) em uma meta financeira existente do usuário.",
    parameters: {
      type: "OBJECT",
      properties: {
        goalName: { type: "STRING", description: "Nome ou trecho do nome da meta" },
        amount: { type: "NUMBER", description: "Valor guardado em reais" },
      },
      required: ["goalName", "amount"],
    },
  },
  {
    name: "create_debt",
    description:
      "Cadastra uma nova dívida ou financiamento (ex.: Financiamento carro, Empréstimo, Parcelamento) no painel de dívidas.",
    parameters: {
      type: "OBJECT",
      properties: {
        name: { type: "STRING", description: "Nome da dívida ou financiamento" },
        creditor: { type: "STRING", description: "Banco, financeira ou pessoa" },
        category: { type: "STRING", description: "Carro, Casa, Empréstimo, Cartão ou Outro" },
        totalAmount: { type: "NUMBER", description: "Valor total da dívida" },
        remainingAmount: { type: "NUMBER", description: "Saldo devedor restante" },
        monthlyInstallment: { type: "NUMBER", description: "Valor de cada parcela mensal" },
        paidInstallments: { type: "NUMBER", description: "Parcelas já pagas (padrão 0)" },
        totalInstallments: { type: "NUMBER", description: "Total de parcelas" },
        dueDay: { type: "NUMBER", description: "Dia do mês de vencimento (1 a 31)" },
      },
      required: ["name", "monthlyInstallment", "totalInstallments"],
    },
  },
  {
    name: "mark_debt_installment_paid",
    description:
      "Registra o pagamento de 1 parcela de uma dívida ou financiamento já cadastrado.",
    parameters: {
      type: "OBJECT",
      properties: {
        debtName: { type: "STRING", description: "Nome ou trecho do nome da dívida" },
      },
      required: ["debtName"],
    },
  },
  {
    name: "create_manual_transaction",
    description:
      "Registra um gasto ou receita manual (dinheiro, Pix fora do banco ou cupom) no controle pessoal.",
    parameters: {
      type: "OBJECT",
      properties: {
        description: { type: "STRING", description: "Descrição do lançamento" },
        amount: { type: "NUMBER", description: "Valor positivo em reais" },
        type: { type: "STRING", description: "DEBIT para gasto ou CREDIT para receita" },
        category: { type: "STRING", description: "Categoria (Alimentação, Mercado, Transporte, etc.)" },
        date: { type: "STRING", description: "Data no formato YYYY-MM-DD" },
      },
      required: ["description", "amount"],
    },
  },
  {
    name: "create_fixed_expense",
    description:
      "Cadastra um gasto fixo mensal recorrente (ex.: Aluguel, Pensão da Alicia, Terapias, Internet, Energia).",
    parameters: {
      type: "OBJECT",
      properties: {
        name: { type: "STRING", description: "Nome da conta fixa, ex: Aluguel, Pensão da Alicia" },
        category: { type: "STRING", description: "Moradia, Família, Saúde, Contas, Educação ou Outro" },
        amount: { type: "NUMBER", description: "Valor mensal em reais" },
        dueDay: { type: "NUMBER", description: "Dia do mês de vencimento (1 a 31)" },
      },
      required: ["name", "amount"],
    },
  },
  {
    name: "upsert_reserve",
    description:
      "Cria ou atualiza o saldo de um Cofrinho ou Reserva externa (ex.: Cofrinho Mercado Pago, Conta da Alicia).",
    parameters: {
      type: "OBJECT",
      properties: {
        name: { type: "STRING", description: "Nome do cofrinho ou reserva, ex: Cofrinho Mercado Pago" },
        institution: { type: "STRING", description: "Instituição, ex: Mercado Pago ou Rico" },
        balance: { type: "NUMBER", description: "Saldo atual em reais" },
      },
      required: ["name", "balance"],
    },
  },
];

function buildContextSummary(
  snapshot: FinancialSnapshot,
  categoryFilter: { matchedCategories: string[]; total: number; filteredCount: number },
  macro: MarketMacroData | null,
  targetPortfolio: TargetPortfolioAsset[]
): string {
  const accountsText = snapshot.accounts
    .map((a) => `- ${a.name} | ${a.institutionName} (${a.type}): ${formatBRL(a.balance)}`)
    .join("\n");

  const categoriesText = snapshot.spendingByCategory
    .map((c) => `- ${c.category}: ${formatBRL(c.total)} (${c.count} lançamentos, ${c.percentage}%)`)
    .join("\n");

  const recentTxText = snapshot.transactions
    .filter((t) => !t.isInternalMovement)
    .slice(0, 15)
    .map((t) => `- ${t.date} | ${t.description} | ${t.category} | ${formatBRL(t.amount)}`)
    .join("\n");

  const invText = snapshot.investmentsByClass
    .map((c) => `- ${c.name}: ${formatBRL(c.total)} (${c.percentage}%)`)
    .join("\n");

  const debtsText =
    snapshot.debts.length > 0
      ? snapshot.debts
          .map(
            (d) =>
              `- ${d.name} (${d.category}, ${d.status}): falta ${formatBRL(d.remainingAmount)} | parcela ${formatBRL(d.monthlyInstallment)} (${d.paidInstallments}/${d.totalInstallments}) | vence dia ${d.dueDay}`
          )
          .join("\n")
      : "Nenhuma dívida cadastrada ainda.";

  const goalsText =
    snapshot.goals.length > 0
      ? snapshot.goals
          .map(
            (g) =>
              `- ${g.name} (${g.category}, prioridade ${g.priority}): guardado ${formatBRL(g.currentAmount)} de ${formatBRL(g.targetAmount)} até ${g.targetDate}`
          )
          .join("\n")
      : "Nenhuma meta cadastrada ainda.";

  const recurringText =
    snapshot.recurringExpenses.length > 0
      ? snapshot.recurringExpenses
          .map((r) => `- ${r.merchant} (${r.category}): média ${formatBRL(r.averageAmount)} (${r.occurrences}x)`)
          .join("\n")
      : "Nenhum gasto recorrente detectado.";

  const currentMonthKey = new Date().toISOString().slice(0, 7);
  const fixedText =
    snapshot.fixedExpenses.length > 0
      ? snapshot.fixedExpenses
          .map(
            (f) =>
              `- ${f.name} (${f.category}): ${formatBRL(f.amount)}/mês · vence dia ${f.dueDay} · ${
                f.paidMonth === currentMonthKey ? "PAGO neste mês" : "PENDENTE neste mês"
              }`
          )
          .join("\n")
      : "Nenhum gasto fixo mensal cadastrado ainda.";

  const reservesText =
    snapshot.reserves.length > 0
      ? snapshot.reserves
          .map((r) => `- ${r.name} (${r.institution || "Reserva"}): ${formatBRL(r.balance)}`)
          .join("\n")
      : "Nenhum cofrinho/reserva externa cadastrada ainda.";

  return `
DADOS FINANCEIROS REAIS CALCULADOS NO BACKEND (${snapshot.mode === "live" ? "Meu Pluggy Ao Vivo" : "Modo Demonstração"}):
- Saldo disponível em contas bancárias (excluindo fatura de cartão): ${formatBRL(snapshot.availableBalance)}
- Cofrinhos e Reservas Externas (fora do Open Finance): ${formatBRL(snapshot.totalReserves)}
- Total líquido (Contas + Cofrinhos): ${formatBRL(snapshot.availableBalance + snapshot.totalReserves)}
- Fatura atual de cartão de crédito: ${formatBRL(snapshot.creditCardDebt)}
- Saldo na conta se descontar a fatura do cartão: ${formatBRL(snapshot.availableBalance - snapshot.creditCardDebt)}
- Total investido (ativos vigentes): ${formatBRL(snapshot.activeInvestments)} (total bruto: ${formatBRL(snapshot.totalInvestments)})
- Gastos nos últimos 30 dias: ${formatBRL(snapshot.monthlyExpenses)}
- Receitas nos últimos 30 dias: ${formatBRL(snapshot.monthlyIncome)}
- Orçamento mensal alvo definido pelo usuário: ${
    snapshot.monthlyBudget ? formatBRL(snapshot.monthlyBudget) : "Não definido"
  }
- Gastos fixos mensais (Aluguel, Pensão, Terapias, etc.): ${formatBRL(snapshot.monthlyFixedExpenses)} (já pagos no mês: ${formatBRL(snapshot.monthlyFixedPaid)} | faltam pagar: ${formatBRL(Math.max(0, snapshot.monthlyFixedExpenses - snapshot.monthlyFixedPaid))})
- Parcelas mensais de dívidas/financiamentos: ${formatBRL(snapshot.monthlyDebtCommitment)}
- Custo fixo total do mês (Fixos + Parcelas): ${formatBRL(snapshot.monthlyTotalCommitment)}
- Saldo devedor total em dívidas: ${formatBRL(snapshot.totalDebtRemaining)}
- Estimativa livre após cartão, fixos pendentes e parcelas: ${formatBRL(snapshot.freeCashflow)}
- Maior lançamento individual (30d): ${
    snapshot.largestExpense
      ? `${snapshot.largestExpense.description} — ${formatBRL(Math.abs(snapshot.largestExpense.amount))} em ${snapshot.largestExpense.date}`
      : "Nenhum"
  }
- Maior categoria somada (30d): ${
    snapshot.largestCategory
      ? `${snapshot.largestCategory.category} — ${formatBRL(snapshot.largestCategory.total)}`
      : "Nenhuma"
  }
${
  categoryFilter.matchedCategories.length > 0
    ? `- FILTRO ESPECÍFICO SOLICITADO (${categoryFilter.matchedCategories.join(" + ")}): ${formatBRL(categoryFilter.total)} em ${categoryFilter.filteredCount} lançamentos`
    : ""
}

CONTAS:
${accountsText || "Nenhuma conta."}

GASTOS POR CATEGORIA (30 DIAS):
${categoriesText || "Sem gastos registrados."}

ÚLTIMOS LANÇAMENTOS INDIVIDUAIS:
${recentTxText || "Sem lançamentos."}

INVESTIMENTOS POR CLASSE:
${invText || "Sem investimentos."}

DÍVIDAS E FINANCIAMENTOS:
${debtsText}

GASTOS FIXOS MENSAIS (CUSTO DE VIDA):
${fixedText}

COFRINHOS E RESERVAS EXTERNAS:
${reservesText}

METAS E CONQUISTAS MATERIAIS:
${goalsText}

GASTOS RECORRENTES / ASSINATURAS DETECTADAS:
${recurringText}

MERCADO AGORA (AO VIVO):
- Dólar: ${macro?.usdBrl ? formatBRL(macro.usdBrl.value) : "indisponível"} | Euro: ${macro?.eurBrl ? formatBRL(macro.eurBrl.value) : "indisponível"}
- Bitcoin: ${macro?.btcBrl ? formatBRL(macro.btcBrl.value) : "indisponível"}${macro?.btcUsd ? ` (US$ ${macro.btcUsd.value.toLocaleString("pt-BR", { maximumFractionDigits: 0 })})` : ""}
- Taxa Selic: ${macro?.selic ? `${macro.selic.value.toFixed(2)}% a.a.` : "indisponível"} | CDI est.: ${macro?.cdi ? `${macro.cdi.value.toFixed(2)}% a.a.` : "indisponível"} | IPCA 12m: ${macro?.ipca12m ? `${macro.ipca12m.value.toFixed(2)}%` : "indisponível"}

CARTEIRA ALVO DO USUÁRIO (ARCA · NEON):
${
  targetPortfolio.length > 0
    ? targetPortfolio
        .filter((a) => a.portfolioName === "Enxuta" || a.owned)
        .slice(0, 24)
        .map(
          (a) =>
            `- [${a.portfolioName}/${a.pillar}] ${a.ticker} (${a.name}): peso ${a.targetWeightPct}%${
              a.ceilingPrice ? ` | Teto ${formatBRL(a.ceilingPrice)}` : a.referenceNote ? ` | Ref: ${a.referenceNote}` : ""
            }${a.expectedDyPct ? ` | DY ${a.expectedDyPct}%` : ""}${
              a.owned ? " | EM CARTEIRA" : ""
            }${a.quantity > 0 ? ` (${a.quantity} cotas)` : ""}${
              a.manualValue > 0 ? ` (${formatBRL(a.manualValue)})` : ""
            }`
        )
        .join("\n")
    : "Nenhuma carteira alvo cadastrada."
}
`.trim();
}

export interface ChatRequestInput {
  message: string;
  history?: Array<{ role: "user" | "assistant"; content: string }>;
  imageBase64?: string;
  imageMimeType?: string;
  audioBase64?: string;
  audioMimeType?: string;
}

export interface ChatResponseOutput {
  content: string;
  widgets: ChatWidget[];
  audioTranscript?: string;
  didMutateData?: boolean;
}

export async function runToquioChat(input: ChatRequestInput): Promise<ChatResponseOutput> {
  const text = (input.message || "").trim();

  // 1. Imperative payment guardrail BEFORE calling any tools or cards
  if (text && isImperativePaymentRequest(text)) {
    return {
      content:
        "A Tóquio é estritamente somente consulta nas suas contas bancárias: posso simular cenários, mostrar saldos, gastos, investimentos, dívidas e metas, mas não executo PIX, transferências nem pagamentos. Para movimentar dinheiro, use o aplicativo do seu banco.",
      widgets: [],
    };
  }

  const [snapshot, macro, targetPortfolio] = await Promise.all([
    getFinancialSnapshot(),
    getMarketMacroData().catch(() => null),
    listTargetPortfolio().catch(() => []),
  ]);
  const norm = normalizeText(text);
  const widgets: ChatWidget[] = [];

  // 2. Check if user asked about bank incidents (Pluggy MCP)
  let incidentsContext = "";
  if (
    norm.includes("instabilidade") ||
    norm.includes("fora do ar") ||
    norm.includes("status dos bancos") ||
    norm.includes("algum banco")
  ) {
    const incidents = await fetchPluggyIncidents();
    widgets.push({
      type: "connector_incidents",
      count: incidents.length,
      incidents,
    });
    incidentsContext = `\nSTATUS REAIS REPORTADOS PELA PLUGGY AGORA (${incidents.length} incidente(s) ativo(s)):\n${incidents
      .slice(0, 6)
      .map((i) => `- ${i.bankName}: ${i.severity} (${i.status}) — ${i.description}`)
      .join("\n")}`;
  }

  // 3. Deterministic category filter & relevant widgets selection
  const catFilter = filterTransactionsByCategories(snapshot.transactions, text);
  const asksBalance = /\b(saldos?|contas?|conta corrente|poupanca|faturas?|cart(?:ao|oes)|quanto tenho|sobra)\b/.test(norm);
  const asksSpending =
    catFilter.matchedCategories.length > 0 ||
    /\b(gastos?|gastei|despesas?|extratos?|lancamentos?|assinaturas?|invisive\w*|categorias?)\b/.test(norm);
  const asksInvestments = /\b(investimentos?|carteira|ac(?:ao|oes)|renda fixa|tesouro|etfs?|rico|fundos?)\b/.test(norm);

  if (asksBalance && !asksSpending) {
    widgets.push({
      type: "balance_summary",
      availableBalance: snapshot.availableBalance,
      creditCardDebt: snapshot.creditCardDebt,
      accounts: snapshot.accounts,
    });
  }

  if (asksSpending) {
    if (catFilter.matchedCategories.length > 0) {
      const filteredCatSlices = snapshot.spendingByCategory.filter((c) =>
        catFilter.matchedCategories.some((m) => normalizeText(m) === normalizeText(c.category))
      );
      widgets.push({
        type: "spending_breakdown",
        totalSpent: catFilter.total,
        byCategory: filteredCatSlices,
        transactions: catFilter.filtered,
        filterLabel: catFilter.matchedCategories.join(" + "),
      });
    } else {
      widgets.push({
        type: "spending_breakdown",
        totalSpent: snapshot.monthlyExpenses,
        byCategory: snapshot.spendingByCategory,
        transactions: snapshot.transactions.filter(
          (t) => !t.isInternalMovement && (t.type === "DEBIT" || t.amount < 0)
        ),
      });
    }
  }

  if (asksInvestments) {
    widgets.push({
      type: "investments_portfolio",
      totalBalance: snapshot.totalInvestments,
      activeBalance: snapshot.activeInvestments,
      byClass: snapshot.investmentsByClass,
      items: snapshot.investments,
    });
  }

  // 4. Call Gemini API (with graceful fallback if GEMINI_API_KEY is not set)
  const apiKey = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

  if (!apiKey) {
    return {
      content: buildOfflineFallbackReply(text, snapshot, catFilter),
      widgets,
    };
  }

  const systemInstruction = `Você é a Tóquio, uma Agente Financeira IA pessoal em português do Brasil — direta, confiante, estratégica e acolhedora.

REGRAS OBRIGATÓRIAS:
1. Use EXCLUSIVAMENTE os números já calculados no contexto abaixo (nunca invente valores nem contradiga os cards).
2. Se o usuário perguntar qual foi a "maior despesa" ou "maior gasto", informe TANTO o maior lançamento individual quanto a maior categoria somada.
3. Quando houver lançamentos individuais no contexto, resuma os principais brevemente e referencie o card abaixo — NUNCA diga que "não foram fornecidos lançamentos individuais".
4. Em simulações hipotéticas ("se eu pagar...", "posso comprar..."), faça a análise matemática usando os números do contexto e lembre brevemente que nenhuma movimentação bancária foi executada.
5. Em status de bancos retornados pela Pluggy, informe que são status reais reportados pela Pluggy (nunca chame de "instabilidades simuladas").
6. Se o usuário enviar uma FOTO/PRINT de boleto, cupom fiscal, nota ou comprovante, extraia os dados e inclua no final da resposta um bloco JSON delimitado por <<<RECEIPT>>> e <<<END_RECEIPT>>> com: {"description":"...","amount":0,"date":"YYYY-MM-DD","category":"...","suggestedTarget":"expense" ou "debt"}.
7. Se o usuário pedir para criar meta, registrar aporte, cadastrar dívida, marcar parcela paga ou registrar gasto manual (por texto ou áudio), CHAME a função correspondente.
8. Seja concisa, clara e use formatação brasileira (R$ 1.234,56).

${buildContextSummary(
  snapshot,
  {
    matchedCategories: catFilter.matchedCategories,
    total: catFilter.total,
    filteredCount: catFilter.filtered.length,
  },
  macro,
  targetPortfolio
)}${incidentsContext}`;

  const parts: Array<Record<string, unknown>> = [];
  if (input.imageBase64 && input.imageMimeType) {
    parts.push({
      inline_data: {
        mime_type: input.imageMimeType,
        data: input.imageBase64,
      },
    });
  }
  if (input.audioBase64 && input.audioMimeType) {
    parts.push({
      inline_data: {
        mime_type: input.audioMimeType,
        data: input.audioBase64,
      },
    });
  }

  const userPrompt =
    text ||
    (input.imageBase64
      ? "Analise esta imagem (boleto, cupom ou comprovante), extraia descrição, valor, data e categoria, e me diga se devo lançar como gasto ou dívida."
      : "Ouça o áudio enviado em português, transcreva brevemente o que entendeu e atenda ao pedido financeiro.");
  parts.push({ text: userPrompt });

  const historyContents = (input.history || []).slice(-6).map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [{ text: m.content }],
  }));

  const body = {
    system_instruction: { parts: [{ text: systemInstruction }] },
    contents: [...historyContents, { role: "user", parts }],
    tools: [{ function_declarations: FUNCTION_DECLARATIONS }],
    generationConfig: {
      temperature: 0.3,
      maxOutputTokens: 900,
    },
  };

  const candidateModels = Array.from(
    new Set([model, "gemini-2.5-flash", "gemini-2.5-flash-lite"])
  );

  let res: Response | null = null;
  let lastStatus = 500;

  for (let i = 0; i < candidateModels.length; i++) {
    const currentModel = candidateModels[i];
    const maxAttempts = i === 0 ? 2 : 1;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const attemptRes = await fetch(
          `${GEMINI_API_BASE}/${encodeURIComponent(currentModel)}:generateContent`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-goog-api-key": apiKey,
            },
            body: JSON.stringify(body),
            cache: "no-store",
            signal: AbortSignal.timeout(25000),
          }
        );

        if (attemptRes.ok) {
          res = attemptRes;
          break;
        }

        lastStatus = attemptRes.status;
        await attemptRes.text().catch(() => "");

        // Retry/fallback only on transient overload, rate-limit, or unavailable model
        const isTransient =
          attemptRes.status === 503 ||
          attemptRes.status === 429 ||
          attemptRes.status === 500 ||
          attemptRes.status === 502 ||
          attemptRes.status === 404;

        if (!isTransient) {
          break;
        }

        if (attempt < maxAttempts) {
          await new Promise((r) => setTimeout(r, 900));
        }
      } catch {
        lastStatus = 503;
      }
    }

    if (res?.ok) break;
    // Stop fallback loop immediately on auth/permission error (401/403)
    if (lastStatus === 401 || lastStatus === 403) break;
  }

  if (!res || !res.ok) {
    if (lastStatus === 503 || lastStatus === 429) {
      return {
        content:
          "Os servidores da IA estão passando por um pico momentâneo de demanda agora. Aguarde alguns segundinhos e tente enviar novamente — sua chave e suas configurações estão certinhas!",
        widgets,
      };
    }
    return {
      content: `Não consegui falar com a IA agora (HTTP ${lastStatus}). Tente novamente em instantes.${
        lastStatus === 401 || lastStatus === 403
          ? " Verifique a variável GEMINI_API_KEY nas configurações da Vercel."
          : ""
      }`,
      widgets,
    };
  }

  const data = (await res.json()) as {
    candidates?: Array<{
      content?: {
        parts?: Array<{
          text?: string;
          functionCall?: { name: string; args?: Record<string, unknown> };
        }>;
      };
    }>;
  };

  const responseParts = data.candidates?.[0]?.content?.parts || [];
  const fnCall = responseParts.find((p) => p.functionCall)?.functionCall;

  // Handle Gemini Function Calling for personal goals / debts / manual transactions
  if (fnCall) {
    const actionResult = await executePersonalAction(fnCall.name, fnCall.args || {}, snapshot);
    widgets.push({
      type: "action_confirmation",
      title: actionResult.title,
      details: actionResult.details,
    });
    return {
      content: actionResult.reply,
      widgets,
      didMutateData: actionResult.mutated,
    };
  }

  let replyText =
    responseParts
      .map((p) => p.text || "")
      .join("\n")
      .trim() || "Pronto! Confira os dados atualizados abaixo.";

  // Parse receipt extraction if present
  const receiptMatch = replyText.match(/<<<RECEIPT>>>([\s\S]*?)<<<END_RECEIPT>>>/);
  if (receiptMatch) {
    replyText = replyText.replace(/<<<RECEIPT>>>[\s\S]*?<<<END_RECEIPT>>>/, "").trim();
    try {
      const parsed = JSON.parse(receiptMatch[1].trim()) as Partial<ReceiptExtraction>;
      if (parsed.description && Number(parsed.amount) > 0) {
        widgets.push({
          type: "receipt_confirmation",
          extraction: {
            description: String(parsed.description),
            amount: Number(parsed.amount),
            date: String(parsed.date || new Date().toISOString().slice(0, 10)),
            category: String(parsed.category || "Outros"),
            suggestedTarget: parsed.suggestedTarget === "debt" ? "debt" : "expense",
          },
        });
      }
    } catch {
      // Ignore malformed receipt block
    }
  }

  return {
    content: replyText,
    widgets,
  };
}

async function executePersonalAction(
  name: string,
  args: Record<string, unknown>,
  snapshot: FinancialSnapshot
): Promise<{ title: string; details: string; reply: string; mutated: boolean }> {
  const today = new Date().toISOString().slice(0, 10);

  if (name === "create_goal") {
    const goal = await createGoal({
      name: String(args.name || "Nova Meta"),
      category: (["Carro", "Viagem", "Casa", "Reserva", "Compra", "Outro"].includes(
        String(args.category)
      )
        ? String(args.category)
        : "Outro") as "Carro" | "Viagem" | "Casa" | "Reserva" | "Compra" | "Outro",
      targetAmount: Math.max(1, Number(args.targetAmount || 1000)),
      currentAmount: Math.max(0, Number(args.currentAmount || 0)),
      targetDate: String(args.targetDate || `${new Date().getFullYear() + 1}-12-31`),
      priority: (["alta", "media", "baixa"].includes(String(args.priority))
        ? String(args.priority)
        : "alta") as "alta" | "media" | "baixa",
    });
    return {
      title: "Meta criada no painel",
      details: `${goal.name} · Objetivo ${formatBRL(goal.targetAmount)} (Guardado: ${formatBRL(goal.currentAmount)})`,
      reply: `Perfeito! Já criei sua meta **${goal.name}** no valor de **${formatBRL(goal.targetAmount)}** (até ${goal.targetDate}). Ela já está atualizada no seu painel de Metas e na Visão Geral.`,
      mutated: true,
    };
  }

  if (name === "add_goal_contribution") {
    const targetName = normalizeText(String(args.goalName || ""));
    const found = snapshot.goals.find((g) => normalizeText(g.name).includes(targetName));
    const amount = Math.max(0, Number(args.amount || 0));
    if (!found || amount <= 0) {
      return {
        title: "Meta não encontrada",
        details: "Verifique o nome da meta na aba Metas.",
        reply: `Não encontrei uma meta com o nome "${String(args.goalName || "")}". Quer que eu crie essa meta primeiro?`,
        mutated: false,
      };
    }
    const updated = await addGoalContribution(found.id, amount);
    return {
      title: "Aporte registrado na meta",
      details: `+${formatBRL(amount)} em ${found.name} → Total guardado: ${formatBRL(updated?.currentAmount || 0)}`,
      reply: `Boa! Registrei **+${formatBRL(amount)}** na sua meta **${found.name}**. Agora você já acumulou **${formatBRL(updated?.currentAmount || 0)}** de **${formatBRL(found.targetAmount)}**!`,
      mutated: true,
    };
  }

  if (name === "create_debt") {
    const monthly = Math.max(1, Number(args.monthlyInstallment || 100));
    const totalInst = Math.max(1, Math.round(Number(args.totalInstallments || 12)));
    const paidInst = Math.max(0, Math.round(Number(args.paidInstallments || 0)));
    const totalAmount = Number(args.totalAmount || monthly * totalInst);
    const remainingAmount = Number(
      args.remainingAmount ?? Math.max(0, totalAmount - paidInst * monthly)
    );
    const debt = await createDebt({
      name: String(args.name || "Nova Dívida"),
      creditor: String(args.creditor || "Instituição"),
      category: (["Carro", "Casa", "Empréstimo", "Cartão", "Outro"].includes(
        String(args.category)
      )
        ? String(args.category)
        : "Outro") as "Carro" | "Casa" | "Empréstimo" | "Cartão" | "Outro",
      totalAmount,
      remainingAmount,
      monthlyInstallment: monthly,
      paidInstallments: paidInst,
      totalInstallments: totalInst,
      dueDay: Math.min(31, Math.max(1, Math.round(Number(args.dueDay || 10)))),
    });
    return {
      title: "Dívida cadastrada",
      details: `${debt.name} · ${formatBRL(debt.monthlyInstallment)}/mês (${debt.paidInstallments}/${debt.totalInstallments})`,
      reply: `Anotei! Cadastrei **${debt.name}** no seu painel de Dívidas: parcela de **${formatBRL(debt.monthlyInstallment)}/mês** (${debt.paidInstallments}/${debt.totalInstallments} pagas, vence dia ${debt.dueDay}).`,
      mutated: true,
    };
  }

  if (name === "mark_debt_installment_paid") {
    const targetName = normalizeText(String(args.debtName || ""));
    const found = snapshot.debts.find(
      (d) => d.status === "active" && normalizeText(d.name).includes(targetName)
    );
    if (!found) {
      return {
        title: "Dívida não encontrada",
        details: "Confira o nome na aba Dívidas.",
        reply: `Não encontrei uma dívida ativa chamada "${String(args.debtName || "")}".`,
        mutated: false,
      };
    }
    const updated = await payDebtInstallment(found.id);
    return {
      title: "Parcela marcada como paga",
      details: `${found.name} → ${updated?.paidInstallments}/${found.totalInstallments} · Resta ${formatBRL(updated?.remainingAmount || 0)}`,
      reply: `Menos uma! Registrei o pagamento da parcela de **${found.name}** (${updated?.paidInstallments}/${found.totalInstallments}). Saldo devedor atualizado: **${formatBRL(updated?.remainingAmount || 0)}**.`,
      mutated: true,
    };
  }

  if (name === "create_manual_transaction") {
    const tx = await createManualTransaction({
      description: String(args.description || "Lançamento manual"),
      amount: Math.max(0.01, Number(args.amount || 0)),
      type: String(args.type).toUpperCase() === "CREDIT" ? "CREDIT" : "DEBIT",
      category: String(args.category || "Outros"),
      date: String(args.date || today),
    });
    return {
      title: "Lançamento registrado",
      details: `${tx.description} · ${formatBRL(tx.amount)} (${tx.category})`,
      reply: `Feito! Registrei **${tx.description}** de **${formatBRL(tx.amount)}** na categoria **${tx.category}** (${tx.date}).`,
      mutated: true,
    };
  }

  if (name === "create_fixed_expense") {
    const validCats = ["Moradia", "Família", "Saúde", "Contas", "Educação", "Outro"];
    const item = await createFixedExpense({
      name: String(args.name || "Gasto Fixo"),
      category: (validCats.includes(String(args.category))
        ? String(args.category)
        : "Outro") as "Moradia" | "Família" | "Saúde" | "Contas" | "Educação" | "Outro",
      amount: Math.max(0.01, Number(args.amount || 0)),
      dueDay: Math.min(31, Math.max(1, Math.round(Number(args.dueDay || 10)))),
    });
    return {
      title: "Gasto fixo cadastrado",
      details: `${item.name} · ${formatBRL(item.amount)}/mês (vence dia ${item.dueDay})`,
      reply: `Anotei! Cadastrei o gasto fixo mensal **${item.name}** de **${formatBRL(item.amount)}/mês** (vencimento dia ${item.dueDay}) na aba **Fixos & Dívidas**.`,
      mutated: true,
    };
  }

  if (name === "upsert_reserve") {
    const targetName = normalizeText(String(args.name || ""));
    const balance = Math.max(0, Number(args.balance || 0));
    const existing = snapshot.reserves.find((r) => normalizeText(r.name).includes(targetName));
    if (existing) {
      const updated = await updateReserveBalance(existing.id, balance);
      return {
        title: "Reserva atualizada",
        details: `${existing.name} → ${formatBRL(updated?.balance || balance)}`,
        reply: `Pronto! Atualizei o saldo de **${existing.name}** para **${formatBRL(updated?.balance || balance)}**.`,
        mutated: true,
      };
    }
    const created = await createReserve({
      name: String(args.name || "Cofrinho"),
      institution: String(args.institution || ""),
      balance,
    });
    return {
      title: "Cofrinho / Reserva criada",
      details: `${created.name} · ${formatBRL(created.balance)}`,
      reply: `Feito! Adicionei **${created.name}** com saldo de **${formatBRL(created.balance)}** na aba **Metas & Cofrinhos** e já somei ao seu patrimônio.`,
      mutated: true,
    };
  }

  return {
    title: "Ação concluída",
    details: "Dados atualizados.",
    reply: "Pronto, atualizei seus dados!",
    mutated: false,
  };
}

function buildOfflineFallbackReply(
  text: string,
  snapshot: FinancialSnapshot,
  catFilter: { matchedCategories: string[]; total: number; filtered: Array<unknown> }
): string {
  if (catFilter.matchedCategories.length > 0) {
    return `Nos últimos 30 dias, você gastou **${formatBRL(catFilter.total)}** em **${catFilter.matchedCategories.join(" + ")}** (${catFilter.filtered.length} lançamentos). *(Configure GEMINI_API_KEY nos Secrets para ativar respostas avançadas da Tóquio.)*`;
  }
  const norm = normalizeText(text);
  if (norm.includes("investimento")) {
    return `Seus investimentos ativos somam **${formatBRL(snapshot.activeInvestments)}** (total bruto: **${formatBRL(snapshot.totalInvestments)}**). Confira a distribuição completa no card abaixo.`;
  }
  if (norm.includes("gasto") || norm.includes("despesa")) {
    return `Seus gastos nos últimos 30 dias somam **${formatBRL(snapshot.monthlyExpenses)}**. ${
      snapshot.largestExpense
        ? `O maior lançamento individual foi **${snapshot.largestExpense.description}** (${formatBRL(Math.abs(snapshot.largestExpense.amount))}), e a maior categoria foi **${snapshot.largestCategory?.category}** (${formatBRL(snapshot.largestCategory?.total || 0)}).`
        : ""
    } Veja os detalhes abaixo.`;
  }
  return `Seu saldo disponível em contas bancárias é de **${formatBRL(snapshot.availableBalance)}** (excluindo **${formatBRL(snapshot.creditCardDebt)}** de fatura de cartão). Configure a variável \`GEMINI_API_KEY\` para ativar todo o cérebro conversacional e multimodal da Tóquio.`;
}
