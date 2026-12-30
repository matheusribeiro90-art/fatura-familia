import React from 'react';
import {
  Calculator,
  ChevronRight,
  CheckCheck,
  Trash2,
  Copy,
} from 'lucide-react';
import {
  GroupData,
  MemberMonthTotal,
  PaymentModalState,
  Transaction,
} from '../../types';
import { copyTextToClipboard, formatMoney } from '../../utils/formatters';
import { buildMemberWhatsappSummary } from '../../utils/calculations';

interface SummaryTabProps {
  group: GroupData;
  selectedMonth: string;
  totals: Record<string, MemberMonthTotal>;
  loanTxs: Transaction[];
  onOpenRenegotiate: () => void;
  onToggleSingleLoanPaid: (tx: Transaction) => void;
  onInstantFullPayoff: (memberId: string) => void;
  onOpenPaymentModal: (state: PaymentModalState) => void;
  onRollover: (memberId: string, amount: number) => void;
  onDeletePayment: (paymentId: string) => void;
  onNotify: (text: string, variant?: 'success' | 'error' | 'info') => void;
}

export const SummaryTab: React.FC<SummaryTabProps> = ({
  group,
  selectedMonth,
  totals,
  loanTxs,
  onOpenRenegotiate,
  onToggleSingleLoanPaid,
  onInstantFullPayoff,
  onOpenPaymentModal,
  onRollover,
  onDeletePayment,
  onNotify,
}) => {
  const handleCopyMemberSummary = async (
    memberName: string,
    mTot: MemberMonthTotal
  ) => {
    const text = buildMemberWhatsappSummary(
      memberName,
      selectedMonth,
      mTot,
      group.shortCode
    );
    const ok = await copyTextToClipboard(text);
    if (ok) onNotify(`Resumo de ${memberName} copiado para WhatsApp!`);
  };

  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={onOpenRenegotiate}
        className="w-full bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-700 hover:to-orange-700 text-white p-3.5 rounded-2xl shadow-md flex items-center justify-between font-black text-[11px] uppercase tracking-wider active:scale-95 transition-all"
      >
        <span className="flex items-center gap-2">
          <Calculator className="w-4 h-4" />
          Renegociar Cartão (Entrada + Parcelas)
        </span>
        <ChevronRight className="w-4 h-4" />
      </button>

      {(group.members || []).map((m) => {
        const mTot = totals[m.id] || { card: 0, loan: 0, pCard: 0, pLoan: 0 };
        const cRest = Math.max(0, mTot.card - mTot.pCard);
        const lRest = Math.max(0, mTot.loan - mTot.pLoan);
        const tRest = cRest + lRest;
        const mPayments = (group.payments || []).filter(
          (p) =>
            p.memberId === m.id &&
            (selectedMonth === 'Todos' || p.month === selectedMonth)
        );

        const memberLoansInMonth = loanTxs.filter((l) => l.assignedTo === m.id);
        const paidLoanIds = new Set(
          mPayments
            .filter((p) => p.type === 'emprestimo' && p.loanId)
            .map((p) => p.loanId)
        );
        let genericPool = mPayments
          .filter((p) => p.type === 'emprestimo' && !p.loanId)
          .reduce((a, c) => a + parseFloat(String(c.amount || 0)), 0);

        const memberLoansWithStatus = memberLoansInMonth.map((ln) => {
          const amt = parseFloat(String(ln.amount || 0));
          if (ln.paid || paidLoanIds.has(ln.id))
            return { ...ln, isPaidLoan: true };
          if (genericPool >= amt - 0.05 && amt > 0) {
            genericPool -= amt;
            return { ...ln, isPaidLoan: true };
          }
          return { ...ln, isPaidLoan: false };
        });

        return (
          <div
            key={m.id}
            className="bg-white p-3.5 rounded-2xl border shadow-sm space-y-2.5"
          >
            <div className="flex justify-between items-center border-b pb-2">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center font-black text-[13px]">
                  {m.name.charAt(0).toUpperCase()}
                </div>
                <div>
                  <span className="font-black text-[13px] text-gray-800 block leading-tight">
                    {m.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopyMemberSummary(m.name, mTot)}
                    className="text-[9px] font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 mt-0.5"
                    title="Copiar resumo para enviar no WhatsApp"
                  >
                    <Copy className="w-2.5 h-2.5" /> Copiar resumo
                  </button>
                </div>
              </div>
              <div className="text-right">
                <span className="text-[9px] text-gray-500 font-bold block uppercase tracking-wider">
                  Falta Pagar ({selectedMonth})
                </span>
                <span
                  className={`font-black text-[15px] ${
                    tRest <= 0.01 ? 'text-green-600' : 'text-gray-900'
                  }`}
                >
                  {formatMoney(tRest)}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="bg-indigo-50/70 p-2 rounded-xl border border-indigo-100">
                <p className="text-[9px] text-indigo-700 font-bold uppercase mb-0.5">
                  💳 Cartões
                </p>
                <p className="text-[12px] font-black text-indigo-900">
                  {formatMoney(cRest)}
                </p>
                {mTot.pCard > 0 && (
                  <p className="text-[8px] font-bold text-emerald-700 mt-0.5">
                    Bruto {formatMoney(mTot.card)} (-{formatMoney(mTot.pCard)})
                  </p>
                )}
              </div>
              <div className="bg-gray-50 p-2 rounded-xl border border-gray-200">
                <p className="text-[9px] text-gray-600 font-bold uppercase mb-0.5">
                  🏦 Empréstimos
                </p>
                <p className="text-[12px] font-black text-gray-800">
                  {formatMoney(lRest)}
                </p>
                {mTot.pLoan > 0 && (
                  <p className="text-[8px] font-bold text-emerald-700 mt-0.5">
                    Bruto {formatMoney(mTot.loan)} (-{formatMoney(mTot.pLoan)})
                  </p>
                )}
              </div>
            </div>

            {memberLoansWithStatus.length > 0 && (
              <div className="bg-gray-50 p-2 rounded-xl border border-gray-200 space-y-1.5">
                <p className="text-[9px] font-black uppercase text-gray-600 flex items-center justify-between">
                  <span>
                    🏦 Baixar por Empréstimo ({memberLoansWithStatus.length})
                  </span>
                  <span className="text-[8px] text-gray-400">
                    Toque p/ baixar individual
                  </span>
                </p>
                {memberLoansWithStatus.map((ln) => {
                  const dayStr = ln.date ? ln.date.substring(0, 2) : '--';
                  return (
                    <div
                      key={ln.id}
                      className={`p-2 rounded-lg border flex items-center justify-between gap-2 transition-all ${
                        ln.isPaidLoan
                          ? 'bg-emerald-50/80 border-emerald-200'
                          : 'bg-white border-gray-200'
                      }`}
                    >
                      <div className="flex items-center gap-2 truncate">
                        <span
                          className={`text-[8px] font-black px-1.5 py-0.5 rounded uppercase shrink-0 ${
                            ln.isPaidLoan
                              ? 'bg-emerald-600 text-white'
                              : 'bg-gray-900 text-amber-400'
                          }`}
                        >
                          Dia {dayStr}
                        </span>
                        <span
                          className={`text-[11px] font-bold truncate ${
                            ln.isPaidLoan
                              ? 'line-through text-emerald-800'
                              : 'text-gray-800'
                          }`}
                        >
                          {ln.description}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`text-[11px] font-black ${
                            ln.isPaidLoan
                              ? 'line-through text-emerald-600'
                              : 'text-gray-900'
                          }`}
                        >
                          {formatMoney(ln.amount)}
                        </span>
                        <button
                          type="button"
                          onClick={() => onToggleSingleLoanPaid(ln)}
                          className={`px-2.5 py-1 rounded-lg text-[9px] font-black uppercase transition-all shadow-sm ${
                            ln.isPaidLoan
                              ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                              : 'bg-amber-500 text-gray-950 hover:bg-amber-400'
                          }`}
                        >
                          {ln.isPaidLoan ? 'Pago ✓' : 'Baixar'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex gap-1.5 pt-1">
              {tRest > 0.01 && (
                <button
                  type="button"
                  onClick={() => onInstantFullPayoff(m.id)}
                  className="flex-1 bg-green-600 hover:bg-green-700 text-white py-2.5 px-2 rounded-xl text-[10px] font-black uppercase shadow-sm active:scale-95 transition-all flex items-center justify-center gap-1"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  Baixar Tudo ({formatMoney(tRest)})
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  onOpenPaymentModal({
                    open: true,
                    memberId: m.id,
                    type: 'cartao',
                    amount: cRest > 0 ? cRest.toFixed(2) : '',
                    loanId: null,
                  })
                }
                className="flex-1 bg-green-50 hover:bg-green-100 text-green-700 py-2.5 px-2 rounded-xl text-[10px] font-black uppercase border border-green-200 active:scale-95 transition-all"
              >
                Receber
              </button>
              <button
                type="button"
                onClick={() => onRollover(m.id, tRest)}
                className="bg-orange-50 hover:bg-orange-100 text-orange-700 py-2.5 px-2.5 rounded-xl text-[10px] font-black uppercase border border-orange-200 active:scale-95 transition-all"
              >
                Jogar p/ Frente
              </button>
            </div>

            {mPayments.length > 0 && (
              <div className="mt-2 pt-2 border-t border-gray-100 space-y-1">
                <p className="text-[9px] font-black text-green-700 uppercase">
                  Baixas Registradas ({selectedMonth}):
                </p>
                {mPayments.map((p) => (
                  <div
                    key={p.id}
                    className="flex justify-between items-center bg-green-50/60 px-2.5 py-1.5 rounded-lg border border-green-100 text-[10px]"
                  >
                    <div className="flex items-center gap-1.5 truncate pr-2">
                      <span className="font-bold text-gray-500 shrink-0">
                        {p.date}
                      </span>
                      <span className="font-black uppercase text-[8px] px-1.5 py-0.5 rounded bg-white border text-gray-700 truncate">
                        {p.type === 'emprestimo'
                          ? `🏦 ${p.loanDesc || 'Empréstimo'}`
                          : '💳 Cartão'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-black text-green-700">
                        {formatMoney(p.amount)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onDeletePayment(p.id)}
                        className="text-red-400 hover:text-red-600 p-0.5"
                        title="Desfazer baixa"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
