<div align="center">
  <img src="./public/avatar-toquio.jpg" alt="Tóquio — Agente Financeira IA" width="128" style="border-radius: 50%;" />
  <h1>Tóquio — Agente Financeira IA</h1>
  <p>
    <strong>Assistente financeira pessoal full-stack com Open Finance real (Meu Pluggy), Gemini API Multimodal (texto, foto e áudio), Function Calling, Neon Postgres e PWA instalável.</strong>
  </p>
  <p>
    <img src="https://img.shields.io/badge/Next.js-15-000000?style=flat-square&logo=nextdotjs" alt="Next.js 15" />
    <img src="https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS" />
    <img src="https://img.shields.io/badge/Gemini_API-Multimodal-4285F4?style=flat-square&logo=google" alt="Gemini API" />
    <img src="https://img.shields.io/badge/Pluggy-Open_Finance_v2-10B981?style=flat-square" alt="Pluggy Open Finance" />
    <img src="https://img.shields.io/badge/Neon-Serverless_Postgres-2DD4BF?style=flat-square&logo=postgresql&logoColor=white" alt="Neon Postgres" />
  </p>
</div>

---

## Sobre o Projeto

A **Tóquio** é uma aplicação web progressiva (**PWA**) de finanças pessoais construída para unir **dados bancários reais via Open Finance** com **inteligência artificial generativa e controle ativo de orçamento, gastos fixos, dívidas e metas**.

Diferente de assistentes puramente simulados ou dependentes de planilhas manuais, a Tóquio executa **cálculos financeiros determinísticos no back-end** (evitando alucinações numéricas de LLMs), filtra automaticamente movimentações internas (como transferências entre contas próprias, cofrinhos e pagamentos de fatura) e permite gerenciar metas, reservas e contas fixas **conversando por texto, áudio ou foto de boletos/cupons**.

> **Nota de privacidade:** por ser uma instância de uso pessoal conectada a contas bancárias reais via Open Finance, a URL privada de produção e as credenciais não são expostas neste repositório público. Todo o código é reproduzível com suas próprias chaves usando `.env.example`.

---

## Funcionalidades Principais

### 1. Visão Geral (Dashboard Dark Fintech & Light Mode)
- **Saldo Disponível & Fluxo Livre:** separa contas bancárias de faturas de cartão de crédito e soma cofrinhos/reservas externas cadastradas.
- **Uso do Orçamento Mensal:** anel progressivo baseado no orçamento mensal alvo definido pelo usuário.
- **Evolução Mensal (6 meses)** e **Gastos por Categoria (30 dias):** gráficos responsivos (`Recharts`) com tooltips de alto contraste em Dark e Light Mode.
- **Compromissos Fixos do Mês:** card clicável consolidando contas fixas mensais + parcelas de financiamentos/dívidas.
- **Sino de Próximos Vencimentos (7 dias):** alerta automático de contas fixas pendentes e parcelas próximas do vencimento.

### 2. Chat Inteligente da Tóquio (Gemini API Multimodal + Function Calling)
- **Consultas com Cards Financeiros Inline:** renderiza *Resumo de Saldos*, *Gastos por Categoria* (com paginação `Ver todos`), *Carteira de Investimentos* e *Status Reais de Bancos* (`Pluggy MCP · check_incidents`), sem expor JSON ou logs de debug para o usuário.
- **Function Calling no Banco de Dados:** crie metas, registre aportes, cadastre gastos fixos, dívidas, cofrinhos ou lançamentos manuais apenas conversando no chat (ex.: *"Cria uma meta Trocar de carro de R$ 40.000 até dez/2027"*).
- **Visão Computacional (Boletos & Cupons):** envie fotos/prints de cupons fiscais ou boletos no chat para extração automática de descrição, valor, data e categoria com card de confirmação em 1 clique (*Salvar como Gasto* ou *Salvar em Dívidas*).
- **Comandos por Voz (Áudio Nativo):** grave comandos diretamente pelo microfone do navegador (`MediaRecorder`) enviados ao endpoint multimodal da Gemini API.
- **Guardrail de Segurança Inteligente:** bloqueia com **0 chamadas de ferramentas** qualquer pedido imperativo de movimentação financeira (PIX, transferências ou pagamentos), mas **permite simulações hipotéticas** (*"Quanto sobra se eu pagar a fatura do cartão?"*).

### 3. Gestão Financeira Completa
- **Gastos & Extrato:** integração com **Pluggy API v2** (`/v2/transactions` com paginação por cursor e `dateFrom`), tradução completa de categorias para PT-BR, **filtro inteligente de movimentações internas** (Cofrinho, Reservas, Transferências próprias e Fatura de cartão — com botão para alternar visibilidade) e **Lançamentos Manuais**.
- **Investimentos:** distribuição percentual real por classe traduzida (`Renda Fixa`, `ETF`, `Fundos`, `Ações`, `Tesouro`, `Previdência`), tabela ordenável (`↑`/`↓`) e separação entre ativos vigentes e resgatados.
- **Fixos & Dívidas:** gestão separada de **Gastos Fixos Mensais** (aluguel, pensão, terapias, contas — com marcação *"Pago ✓"* que reinicia automaticamente a cada virada de mês) e **Dívidas & Financiamentos** parcelados (com progresso de quitação e botão *"Pagar parcela"*).
- **Metas & Cofrinhos:** acompanhamento de **Cofrinhos & Reservas Externas** (saldos fora do Open Finance) e **Metas & Conquistas Materiais** com cálculo automático do aporte mensal necessário.
- **Configurações Avançadas:** defina seu orçamento mensal, dê **apelidos personalizados** às contas bancárias e **oculte cartões cancelados ou contas inativas** devolvidos pelo Open Finance.

### 4. Mercado Financeiro, Calculadora do Investidor & Carteira Alvo (ARCA)
- **Painel de Mercado & TradingView:** fita de cotações (*Ticker Tape*), gráfico interativo completo (`Advanced Chart`) sincronizado com Dark/Light Mode, resumo de mercado (*Índices, Ações BR, Cripto e Câmbio*) e **Watchlist pessoal** salva no Neon Postgres.
- **Termômetro Macro BR ao Vivo:** Dólar, Euro, Bitcoin (BRL/USD), Taxa Selic, CDI estimado e IPCA 12m puxados de APIs públicas gratuitas (Banco Central, Open ER API e CoinGecko/Binance) com cache de servidor e fallback automático.
- **Calculadora Profissional do Investidor:** dois modos (*Construir Patrimônio* e *Bater Meta*), gráfico de juros compostos (`Recharts`), tabela regressiva real do IR (22,5% → 15% e isenção para LCI/LCA/Poupança), switch de desconto da inflação (IPCA real), cálculo de **renda passiva mensal líquida** e **comparativo automático** entre Poupança, CDB 100% CDI, LCI/LCA 90% CDI e Tesouro IPCA+ 6%.
- **Carteira Alvo (ARCA · Privada no Neon):** gerenciamento completo (CRUD + Importar/Backup JSON) de múltiplas carteiras divididas nos 4 pilares (*Ações, FIIs, Renda Fixa e Exterior*), cotações ao vivo da B3 e Cripto, indicador automático de **preço-teto**, posição real (cotas/valor), projeção de dividendos, busca/ordenação e **rebalanceamento inteligente de aporte mensal** integrado ao Chat da Tóquio.

---

## Arquitetura do Sistema

```mermaid
flowchart LR
    U["Usuário (Desktop / PWA Celular)"] --> UI["Next.js 15 + React 19 + Tailwind + Recharts"]
    UI -->|"HTTPS + Cookie HttpOnly HMAC"| API["Next.js API Routes (Vercel Serverless)"]
    API -->|"POST /auth + GET /accounts, /v2/transactions, /v2/investments"| PLUGGY["Pluggy API (Meu Pluggy)"]
    API -->|"JSON-RPC Streamable HTTP (check_incidents)"| MCP["Pluggy MCP Server"]
    API -->|"x-goog-api-key + Retry/Fallback + Multimodal + Function Calling"| GEMINI["Google Gemini API"]
    API -->|"Taxas BCB + FX + B3/Crypto Quotes"| MKT["APIs Públicas de Mercado + TradingView"]
    API -->|"SQL Serverless (Singleton DDL)"| DB["Neon Postgres (ou JSON local em dev)"]
```

---

## Decisões de Engenharia & Segurança

| Área | Decisão Implementada |
| :--- | :--- |
| **Autenticação Privada** | Sessão protegida por senha pessoal (`TOQUIO_PASSWORD`) + cookie `HttpOnly`, `SameSite=Lax`, `Secure` (produção) assinado com **HMAC-SHA256** (`crypto.timingSafeEqual`). |
| **Proteção de Credenciais** | Todas as chaves (`PLUGGY_*`, `GEMINI_API_KEY`, `DATABASE_URL`, `TOQUIO_*`) existem **apenas no servidor** (Vercel Environment Variables marcadas como **Secret**), nunca no bundle do cliente. |
| **Zero Alucinação Numérica** | Somas, filtros de categoria (normalizados sem acento), maiores despesas, percentuais de carteira e fluxo livre são calculados em **TypeScript determinístico no back-end** antes de chegar ao LLM. |
| **Resiliência Serverless (Neon)** | Inicialização das tabelas Postgres via **Promise singleton** (`tablesInitPromise`), eliminando race conditions de DDL concorrente em cold-starts + retry automático no cliente. |
| **Integração Pluggy API v2** | Uso nativo de `/v2/transactions` com `dateFrom` e paginação por cursor `next` (evitando erro `HTTP 410 Gone` do endpoint v1 descontinuado). |
| **PWA Instalável** | `manifest.json` e metadados mobile configurados para instalação em tela cheia no Android e iOS sem depender de lojas de aplicativos. |

---

## Como Rodar Localmente

### Pré-requisitos
- Node.js 20+
- *(Opcional)* Conta gratuita no [Meu Pluggy](https://meu.pluggy.ai) + [Dashboard Pluggy](https://dashboard.pluggy.ai) para Open Finance pessoal (sem chaves, o app roda automaticamente em **Modo Demonstração**)
- *(Opcional)* Chave gratuita da **Gemini API** no [Google AI Studio](https://aistudio.google.com/apikey)

### Passo a passo

```bash
# 1. Clone o repositório
git clone https://github.com/jdouglasfr/toquio-finance.git
cd toquio-finance

# 2. Instale as dependências
npm install

# 3. Crie seu arquivo de ambiente local (nunca faça commit deste arquivo!)
cp .env.example .env.local

# 4. Inicie o servidor de desenvolvimento
npm run dev
```

Abra [http://localhost:3000](http://localhost:3000) no navegador.

---

## Variáveis de Ambiente (`.env.example`)

Configure estas variáveis no `.env.local` (desenvolvimento) ou como **Secrets** na Vercel (produção):

```env
# Senha privada de acesso e segredo de assinatura de sessão
TOQUIO_PASSWORD=sua-senha-forte
TOQUIO_SESSION_SECRET=um-segredo-longo-e-aleatorio

# Pluggy (Meu Pluggy - Uso Pessoal)
PLUGGY_CLIENT_ID=seu-client-id
PLUGGY_CLIENT_SECRET=seu-client-secret
PLUGGY_ITEM_IDS=Banco 1:item-id-1,Corretora 2:item-id-2

# Gemini API (Google AI Studio)
GEMINI_API_KEY=sua-chave-gemini
GEMINI_MODEL=gemini-3.5-flash-lite

# Banco Postgres na nuvem (Neon / Vercel Storage)
# Se vazio localmente, persiste em .data/toquio-store.json (gitignored)
DATABASE_URL=

# Opcional: palavras extras para filtrar transferências próprias (separadas por vírgula)
OWNER_SELF_TRANSFER_KEYWORDS=
```

---

## Estrutura do Projeto

```text
toquio-app/
├── public/
│   ├── avatar-toquio.jpg       # Avatar HD e ícone do PWA
│   └── manifest.json           # Manifesto PWA instalável
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   ├── accounts/       # Ocultar contas canceladas e apelidos personalizados
│   │   │   ├── auth/           # Login/Logout com cookie HttpOnly HMAC
│   │   │   ├── chat/           # Orquestrador Gemini Multimodal + Function Calling
│   │   │   ├── debts/          # CRUD de dívidas e parcelas
│   │   │   ├── fixed-expenses/ # CRUD de gastos fixos mensais + reset mensal
│   │   │   ├── goals/          # CRUD de metas e aportes
│   │   │   ├── manual-transactions/ # Lançamentos manuais
│   │   │   ├── overview/       # Snapshot financeiro consolidado
│   │   │   ├── reserves/       # Cofrinhos e reservas externas
│   │   │   └── settings/       # Orçamento mensal alvo
│   │   ├── globals.css         # Tokens Dark Fintech & Light Mode
│   │   ├── layout.tsx          # Layout raiz + metadados PWA
│   │   └── page.tsx            # Gate de autenticação privada
│   ├── components/
│   │   ├── ChatTab.tsx         # Chat limpo, multimodal (foto/áudio) e cards inline
│   │   ├── DebtsTab.tsx        # Aba Fixos & Dívidas
│   │   ├── ExpensesTab.tsx     # Aba Gastos & Extrato + filtro mov. internas
│   │   ├── GoalsTab.tsx        # Aba Metas & Cofrinhos
│   │   ├── InvestmentsTab.tsx  # Aba Investimentos (rosca + tabela ordenável)
│   │   ├── LoginView.tsx       # Tela de acesso privado
│   │   ├── OverviewTab.tsx     # Dashboard Visão Geral
│   │   ├── SettingsTab.tsx     # Orçamento, apelidos, contas ocultas e segurança
│   │   └── ToquioApp.tsx       # Shell principal, navegação responsiva e alertas
│   └── lib/
│       ├── auth.ts             # Assinatura e verificação HMAC-SHA256
│       ├── format.ts           # Formatação BRL, normalização e traduções PT-BR
│       ├── gemini.ts           # Gemini API, Guardrails e Function Calling
│       ├── pluggy.ts           # Pluggy API v2, Pluggy MCP e motor determinístico
│       ├── storage.ts          # Persistência dual (Neon Postgres + JSON local)
│       └── types.ts            # Contratos TypeScript
├── .env.example                # Modelo seguro de variáveis (sem valores reais)
└── .gitignore                  # Bloqueia .env.local, .vercel, .data e node_modules
```

---

## Autor

**Jorge Douglas Souza Ferreira**  
AI Agent Builder | Automação & Desenvolvimento Full-Stack com IA  
- GitHub: [https://github.com/jdouglasfr](https://github.com/jdouglasfr)
- LinkedIn: [Jorge Douglas Souza Ferreira](https://www.linkedin.com/in/jorge-douglas-souza-ferreira-7326b9200/)
