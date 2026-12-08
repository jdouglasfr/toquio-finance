export function formatBRL(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(safe);
}

export function formatPercent(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return `${safe.toFixed(1).replace(".", ",")}%`;
}

export function formatDateBR(dateStr: string): string {
  if (!dateStr) return "-";
  const d = new Date(dateStr.includes("T") ? dateStr : `${dateStr}T12:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return new Intl.DateTimeFormat("pt-BR").format(d);
}

export function normalizeText(str: string): string {
  return (str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

const INVESTMENT_TYPE_MAP: Record<string, string> = {
  FIXED_INCOME: "Renda Fixa",
  MUTUAL_FUND: "Fundos",
  EQUITY: "Ações",
  STOCK: "Ações",
  STOCKS: "Ações",
  ETF: "ETF",
  TREASURY: "Tesouro",
  MULTIMARKET_FUND: "Multimercado",
  PENSION: "Previdência",
  SECURITY: "Previdência",
  COE: "COE",
  REAL_ESTATE_FUND: "Fundos Imobiliários",
  CDB: "CDB",
  LCI: "LCI",
  LCA: "LCA",
  CRI: "CRI",
  CRA: "CRA",
  DEBENTURE: "Debêntures",
};

export function translateInvestmentType(raw?: string): string {
  if (!raw) return "Outros";
  const key = raw.toUpperCase().trim();
  return INVESTMENT_TYPE_MAP[key] || raw;
}

export function translateInvestmentStatus(raw?: string): string {
  const key = (raw || "").toUpperCase();
  if (key === "TOTAL_WITHDRAWAL" || key === "WITHDRAWN" || key === "REDEEMED") {
    return "Resgatado";
  }
  return "Ativo";
}

const CATEGORY_MAP: Record<string, string> = {
  "food and drink": "Alimentação",
  "eating out": "Alimentação",
  restaurants: "Alimentação",
  groceries: "Mercado",
  supermarket: "Mercado",
  housing: "Moradia",
  rent: "Moradia",
  utilities: "Contas Fixas",
  subscriptions: "Assinaturas",
  digital: "Assinaturas",
  transport: "Transporte",
  transportation: "Transporte",
  taxi: "Transporte",
  shopping: "Compras",
  "online shopping": "Compras",
  entertainment: "Lazer",
  leisure: "Lazer",
  health: "Saúde",
  healthcare: "Saúde",
  pharmacy: "Saúde",
  education: "Educação",
  transfers: "Transferências",
  transfer: "Transferências",
  "transfer - pix": "Pix",
  "same person transfer": "Transf. Própria",
  "same person transfer - cash": "Transf. Própria",
  "same person transfer - pix": "Transf. Própria",
  "bank slip": "Boletos",
  telecommunications: "Internet/Tel",
  "gas stations": "Combustível",
  "digital services": "Serviços Digitais",
  automotive: "Automotivo",
  "proceeds interests and dividends": "Rendimentos",
  salary: "Salário",
  income: "Receitas",
  investments: "Investimentos",
  "credit card payment": "Fatura Cartão",
  services: "Serviços",
  "office supplies": "Papelaria / Escritório",
  clothing: "Vestuário",
  "taxi and ride-hailing": "Uber / Transporte",
  "vehicle maintenance": "Manutenção Veicular",
  electricity: "Energia Elétrica",
  electronics: "Eletrônicos",
  water: "Água / Saneamento",
  internet: "Internet",
  insurance: "Seguros",
  taxes: "Impostos / Taxas",
  pets: "Pets",
  sports: "Esportes",
  travel: "Viagens",
  lodging: "Hospedagem",
  parking: "Estacionamento",
  tolls: "Pedágio",
  software: "Software / Apps",
  streaming: "Streaming",
  "personal care": "Cuidados Pessoais",
  beauty: "Beleza",
  "home improvement": "Casa / Reforma",
  furniture: "Móveis",
  bookstore: "Livraria",
  cinema: "Cinema",
  delivery: "Delivery",
  bakery: "Padaria",
  donations: "Doações",
};

export function translateCategory(raw?: string): string {
  if (!raw) return "Outros";
  const norm = normalizeText(raw);
  if (CATEGORY_MAP[norm]) return CATEGORY_MAP[norm];
  if (norm.includes("same person")) return "Transf. Própria";
  if (norm.includes("pix")) return "Pix";
  if (norm.includes("transfer")) return "Transferências";
  if (norm.includes("credit card")) return "Fatura Cartão";
  if (norm.includes("boleto") || norm.includes("bank slip")) return "Boletos";
  if (norm.includes("supermarket") || norm.includes("grocer")) return "Mercado";
  if (norm.includes("restaurant") || norm.includes("food")) return "Alimentação";
  if (norm.includes("gas station") || norm.includes("fuel")) return "Combustível";
  if (norm.includes("digital service")) return "Serviços Digitais";
  if (norm.includes("automotive") || norm.includes("vehicle")) return "Manutenção Veicular";
  if (norm.includes("taxi") || norm.includes("ride-hailing")) return "Uber / Transporte";
  if (norm.includes("office")) return "Papelaria / Escritório";
  if (norm.includes("cloth") || norm.includes("apparel")) return "Vestuário";
  if (norm.includes("electric")) return "Energia Elétrica";
  if (norm.includes("electronic")) return "Eletrônicos";
  if (norm.includes("dividend") || norm.includes("interest")) return "Rendimentos";
  return raw;
}

export function translateIncidentStatus(raw?: string): string {
  const norm = normalizeText(raw || "");
  if (norm.includes("maintenance")) return "Manutenção";
  if (norm.includes("major") || norm.includes("outage")) return "Fora do ar";
  if (norm.includes("degraded")) return "Degradado";
  if (norm.includes("partial")) return "Parcial";
  if (norm.includes("investigating")) return "Investigando";
  if (norm.includes("identified")) return "Identificado";
  if (norm.includes("monitoring")) return "Monitorando";
  if (norm.includes("resolved")) return "Resolvido";
  return raw || "Ativo";
}

export function calculateMonthlyNeeded(targetAmount: number, currentAmount: number, targetDate: string): {
  remaining: number;
  monthsLeft: number;
  monthlyNeeded: number;
} {
  const remaining = Math.max(0, targetAmount - currentAmount);
  const now = new Date();
  const target = new Date(`${targetDate}T12:00:00`);
  const diffMonths =
    (target.getFullYear() - now.getFullYear()) * 12 +
    (target.getMonth() - now.getMonth());
  const monthsLeft = Math.max(1, Number.isNaN(diffMonths) ? 12 : diffMonths);
  return {
    remaining,
    monthsLeft,
    monthlyNeeded: remaining / monthsLeft,
  };
}
