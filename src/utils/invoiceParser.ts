import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { BankConfig, RawParsedTransaction } from '../types';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export const normalizeTransactionSign = (
  desc: string,
  rawAmount: number | string,
  forceIsPayment = false
) => {
  const cleanDesc = (desc || '').trim();
  const isPay =
    forceIsPayment ||
    /^(?:pagamento\s+(?:da\s+fatura|em\s+\d|recebido)|pgto\s+fatura|pagamento\s+fatura|pgto\s+debito)/i.test(
      cleanDesc
    );
  const isRef =
    !isPay &&
    /\b(?:estorno|devolu[çc][ãa]o|cr[ée]dito\s+de|desconto\s+na\s+fatura|cashback)\b/i.test(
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
        rawVal.replace('R$', '').replace(/\./g, '').replace(',', '.').trim()
      );
      if (date && desc && !isNaN(parsedNum)) {
        const norm = normalizeTransactionSign(desc, parsedNum, false);
        results.push({
          date,
          description: desc,
          amount: norm.amount,
          isPayment: norm.isPayment,
          isRefund: norm.isRefund,
        });
      }
    }
  }
  return results;
};

export const parseInvoiceLines = (rawLines: string[]): RawParsedTransaction[] => {
  const monthsMap: Record<string, string> = {
    jan: '01',
    fev: '02',
    mar: '03',
    abr: '04',
    mai: '05',
    mal: '05',
    jun: '06',
    jul: '07',
    ago: '08',
    set: '09',
    out: '10',
    nov: '11',
    dez: '12',
  };
  const transactions: RawParsedTransaction[] = [];
  let currentCardEnding = '';
  let inFutureSection = false;
  let inPaymentsSection = false;
  let addedPrevBalance = false;
  let lastOrphanDesc = '';
  let pendingDateDesc: { date: string; desc: string } | null = null;

  const cleanAndFormatDesc = (rawDesc: string, cardEnd: string) => {
    let d = (rawDesc || '')
      .replace(/Principal\s*\(R\$[\s\d.,]+\)\s*\+\s*Juros\s*\(R\$[\s\d.,]+\)/gi, '')
      .replace(/Total a pagar:\s*R\$.*$/i, '')
      .replace(/[-–•+]+\s*$/, '')
      .replace(/\s+/g, ' ')
      .trim();

    d = d.replace(
      /\(?\b(?:parcela|parc\.?)\s*(\d{1,2})\s*(?:de|\/)\s*(\d{1,2})\)?/gi,
      (_, c, t) => `${String(c).padStart(2, '0')}/${String(t).padStart(2, '0')}`
    );

    if (cardEnd && !d.includes(cardEnd)) {
      d = `${d} [Cartão ${cardEnd}]`;
    }
    return d.trim();
  };

  const pushTransaction = (
    dateStr: string,
    rawDesc: string,
    numericVal: number,
    forceIsPayment = false,
    forceIsRefund = false
  ) => {
    const desc = cleanAndFormatDesc(rawDesc, currentCardEnding);
    if (!desc || isNaN(numericVal)) return;
    if (!/[a-zA-ZÀ-ÿ]{2,}/.test(desc.replace(/\[Cartão \d+\]/g, ''))) return;

    const norm = normalizeTransactionSign(desc, numericVal, forceIsPayment);
    const finalAmount = forceIsRefund ? -Math.abs(norm.amount) : norm.amount;

    transactions.push({
      date: dateStr,
      description: desc,
      amount: finalAmount,
      isPayment: norm.isPayment,
      isRefund: forceIsRefund || norm.isRefund,
    });
  };

  const expandedLines: string[] = [];

  rawLines.forEach((line) => {
    const clean = line.replace(/\s+/g, ' ').trim();
    if (!clean) return;
    const withoutSub = clean
      .replace(/Principal\s*\(R\$[\s\d.,]+\)\s*\+\s*Juros\s*\(R\$[\s\d.,]+\)/gi, '')
      .trim();
    if (!withoutSub) return;

    const segRegex =
      /(\d{2}[\s.\-/]*(?:de[\s.\-/]+)?(?:jan|fev|mar|abr|mai|mal|jun|jul|ago|set|out|nov|dez|0[1-9]|1[0-2])\.?(?:[\s.\-/]+(?:de[\s.\-/]+)?\d{2,4})?\b.+?[+-]?\s*R\$\s*[+-]?\s*\d{1,3}(?:\.\d{3})*,\d{2})/gi;
    const segMatches = withoutSub.match(segRegex);
    if (segMatches && segMatches.length > 1) {
      segMatches.forEach((s) => expandedLines.push(s.trim()));
    } else {
      expandedLines.push(withoutSub);
    }
  });

  const dateRegex =
    /^(\d{2})[\s.\-/]*(?:de[\s.\-/]+)?(jan|fev|mar|abr|mai|mal|jun|jul|ago|set|out|nov|dez|0[1-9]|1[0-2])\.?(?:[\s.\-/]+(?:de[\s.\-/]+)?(\d{2,4}))?\b/i;
  const valueEndRegex =
    /([+-])?\s*(?:R\$)\s*([+-])?\s*(\d{1,3}(?:\.\d{3})*,\d{2})\s*[DC]?\s*$/i;

  for (let i = 0; i < expandedLines.length; i++) {
    const fullString = expandedLines[i];

    if (
      /^(?:pr[óo]xima\s+fatura|pr[óo]ximas\s+faturas|lan[çc]amentos\s+futuros)\b/i.test(
        fullString
      )
    ) {
      inFutureSection = true;
      inPaymentsSection = false;
      pendingDateDesc = null;
      lastOrphanDesc = '';
      continue;
    }
    if (
      /^(?:despesas\s+da\s+fatura|transa[çc][õo]es\s+de|detalhes\s+de\s+consumo|movimenta[çc][õo]es\s+na\s+fatura)\b/i.test(
        fullString
      )
    ) {
      inFutureSection = false;
      inPaymentsSection = false;
    }
    if (/^pagamentos\s+e\s+financiamentos/i.test(fullString)) {
      inPaymentsSection = true;
      pendingDateDesc = null;
      lastOrphanDesc = '';
      continue;
    }
    if (inFutureSection) continue;

    const prevBalMatch = fullString.match(
      /^valor\s+pendente\s+do\s+m[êe]s\s+anterior\s+R\$\s*(\d{1,3}(?:\.\d{3})*,\d{2})$/i
    );
    if (prevBalMatch && !addedPrevBalance) {
      addedPrevBalance = true;
      const val = parseFloat(prevBalMatch[1].replace(/\./g, '').replace(',', '.'));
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

    if (
      /^(?:total\b|pagamento\s+m[ií]nimo|vencimento|saldo\s+anterior|saldo\s+em\s+aberto|limite\s+total|limite\s+utilizado|limite\s+dispon[ií]vel|melhor\s+dia|fechamento\s+da\s+fatura|pr[óo]ximo\s+fechamento|consumos\s+de|fatura\s+anterior|pagamento\s+recebido|outros\s+lan[çc]amentos|valor\s+de\s+entrada|valor\s+da\s+parcela|juros\s+totais|parcelar\s+em|data\s+movimenta|estorno\s+referente\s+a\s+compra)/i.test(
        fullString
      )
    ) {
      pendingDateDesc = null;
      lastOrphanDesc = '';
      continue;
    }

    const cardHeaderMatch = fullString.match(
      /^(?:cart[ãa]o|final)\b[^0-9]*?(?:\d{4}\s*)?[*•X\s[(-]*(\d{4})\b/i
    );
    if (cardHeaderMatch && !fullString.match(/R\$\s*\d+,\d{2}/i)) {
      currentCardEnding = cardHeaderMatch[1];
      pendingDateDesc = null;
      lastOrphanDesc = '';
      continue;
    }

    const dateMatch = fullString.match(dateRegex);
    if (dateMatch) {
      const day = dateMatch[1];
      const rawMonth = dateMatch[2].toLowerCase();
      const month = monthsMap[rawMonth] || rawMonth.padStart(2, '0');
      const yearPart = dateMatch[3] || '';
      const finalDate = `${day}/${month}`;

      const restAfterDate = fullString.substring(dateMatch[0].length).trim();

      if (
        yearPart.length === 4 &&
        /^\d{2}$/.test(dateMatch[2]) &&
        !/[a-zA-ZÀ-ÿ]{4,}/.test(restAfterDate.replace(/R\$/g, ''))
      ) {
        continue;
      }

      const valueMatch = restAfterDate.match(valueEndRegex);
      if (valueMatch) {
        const hasPlus = valueMatch[1] === '+' || valueMatch[2] === '+';
        const hasMinus = valueMatch[1] === '-' || valueMatch[2] === '-';
        const numericVal = parseFloat(
          valueMatch[3].replace(/\./g, '').replace(',', '.')
        );
        let desc = restAfterDate
          .substring(0, restAfterDate.length - valueMatch[0].length)
          .trim();

        if (!desc && lastOrphanDesc) {
          desc = lastOrphanDesc;
        }
        lastOrphanDesc = '';
        pendingDateDesc = null;

        const isPaymentLine =
          (inPaymentsSection && hasMinus) ||
          (hasPlus && /pgto|pagamento|cr[ée]dito/i.test(desc)) ||
          /^pagamento\s+(?:em|da\s+fatura|recebido)/i.test(desc);

        const isRefundLine =
          !isPaymentLine && (hasMinus || /\bestorno\b/i.test(desc));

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
        const numericVal = parseFloat(
          nubankInstMatch[1].replace(/\./g, '').replace(',', '.')
        );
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
          standaloneValMatch[1] === '+' || standaloneValMatch[2] === '+';
        const hasMinus =
          standaloneValMatch[1] === '-' || standaloneValMatch[2] === '-';
        const numericVal = parseFloat(
          standaloneValMatch[3].replace(/\./g, '').replace(',', '.')
        );
        const extraDesc = fullString
          .substring(0, fullString.length - standaloneValMatch[0].length)
          .trim();
        const combinedDesc = [pendingDateDesc.desc, extraDesc]
          .filter(Boolean)
          .join(' ');
        const isPaymentLine =
          (inPaymentsSection && hasMinus) ||
          (hasPlus && /pgto|pagamento|cr[ée]dito/i.test(combinedDesc)) ||
          /^pagamento\s+(?:em|da\s+fatura|recebido)/i.test(combinedDesc);
        const isRefundLine =
          !isPaymentLine && (hasMinus || /\bestorno\b/i.test(combinedDesc));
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

      if (!/^total\s+a\s+pagar|^•|^saldo\s+parcelado|^valor\s+original/i.test(fullString)) {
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

export interface PDFParseResult {
  transactions: RawParsedTransaction[];
  detectedBank: string | null;
}

export const readPDFContent = async (
  file: File,
  configuredBanks: BankConfig[] = []
): Promise<PDFParseResult> => {
  const arrayBuffer = await file.arrayBuffer();
  const typedarray = new Uint8Array(arrayBuffer);
  const pdf = await pdfjsLib.getDocument({ data: typedarray }).promise;

  const allRawLines: string[] = [];
  let fullRawText = '';

  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const textContent = await page.getTextContent();

    const rawItems = (textContent.items as Array<{ str?: string; transform?: number[] }>)
      .map((it) => ({
        str: (it.str || '').trim(),
        x: it.transform ? it.transform[4] : 0,
        y: it.transform ? it.transform[5] : 0,
      }))
      .filter((it) => it.str.length > 0);

    rawItems.sort((a, b) =>
      Math.abs(b.y - a.y) > 2.2 ? b.y - a.y : a.x - b.x
    );

    const lines: Array<{ y: number; items: typeof rawItems }> = [];
    rawItems.forEach((item) => {
      const foundLine = lines.find((l) => Math.abs(l.y - item.y) <= 2.2);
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

  let detectedBank: string | null = null;
  if (/mercado\s*pago/i.test(fullRawText)) detectedBank = 'Mercado Pago';
  else if (/banco\s*inter|077-9|super\s*app/i.test(fullRawText)) detectedBank = 'Inter';
  else if (/nubank|nu\s*pagamentos|nupay/i.test(fullRawText)) detectedBank = 'Nubank';
  else {
    for (const bank of configuredBanks) {
      if (bank.name && bank.name.trim().length >= 3) {
        const escaped = bank.name.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        if (new RegExp(escaped, 'i').test(fullRawText)) {
          detectedBank = bank.name;
          break;
        }
      }
    }
  }

  const parsed = parseInvoiceLines(allRawLines);
  return { transactions: parsed, detectedBank };
};
