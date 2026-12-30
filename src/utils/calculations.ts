import {
  GroupData,
  ImportPreviewItem,
  MemberMonthTotal,
  RawParsedTransaction,
  Transaction,
} from '../types';
import { formatMoney, getTxMonth, normalizeString } from './formatters';

export const extractCoreStore = (str?: string): string =>
  normalizeString(
    (str || '')
      .replace(/\[Cart[ãa]o\s*\d+\]/gi, '')
      .replace(/\b(?:parcela|parc\.?)\b/gi, '')
      .replace(/\b\d{1,2}\s*(?:\/|de)\s*\d{1,2}\b/gi, '')
      .replace(/^\d{4}\s+/, '')
  );

export const buildImportPreview = (
  group: GroupData,
  rawTxs: RawParsedTransaction[],
  targetMonth: string,
  bankForPreview: string
): ImportPreviewItem[] => {
  const currentTxs = group.transactions || [];

  return rawTxs.map((tx) => {
    const coreTx = extractCoreStore(tx.description);
    const mTx = tx.description.match(/(\d{1,2})\/(\d{1,2})/);

    const isDup = currentTxs.some((ctx) => {
      if (
        ctx.bank &&
        bankForPreview &&
        ctx.bank.toLowerCase() !== bankForPreview.toLowerCase()
      ) {
        return false;
      }
      const valMatch =
        Math.abs(Math.abs(parseFloat(String(ctx.amount))) - Math.abs(parseFloat(String(tx.amount)))) <=
        0.05;
      if (!valMatch) return false;

      const coreCtx = extractCoreStore(ctx.description);
      const sameStore =
        coreCtx === coreTx ||
        (coreCtx.length >= 6 &&
          coreTx.length >= 6 &&
          (coreCtx.includes(coreTx) || coreTx.includes(coreCtx)));

      const mCtx = ctx.description.match(/(\d{1,2})\/(\d{1,2})/);
      if (mCtx && mTx) {
        if (
          parseInt(mCtx[1], 10) === parseInt(mTx[1], 10) &&
          parseInt(mCtx[2], 10) === parseInt(mTx[2], 10) &&
          sameStore
        ) {
          return true;
        }
      }

      if (getTxMonth(ctx) === targetMonth && sameStore) {
        return true;
      }

      return false;
    });

    let autoAssignedTo: string | null = null;
    if (group.members) {
      for (const m of group.members) {
        if (m.cardEndings) {
          const endings = m.cardEndings
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
          if (endings.some((end) => tx.description.includes(end))) {
            autoAssignedTo = m.id;
            break;
          }
        }
      }
    }

    const shouldSelect = !isDup && !tx.isPayment;

    const forward: Transaction[] = [];
    const instMatch = tx.description.match(/(\d+)\/(\d+)/);
    if (instMatch && shouldSelect) {
      const cur = parseInt(instMatch[1], 10);
      const tot = parseInt(instMatch[2], 10);
      if (cur < tot) {
        const [tM, tY] = targetMonth.split('/');
        for (let i = 1; i <= tot - cur; i++) {
          const nextNum = cur + i;
          // Se a parcela seguinte já foi antecipada nesta mesma fatura, não projeta para meses futuros
          const alreadyInSameInvoice = rawTxs.some((other) => {
            if (other === tx || other.isPayment) return false;
            const oMatch = other.description.match(/(\d+)\/(\d+)/);
            if (!oMatch) return false;
            return (
              parseInt(oMatch[1], 10) === nextNum &&
              parseInt(oMatch[2], 10) === tot &&
              extractCoreStore(other.description) === coreTx
            );
          });
          if (alreadyInSameInvoice) continue;

          let newM = parseInt(tM, 10) + i;
          let newY = parseInt(tY, 10);
          while (newM > 12) {
            newM -= 12;
            newY++;
          }
          forward.push({
            id: crypto.randomUUID(),
            date: tx.date,
            description: tx.description.replace(
              instMatch[0],
              `${String(nextNum).padStart(2, '0')}/${String(tot).padStart(2, '0')}`
            ),
            amount: tx.amount,
            bank: bankForPreview,
            isFuture: true,
            assignedTo: autoAssignedTo,
            invoiceMonth: `${String(newM).padStart(2, '0')}/${newY}`,
          });
        }
      }
    }

    return {
      ...tx,
      id: crypto.randomUUID(),
      selected: shouldSelect,
      isDup,
      forward,
      assignedTo: autoAssignedTo,
      invoiceMonth: targetMonth,
    };
  });
};

export const calculateMemberTotals = (
  group: GroupData,
  selectedMonth: string
): Record<string, MemberMonthTotal> => {
  const totals: Record<string, MemberMonthTotal> = {};
  (group.members || []).forEach((m) => {
    totals[m.id] = { card: 0, loan: 0, pCard: 0, pLoan: 0 };
  });

  (group.transactions || []).forEach((t) => {
    const m = getTxMonth(t);
    if (selectedMonth === 'Todos' || m === selectedMonth) {
      const isL = t.bank === 'Empréstimo' || t.type === 'loan';
      const key = isL ? 'loan' : 'card';
      if (t.splits && t.splits.length > 0) {
        t.splits.forEach((s) => {
          if (totals[s.memberId]) {
            totals[s.memberId][key] += parseFloat(String(s.amount || 0));
          }
        });
      } else if (t.assignedTo && totals[t.assignedTo]) {
        totals[t.assignedTo][key] += parseFloat(String(t.amount || 0));
      }
    }
  });

  (group.payments || []).forEach((p) => {
    if (selectedMonth === 'Todos' || p.month === selectedMonth) {
      if (totals[p.memberId]) {
        if (p.type === 'emprestimo') {
          totals[p.memberId].pLoan += parseFloat(String(p.amount || 0));
        } else {
          totals[p.memberId].pCard += parseFloat(String(p.amount || 0));
        }
      }
    }
  });

  return totals;
};

export const buildMemberWhatsappSummary = (
  memberName: string,
  selectedMonth: string,
  mTot: MemberMonthTotal,
  shortCode?: string
): string => {
  const cRest = Math.max(0, mTot.card - mTot.pCard);
  const lRest = Math.max(0, mTot.loan - mTot.pLoan);
  const tRest = cRest + lRest;

  const lines = [
    `*💳 FATURA FAMÍLIA - ${memberName.toUpperCase()} (${selectedMonth})*`,
    `• Cartões: *${formatMoney(cRest)}*${mTot.pCard > 0 ? ` (Pago: ${formatMoney(mTot.pCard)})` : ''}`,
  ];
  if (mTot.loan > 0 || lRest > 0) {
    lines.push(
      `• Empréstimos: *${formatMoney(lRest)}*${mTot.pLoan > 0 ? ` (Pago: ${formatMoney(mTot.pLoan)})` : ''}`
    );
  }
  lines.push(`------------------------`);
  lines.push(`• *TOTAL A PAGAR: ${formatMoney(tRest)}*`);
  if (shortCode) {
    lines.push(`🔑 Código de acesso: *${shortCode}*`);
  }
  return lines.join('\n');
};
