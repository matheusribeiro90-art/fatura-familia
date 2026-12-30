import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isDev = process.env.NODE_ENV === 'development';

const INVOICE_SYSTEM_INSTRUCTION = `Você é um auditor financeiro especialista em faturas de cartão de crédito brasileiras (especialmente Nubank, Banco Inter, Mercado Pago, Itaú, Bradesco, Santander, C6 e XP).
Sua tarefa é ler o PDF da fatura e extrair TODOS os lançamentos individuais da fatura atual com precisão absoluta de centavos.

REGRAS CRÍTICAS DE EXTRAÇÃO:
1. NUNCA inclua linhas de resumo, tabelas de "Opções de parcelamento de fatura", "Próxima fatura / Próximas faturas", "Lançamentos futuros", "Limites disponíveis", "Pagamento mínimo" ou subtotais ("Total CARTÃO ...", "Total R$ ...").
2. EXTRAIA o final de 4 dígitos do cartão de cada compra em "cardEnding":
   - Nubank: aparece na linha como "•••• 3163" -> cardEnding: "3163". Compras NuPay ou financiamentos sem cartão -> cardEnding: "".
   - Banco Inter: aparece no cabeçalho da seção como "CARTÃO 5364****8266" -> use os ÚLTIMOS 4 dígitos ("8266", NUNCA os 4 primeiros!).
   - Mercado Pago: aparece no cabeçalho como "Cartão Visa [************3631]" -> cardEnding: "3631". Encargos em "Movimentações na fatura" -> cardEnding: "".
3. FORMATAÇÃO DA DESCRIÇÃO:
   - Limpe o nome da loja/lançamento mantendo clareza (sem o traço "-" solto da coluna Beneficiário do Inter e sem a linha "Principal (R$ ...) + Juros (R$ ...)").
   - Normalize parcelas no formato "XX/YY" com 2 dígitos (ex: "Parcela 4/4" -> "04/04", "(Parcela 09 de 12)" -> "09/12", "Parcela 8 de 21" -> "08/21").
4. PAGAMENTOS ANTERIORES E REVERSÕES INTERNAS (isPayment: true):
   - Nubank: "Pagamento em 10 NOV −R$ 5.585,55", "Pagamento em 23 NOV −R$ 400,00" -> isPayment: true, isRefund: false, amount: valor positivo.
   - Mercado Pago: "Pagamento da fatura de outubro/2026" -> isPayment: true, isRefund: false, amount: valor positivo.
   - Banco Inter: linhas verdes "+ R$" como "REV PROJECAO DE MORA", "REV JUROS PROJETADOS", "PG ENT PST", "VALOR PST" -> isPayment: true, isRefund: false, amount: valor positivo.
5. ESTORNOS, DESCONTOS E AMORTIZAÇÕES (isRefund: true):
   - Banco Inter: "AMORTIZACAO DE JUROS - + R$ 480,90" ou estornos/créditos verdes "+ R$" de compras -> isRefund: true, isPayment: false, amount: valor NEGATIVO (ex: -480.90).
   - Nubank/MP: estornos, devoluções ou descontos negativos -> isRefund: true, isPayment: false, amount: valor NEGATIVO.
6. COMPRAS, ENCARGOS E FINANCIAMENTOS NORMAIS:
   - Compras à vista, parcelas, IOF, Juros do rotativo/mora, Multa por atraso, e parcelamentos de PIX/Boleto na seção "Pagamentos e Financiamentos" do Nubank (ex: "FELIPE MANOEL... 04/04 R$ 46,51") -> isPayment: false, isRefund: false, amount: valor POSITIVO.
   - ATENÇÃO no Banco Inter: o traço "-" na coluna Beneficiário ("MP *LILIANDAMOTA - R$ 20,00") NÃO é sinal negativo; é compra POSITIVA!
7. DATA: sempre no formato "DD/MM" (ex: "03 NOV" -> "03/11", "09 de nov. 2026" -> "09/11").
8. METADADOS:
   - detectedBank: "Nubank", "Inter", "Mercado Pago" ou o nome do banco encontrado.
   - detectedInvoiceMonth: mês/ano do vencimento da fatura no formato "MM/YYYY" (ex: vencimento 15/12/2026 -> "12/2026").
   - officialInvoiceTotal: valor total a pagar da fatura atual (número decimal, ex: 6201.08 ou 1757.93 ou 887.79).
   - officialExpensesTotal: soma oficial das despesas/compras do mês antes de adiantamentos, quando informada (ex: Inter "Despesas do mês" 7382.08; Nubank compras + outros lançamentos 6601.09; Mercado Pago 887.79).`;

const INVOICE_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    detectedBank: { type: 'string' },
    detectedInvoiceMonth: { type: 'string' },
    officialInvoiceTotal: { type: 'number' },
    officialExpensesTotal: { type: 'number' },
    transactions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          date: { type: 'string' },
          description: { type: 'string' },
          amount: { type: 'number' },
          cardEnding: { type: 'string' },
          isPayment: { type: 'boolean' },
          isRefund: { type: 'boolean' },
        },
        required: ['date', 'description', 'amount', 'isPayment', 'isRefund'],
      },
    },
  },
  required: ['detectedBank', 'transactions'],
};

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      aiConfigured: Boolean(process.env.GEMINI_API_KEY || process.env.API_KEY),
    });
  });

  app.post('/api/parse-invoice', async (req, res) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY || process.env.API_KEY;
      if (!apiKey) {
        return res.status(503).json({
          error:
            'Chave da IA não configurada no servidor. Use a leitura local rápida ou configure GEMINI_API_KEY.',
        });
      }

      const { fileBase64, fileName, configuredBanks } = req.body as {
        fileBase64?: string;
        fileName?: string;
        configuredBanks?: string[];
      };

      if (!fileBase64 || typeof fileBase64 !== 'string') {
        return res.status(400).json({ error: 'Arquivo PDF inválido ou vazio.' });
      }

      if (fileBase64.length > 20 * 1024 * 1024) {
        return res
          .status(413)
          .json({ error: 'Arquivo PDF muito grande para análise com IA (máx. 15 MB).' });
      }

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: { 'User-Agent': 'aistudio-build' },
        },
      });

      const banksContext =
        Array.isArray(configuredBanks) && configuredBanks.length > 0
          ? `Bancos cadastrados pelo usuário: ${configuredBanks.join(', ')}.`
          : '';

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction: INVOICE_SYSTEM_INSTRUCTION,
        input: [
          {
            type: 'text',
            text: `Extraia todos os lançamentos desta fatura PDF (${fileName || 'fatura.pdf'}). ${banksContext} Retorne APENAS o JSON estruturado conforme o schema.`,
          },
          {
            type: 'document',
            mime_type: 'application/pdf',
            data: fileBase64,
          },
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: INVOICE_RESPONSE_SCHEMA,
        },
      });

      const textOutput = (interaction.outputs || []).find(
        (o): o is { type: 'text'; text: string } => o.type === 'text' && typeof o.text === 'string'
      );

      if (!textOutput || !textOutput.text) {
        return res
          .status(502)
          .json({ error: 'A IA não retornou dados estruturados para este PDF.' });
      }

      const rawJson = textOutput.text
        .trim()
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/\s*```$/, '');

      const parsed = JSON.parse(rawJson);
      return res.json(parsed);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Erro inesperado ao processar fatura com IA.';
      console.error('[api/parse-invoice] Error:', message);
      return res.status(500).json({
        error: 'Não foi possível concluir a leitura com IA agora. Tente novamente ou use o modo rápido.',
      });
    }
  });

  if (isDev) {
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript').send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (!url || (url[0] !== '.' && url[0] !== '/')) return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return pathname + '?' + queryToInject + (search ? '&' + search.slice(1) : '') + (hash || '');
}
export class ErrorOverlay {}
`);
    });

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('/{*splat}', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Fatura Família server running on http://0.0.0.0:${PORT} (${isDev ? 'dev' : 'prod'})`);
  });
}

startServer();
