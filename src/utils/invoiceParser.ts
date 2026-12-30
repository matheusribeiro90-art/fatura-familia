import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { BankConfig, RawParsedTransaction } from '../types';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const MONTHS_MAP: Record<string, string> = {
  jan: '01',
  janeiro: '01',
  fev: '02',
  fevereiro: '02',
  mar: '03',
  marco: '03',
  março: '03',
  abr: '04',
  abril: '04',
  mai: '05',
  mal: '05',
  maio: '05',
  jun: '06',
  junho: '06',
  jul: '07',
  julho: '07',
  ago: '08',
  agosto: '08',
  set: '09',
  setembro: '09',
  out: '10',
  outubro: '10',
  nov: '11',
  novembro: '11',
  dez: '12',
  dezembro: '12',
};

const parseBRLNumber = (raw: string): number =>
  parseFloat(raw.replace(/\./g, '').replace(',', '.'));

export const normalizeTransactionSign = (
  desc: string,
  rawAmount: number | string,
  forceIsPayment = false
) => {
  const cleanDesc = (desc || '').trim();
  const isPay =
    forceIsPayment ||
    /^(?:pagamento\s+(?:da\s+fatura|em\s+\d|recebido)|pgto\s+fatura|pagamento\s+fatura|pgto\s+debito|pg\s+ent\s+pst|valor\s+pst|rev\s+projec|rev\s+juros)/i.test(
      cleanDesc
    );
  const isRef =
    !isPay &&
    /\b(?:estorno|devolu[çc][ãa]o|cr[ée]dito\s+de|desconto\s+na\s+fatura|cashback|amortiza[çc][ãa]o\s+de\s+juros)\b/i.test(
      cleanDesc
    );

  const absVal = Math.abs(parseFloat(String(rawAmount)) || 0);
  const finalAmount = isRef ? -absVal : absVal;
  return { amount: finalAmount, isPayment: isPay, isRefund: isRef };
};

export const parseCSV = (csvText: string): RawParsedTransaction[] => {
  const lines = csvText.split('\n').filter((l) => l.trim() !== '');
  const results: RawParsedTransaction[] = [];
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    let inQuotes = false;
    let currentVal = '';
    const values: string[] = [];
    for (const char of line) {
      if (char === '"') inQuotes = !inQuotes;
      else if (char === ',' && !inQuotes) {
        values.push(currentVal.trim());
        currentVal = '';
      } else {
        currentVal += char;
      }
    }
    values.push(currentVal.trim());
    if (values.length >= 3) {
      const date = values[0];
      const desc = values[1];
      const rawVal = values[values.length - 1];
      const parsedNum = parseFloat(
        rawVal
          .replace(/R\$/gi, '')
          .replace(/[\u2212\u2013]/g, '-')
          .replace(/\./g, '')
          .replace(',', '.')
          .trim()
      );
      if (date && desc && !isNaN(parsedNum)) {
        const norm = normalizeTransactionSign(desc, parsedNum, false);
        const isNeg = parsedNum < 0 && !norm.isPayment;
        results.push({
          date,
          description: desc,
          amount: isNeg ? -Math.abs(parsedNum) : norm.amount,
          isPayment: norm.isPayment,
          isRefund: norm.isRefund || isNeg,
        });
      }
    }
  }
  return results;
};

export const formatNormalizedDescription = (
  rawDesc: string,
  cardEnd = ''
): string => {
  let d = (rawDesc || '')
    .replace(/\u00A0/g, ' ')
    .replace(/Principal\s*\(R\$[\s\d.,]+\)\s*\+\s*Juros\s*\(R\$[\s\d.,]+\)/gi, '')
    .replace(/Total a pagar:\s*R\$.*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();

  // Extrai máscara inline do Nubank (ex: "•••• 3163 Decathlon - Parcela 4/4")
  let resolvedCard = (cardEnd || '').replace(/\D/g, '').slice(-4);
  const inlineCardMatch = d.match(/^(?:[•*·]{3,}\s*)(\d{4})\s+(.+)$/);
  if (inlineCardMatch) {
    if (!resolvedCard) resolvedCard = inlineCardMatch[1];
    d = inlineCardMatch[2].trim();
  }

  // Remove separador de beneficiário "-" no final (muito comum no Inter)
  d = d.replace(/\s*[-–•+]+\s*$/, '').trim();

  // Normaliza " - Parcela 4/4", "(Parcela 09 de 12)", "Parcela 8 de 21" -> "04/04"
  d = d.replace(
    /\s*[-–]?\s*\(?\b(?:parcela|parc\.?)\s*(\d{1,2})\s*(?:de|\/)\s*(\d{1,2})\)?/gi,
    (_, c, t) => ` ${String(c).padStart(2, '0')}/${String(t).padStart(2, '0')}`
  );

  d = d.replace(/\s+/g, ' ').trim();

  if (resolvedCard && !d.includes(resolvedCard)) {
    d = `${d} [Cartão ${resolvedCard}]`;
  }
  return d.trim();
};

export const parseInvoiceLines = (
  rawLines: string[],
  bankHint?: string | null
): RawParsedTransaction[] => {
  const transactions: RawParsedTransaction[] = [];
  let currentCardEnding = '';
  let inFutureSection = false;
  let inPaymentsSection = false;
  let addedPrevBalance = false;
  let lastOrphanDesc = '';
  let pendingDateDesc: { date: string; desc: string } | null = null;

  const isInter = (bankHint || '').toLowerCase().includes('inter');

  const pushTransaction = (
    dateStr: string,
    rawDesc: string,
    numericVal: number,
    forceIsPayment = false,
    forceIsRefund = false
  ) => {
    const desc = formatNormalizedDescription(rawDesc, currentCardEnding);
    if (!desc || isNaN(numericVal)) return;
    if (!/[a-zA-ZÀ-ÿ]{2,}/.test(desc.replace(/\[Cartão \d+\]/g, ''))) return;

    const norm = normalizeTransactionSign(desc, numericVal, forceIsPayment);
    const isRef = !norm.isPayment && (forceIsRefund || norm.isRefund);
    const finalAmount = isRef ? -Math.abs(norm.amount) : Math.abs(norm.amount);

    transactions.push({
      date: dateStr,
      description: desc,
      amount: finalAmount,
      isPayment: norm.isPayment,
      isRefund: isRef,
    });
  };

  const expandedLines: string[] = [];

  rawLines.forEach((line) => {
    const clean = line.replace(/\u00A0/g, ' ').replace(/\s+/g, ' ').trim();
    if (!clean) return;
    const withoutSub = clean
      .replace(/Principal\s*\(R\$[\s\d.,]+\)\s*\+\s*Juros\s*\(R\$[\s\d.,]+\)/gi, '')
      .trim();
    if (!withoutSub) return;

    const segRegex =
      /(\d{2}[\s.\-/]*(?:de[\s.\-/]+)?(?:jan|fev|mar|abr|mai|mal|jun|jul|ago|set|out|nov|dez|0[1-9]|1[0-2])\.?(?:[\s.\-/]+(?:de[\s.\-/]+)?\d{2,4})?\b.+?[+\-\u2212]?\s*R\$\s*[+\-\u2212]?\s*\d{1,3}(?:\.\d{3})*,\d{2})/gi;
    const segMatches = withoutSub.match(segRegex);
    if (segMatches && segMatches.length > 1) {
      segMatches.forEach((s) => expandedLines.push(s.trim()));
    } else {
      expandedLines.push(withoutSub);
    }
  });

  const dateRegex =
    /^(\d{2})[\s.\-/]*(?:de[\s.\-/]+)?(jan|fev|mar|abr|mai|mal|jun|jul|ago|set|out|nov|dez|0[1-9]|1[0-2])\.?(?:[\s.\-/]+(?:de[\s.\-/]+)?(\d{2,4}))?\b/i;
  // Captura sinal "+" (com ou sem espaço antes de R$, ex: "+ R$ 480,90" no Inter)
  // ou sinal "-"/"−" colado em R$ (ex: "−R$ 5.585,55" no Nubank) ou logo após R$ (ex: "R$ -50,00").
  // IMPORTANTE: NÃO confunde " - R$ 20,00" (traço da coluna Beneficiário do Inter) com negativo!
  const valueEndRegex =
    /(?:(\+)\s*|([-\u2212]))?(?:R\$)\s*([+\-\u2212])?\s*(\d{1,3}(?:\.\d{3})*,\d{2})\s*[DC]?\s*$/i;

  const isInterPaymentOrReversal = (desc: string) =>
    /\b(?:pgto|pagamento|pg\s+ent|valor\s+pst|rev\s+projec|rev\s+juros|recebido|cr[ée]dito\s+fatura)\b/i.test(
      desc
    );

  for (let i = 0; i < expandedLines.length; i++) {
    const fullString = expandedLines[i];

    // Seções que NÃO contêm compras da fatura atual
    if (
      /^(?:pr[óo]xima\s+fatura|pr[óo]ximas\s+faturas|lan[çc]amentos\s+futuros|parcele\s+a\s+fatura|op[çc][õo]es\s+de\s+parcelamento|alternativas\s+de\s+pagamento|encargos\s+financeiros|confira\s+as\s+op[çc][õo]es\s+de\s+parcelamento)\b/i.test(
        fullString
      )
    ) {
      inFutureSection = true;
      inPaymentsSection = false;
      pendingDateDesc = null;
      lastOrphanDesc = '';
      continue;
    }

    // Seções que REABREM leitura de lançamentos da fatura atual
    if (
      /^(?:despesas\s+da\s+fatura|transa[çc][õo]es\b|detalhes\s+de\s+consumo|movimenta[çc][õo]es\s+na\s+fatura)\b/i.test(
        fullString
      )
    ) {
      inFutureSection = false;
      inPaymentsSection = false;
      if (/^movimenta[çc][õo]es\s+na\s+fatura/i.test(fullString)) {
        currentCardEnding = '';
      }
      pendingDateDesc = null;
      lastOrphanDesc = '';
      continue;
    }

    if (/^pagamentos\s+e\s+financiamentos/i.test(fullString)) {
      inFutureSection = false;
      inPaymentsSection = true;
      currentCardEnding = '';
      pendingDateDesc = null;
      lastOrphanDesc = '';
      continue;
    }

    if (inFutureSection) continue;

    // Linha de saldo rotativo/pendente do mês anterior
    const prevBalMatch = fullString.match(
      /^valor\s+pendente\s+do\s+m[êe]s\s+anterior\s+R\$\s*(\d{1,3}(?:\.\d{3})*,\d{2})$/i
    );
    if (prevBalMatch && !addedPrevBalance) {
      addedPrevBalance = true;
      const val = parseBRLNumber(prevBalMatch[1]);
      if (val > 0) {
        transactions.push({
          date: '01/10',
          description: 'Valor Pendente do Mês Anterior (Rotativo/Atraso)',
          amount: Math.abs(val),
          isPayment: false,
          isRefund: false,
        });
      }
      continue;
    }

    // Linhas de cabeçalho, resumo ou rodapé que nunca são compras
    if (
      /^(?:total\b|pagamento\s+m[ií]nimo|vencimento|vence\s+em|emitida\s+em|saldo\s+anterior|saldo\s+em\s+aberto|saldo\s+total|saldo\s+demais|limite\s+total|limite\s+utilizado|limite\s+dispon[ií]vel|melhor\s+dia|fechamento\s+da\s+fatura|pr[óo]ximo\s+fechamento|consumos\s+de|tarifas\s+e\s+encargos|multas\s+por\s+atraso|juros\s+do\s+m[êe]s|pagamentos\s+e\s+cr[ée]ditos|fatura\s+anterior|fatura\s+atual|despesas\s+do\s+m[êe]s|valor\s+antecipado|valor\s+total|pagamento\s+recebido|outros\s+lan[çc]amentos|valor\s+de\s+entrada|valor\s+da\s+parcela|juros\s+totais|parcelar\s+em|data\s+movimenta|estorno\s+referente\s+a\s+compra|r\$\s*\d|iof\s*\+)/i.test(
        fullString
      )
    ) {
      pendingDateDesc = null;
      lastOrphanDesc = '';
      continue;
    }

    // Cabeçalho de cartão (ex: "CARTÃO 5364****8266", "Cartão Visa [************3631]")
    // Sempre pega os ÚLTIMOS 4 dígitos da linha (final do cartão, nunca o BIN 5364/5555)
    if (
      /^(?:cart[ãa]o|final)\b/i.test(fullString) &&
      !fullString.match(/R\$\s*\d+,\d{2}/i)
    ) {
      const fourDigitMatches = fullString.match(/\d{4}/g);
      if (fourDigitMatches && fourDigitMatches.length > 0) {
        currentCardEnding = fourDigitMatches[fourDigitMatches.length - 1];
        pendingDateDesc = null;
        lastOrphanDesc = '';
        continue;
      }
    }

    const dateMatch = fullString.match(dateRegex);
    if (dateMatch) {
      const day = dateMatch[1];
      const rawMonth = dateMatch[2].toLowerCase();
      const month = MONTHS_MAP[rawMonth] || rawMonth.padStart(2, '0');
      const yearPart = dateMatch[3] || '';
      const finalDate = `${day}/${month}`;

      const restAfterDate = fullString.substring(dateMatch[0].length).trim();

      // Ignora datas de cabeçalho tipo "16/11/2026 R$ 17.000,00 R$ 50,00"
      if (
        yearPart.length === 4 &&
        /^\d{2}$/.test(dateMatch[2]) &&
        !/[a-zA-ZÀ-ÿ]{4,}/.test(restAfterDate.replace(/R\$/g, ''))
      ) {
        continue;
      }

      const valueMatch = restAfterDate.match(valueEndRegex);
      if (valueMatch) {
        const hasPlus = valueMatch[1] === '+' || valueMatch[3] === '+';
        const hasMinus =
          valueMatch[2] === '-' ||
          valueMatch[2] === '\u2212' ||
          valueMatch[3] === '-' ||
          valueMatch[3] === '\u2212';
        const numericVal = parseBRLNumber(valueMatch[4]);
        let desc = restAfterDate
          .substring(0, restAfterDate.length - valueMatch[0].length)
          .trim();

        if (!desc && lastOrphanDesc) {
          desc = lastOrphanDesc;
        }
        lastOrphanDesc = '';
        pendingDateDesc = null;

        // No Banco Inter, linhas com "+ R$" são créditos/reversões/pagamentos em verde!
        const isPaymentLine =
          (inPaymentsSection && hasMinus) ||
          (hasPlus && isInterPaymentOrReversal(desc)) ||
          /^pagamento\s+(?:em|da\s+fatura|recebido)/i.test(desc);

        const isRefundLine =
          !isPaymentLine &&
          (hasMinus ||
            (hasPlus && (isInter || /amortiza|estorno|cr[ée]dito|desconto|cashback/i.test(desc))) ||
            /\b(?:estorno|amortiza[çc][ãa]o\s+de\s+juros)\b/i.test(desc));

        pushTransaction(finalDate, desc, numericVal, isPaymentLine, isRefundLine);
      } else {
        pendingDateDesc = {
          date: finalDate,
          desc: restAfterDate || lastOrphanDesc,
        };
        lastOrphanDesc = '';
      }
      continue;
    }

    if (pendingDateDesc) {
      const nubankInstMatch = fullString.match(
        /(?:divididos\s+em\s+\d+\s+parcelas\s+de|parcelado\s+em\s+\d+\s+vezes\s+de)\s*R\$\s*(\d{1,3}(?:\.\d{3})*,\d{2})/i
      );
      if (nubankInstMatch) {
        const numericVal = parseBRLNumber(nubankInstMatch[1]);
        pushTransaction(
          pendingDateDesc.date,
          pendingDateDesc.desc,
          numericVal,
          false,
          false
        );
        pendingDateDesc = null;
        continue;
      }

      const standaloneValMatch = fullString.match(valueEndRegex);
      if (standaloneValMatch && !/^total\s+a\s+pagar/i.test(fullString)) {
        const hasPlus =
          standaloneValMatch[1] === '+' || standaloneValMatch[3] === '+';
        const hasMinus =
          standaloneValMatch[2] === '-' ||
          standaloneValMatch[2] === '\u2212' ||
          standaloneValMatch[3] === '-' ||
          standaloneValMatch[3] === '\u2212';
        const numericVal = parseBRLNumber(standaloneValMatch[4]);
        const extraDesc = fullString
          .substring(0, fullString.length - standaloneValMatch[0].length)
          .trim();
        const combinedDesc = [pendingDateDesc.desc, extraDesc]
          .filter(Boolean)
          .join(' ');
        const isPaymentLine =
          (inPaymentsSection && hasMinus) ||
          (hasPlus && isInterPaymentOrReversal(combinedDesc)) ||
          /^pagamento\s+(?:em|da\s+fatura|recebido)/i.test(combinedDesc);
        const isRefundLine =
          !isPaymentLine &&
          (hasMinus ||
            (hasPlus && (isInter || /amortiza|estorno|cr[ée]dito|desconto|cashback/i.test(combinedDesc))) ||
            /\b(?:estorno|amortiza[çc][ãa]o\s+de\s+juros)\b/i.test(combinedDesc));
        pushTransaction(
          pendingDateDesc.date,
          combinedDesc,
          numericVal,
          isPaymentLine,
          isRefundLine
        );
        pendingDateDesc = null;
        continue;
      }

      if (
        !/^total\s+a\s+pagar|^•|^saldo\s+parcelado|^valor\s+original/i.test(
          fullString
        )
      ) {
        pendingDateDesc.desc = [pendingDateDesc.desc, fullString]
          .filter(Boolean)
          .join(' ');
      }
      continue;
    }

    if (
      !fullString.includes('R$') &&
      /[a-zA-ZÀ-ÿ]{3,}/.test(fullString) &&
      fullString.length < 70
    ) {
      lastOrphanDesc = fullString;
    } else {
      lastOrphanDesc = '';
    }
  }

  return transactions;
};

export interface InvoiceMetadata {
  detectedBank: string | null;
  detectedInvoiceMonth: string | null;
  officialInvoiceTotal: number | null;
  officialExpensesTotal: number | null;
}

export const extractInvoiceMetadata = (
  fullRawText: string,
  configuredBanks: BankConfig[] = []
): InvoiceMetadata => {
  const text = fullRawText.replace(/\u00A0/g, ' ');

  // 1. Banco
  let detectedBank: string | null = null;
  if (/mercado\s*pago/i.test(text)) detectedBank = 'Mercado Pago';
  else if (/banco\s*inter|077-9|super\s*app/i.test(text)) detectedBank = 'Inter';
  else if (/nubank|nu\s*pagamentos|nupay/i.test(text)) detectedBank = 'Nubank';
  else {
    for (const bank of configuredBanks) {
      if (bank.name && bank.name.trim().length >= 3) {
        const escaped = bank.name.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        if (new RegExp(escaped, 'i').test(text)) {
          detectedBank = bank.name;
          break;
        }
      }
    }
  }

  // 2. Mês de vencimento da fatura (MM/YYYY)
  let detectedInvoiceMonth: string | null = null;
  const numericDueMatch = text.match(
    /(?:data\s+de\s+vencimento|vencimento|vence\s+em)[\s:\n]*(\d{2})\/(\d{2})\/(\d{4})/i
  );
  if (numericDueMatch) {
    detectedInvoiceMonth = `${numericDueMatch[2]}/${numericDueMatch[3]}`;
  } else {
    const namedDueMatch = text.match(
      /(?:data\s+de\s+vencimento|fatura)[\s:\n]*\d{1,2}\s+(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[a-zç]*\s+(\d{4})/i
    );
    if (namedDueMatch) {
      const m = MONTHS_MAP[namedDueMatch[1].toLowerCase()];
      if (m) detectedInvoiceMonth = `${m}/${namedDueMatch[2]}`;
    }
  }

  // 3. Total oficial da fatura (Total a pagar / Total da sua fatura)
  let officialInvoiceTotal: number | null = null;
  const totalPatterns = [
    /fatura\s+atual[\s\n:]*R\$\s*(\d{1,3}(?:\.\d{3})*,\d{2})/i,
    /\d{4}\*{4}\d{4}\s+\d{2}\/\d{2}\/\d{4}\s+R\$\s*(\d{1,3}(?:\.\d{3})*,\d{2})/i,
    /fatura\s+de\s+[a-zç]+,\s+no\s+valor\s+de[\s\n]*R\$\s*(\d{1,3}(?:\.\d{3})*,\d{2})/i,
    /pagamento\s+total\s+da\s+fatura[\s\n:]*R\$\s*(\d{1,3}(?:\.\d{3})*,\d{2})/i,
    /resumo\s+da\s+fatura\s+atual[\s\S]{0,400}?total\s+a\s+pagar[\s\n:]*R\$\s*(\d{1,3}(?:\.\d{3})*,\d{2})/i,
    /resumo\s+da\s+fatura[\s\S]{0,400}?\bTotal\s+R\$\s*(\d{1,3}(?:\.\d{3})*,\d{2})/i,
    /total\s+da\s+sua\s+fatura[\s\n:]*R\$\s*(\d{1,3}(?:\.\d{3})*,\d{2})/i,
    /valor\s+total[\s\n:]*R\$\s*(\d{1,3}(?:\.\d{3})*,\d{2})/i,
    /total\s+a\s+pagar[\s\n:]*R\$\s*(\d{1,3}(?:\.\d{3})*,\d{2})/i,
  ];
  for (const rx of totalPatterns) {
    const m = text.match(rx);
    if (m) {
      const parsed = parseBRLNumber(m[1]);
      if (!isNaN(parsed) && parsed > 0) {
        officialInvoiceTotal = parsed;
        break;
      }
    }
  }

  // 4. Total de despesas/compras do mês (antes de adiantamentos)
  let officialExpensesTotal: number | null = null;
  const interExpMatch = text.match(
    /despesas\s+do\s+m[êe]s[\s\n:]*R\$\s*(\d{1,3}(?:\.\d{3})*,\d{2})/i
  );
  if (interExpMatch) {
    officialExpensesTotal = parseBRLNumber(interExpMatch[1]);
  } else {
    const nuCardsMatch = text.match(
      /total\s+de\s+compras\s+de\s+todos\s+os\s+cart[õo]es[^\n]*?R\$\s*(\d{1,3}(?:\.\d{3})*,\d{2})/i
    );
    if (nuCardsMatch) {
      const cardsTotal = parseBRLNumber(nuCardsMatch[1]);
      const nuOthersMatch = text.match(
        /outros\s+lan[çc]amentos\s+R\$\s*(\d{1,3}(?:\.\d{3})*,\d{2})/i
      );
      const othersTotal = nuOthersMatch ? parseBRLNumber(nuOthersMatch[1]) : 0;
      officialExpensesTotal = parseFloat((cardsTotal + othersTotal).toFixed(2));
    }
  }

  return {
    detectedBank,
    detectedInvoiceMonth,
    officialInvoiceTotal,
    officialExpensesTotal,
  };
};

export interface PDFParseResult {
  transactions: RawParsedTransaction[];
  detectedBank: string | null;
  detectedInvoiceMonth?: string | null;
  officialInvoiceTotal?: number | null;
  officialExpensesTotal?: number | null;
  source?: 'local' | 'ai';
}

export const extractPDFLines = async (
  file: File
): Promise<{ lines: string[]; fullRawText: string }> => {
  const arrayBuffer = await file.arrayBuffer();
  const typedarray = new Uint8Array(arrayBuffer);
  const pdf = await pdfjsLib.getDocument({ data: typedarray }).promise;

  const allRawLines: string[] = [];
  let fullRawText = '';

  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const textContent = await page.getTextContent();

    const rawItems = (
      textContent.items as Array<{ str?: string; transform?: number[] }>
    )
      .map((it) => ({
        str: (it.str || '').replace(/\u00A0/g, ' ').trim(),
        x: it.transform ? it.transform[4] : 0,
        y: it.transform ? it.transform[5] : 0,
      }))
      .filter((it) => it.str.length > 0);

    rawItems.sort((a, b) =>
      Math.abs(b.y - a.y) > 3.0 ? b.y - a.y : a.x - b.x
    );

    const lines: Array<{ y: number; items: typeof rawItems }> = [];
    rawItems.forEach((item) => {
      const foundLine = lines.find((l) => Math.abs(l.y - item.y) <= 3.0);
      if (foundLine) {
        foundLine.items.push(item);
      } else {
        lines.push({ y: item.y, items: [item] });
      }
    });

    lines.sort((a, b) => b.y - a.y);
    lines.forEach((line) => {
      line.items.sort((a, b) => a.x - b.x);
      const lineStr = line.items.map((it) => it.str).join(' ');
      allRawLines.push(lineStr);
      fullRawText += lineStr + '\n';
    });
  }

  return { lines: allRawLines, fullRawText };
};

export const readPDFContent = async (
  file: File,
  configuredBanks: BankConfig[] = []
): Promise<PDFParseResult> => {
  const { lines, fullRawText } = await extractPDFLines(file);
  const meta = extractInvoiceMetadata(fullRawText, configuredBanks);
  const parsed = parseInvoiceLines(lines, meta.detectedBank);

  return {
    transactions: parsed,
    detectedBank: meta.detectedBank,
    detectedInvoiceMonth: meta.detectedInvoiceMonth,
    officialInvoiceTotal: meta.officialInvoiceTotal,
    officialExpensesTotal: meta.officialExpensesTotal,
    source: 'local',
  };
};

const fileToBase64 = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Falha ao ler arquivo PDF.'));
    reader.readAsDataURL(file);
  });

export const parsePDFWithAI = async (
  file: File,
  configuredBanks: BankConfig[] = []
): Promise<PDFParseResult> => {
  const base64 = await fileToBase64(file);

  const response = await fetch('/api/parse-invoice', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fileBase64: base64,
      fileName: file.name,
      configuredBanks: configuredBanks.map((b) => b.name),
    }),
  });

  if (!response.ok) {
    const errPayload = await response.json().catch(() => ({}));
    throw new Error(
      errPayload.error || `Erro ao analisar fatura com IA (${response.status}).`
    );
  }

  const data = (await response.json()) as {
    detectedBank?: string | null;
    detectedInvoiceMonth?: string | null;
    officialInvoiceTotal?: number | null;
    officialExpensesTotal?: number | null;
    transactions?: Array<{
      date: string;
      description: string;
      amount: number;
      cardEnding?: string | null;
      isPayment?: boolean;
      isRefund?: boolean;
    }>;
  };

  const normalizedTxs: RawParsedTransaction[] = (data.transactions || [])
    .filter((t) => t && t.description && typeof t.amount === 'number' && !isNaN(t.amount))
    .map((t) => {
      const desc = formatNormalizedDescription(t.description, t.cardEnding || '');
      const isPay = Boolean(t.isPayment);
      const isRef = !isPay && (Boolean(t.isRefund) || t.amount < 0);
      const amount = isRef ? -Math.abs(t.amount) : Math.abs(t.amount);
      return {
        date: (t.date || '01/01').trim().slice(0, 5),
        description: desc,
        amount: parseFloat(amount.toFixed(2)),
        isPayment: isPay,
        isRefund: isRef,
      };
    });

  return {
    transactions: normalizedTxs,
    detectedBank: data.detectedBank || null,
    detectedInvoiceMonth: data.detectedInvoiceMonth || null,
    officialInvoiceTotal:
      typeof data.officialInvoiceTotal === 'number'
        ? data.officialInvoiceTotal
        : null,
    officialExpensesTotal:
      typeof data.officialExpensesTotal === 'number'
        ? data.officialExpensesTotal
        : null,
    source: 'ai',
  };
};
