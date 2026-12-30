import React from 'react';
import {
  GroupData,
  MemberMonthTotal,
  PaymentModalState,
  Transaction,
} from '../../types';
import { formatMoney, getCurrentMonthStr } from '../../utils/formatters';
import { Modal } from '../Modal';

interface PaymentModalProps {
  paymentModal: PaymentModalState;
  setPaymentModal: React.Dispatch<React.SetStateAction<PaymentModalState>>;
  group: GroupData;
  selectedMonth: string;
  totals: Record<string, MemberMonthTotal>;
  loanTxs: Transaction[];
  onSubmitPayment: (e: React.FormEvent) => void;
}

export const PaymentModal: React.FC<PaymentModalProps> = ({
  paymentModal,
  setPaymentModal,
  group,
  selectedMonth,
  totals,
  loanTxs,
  onSubmitPayment,
}) => {
  const closeModal = () =>
    setPaymentModal({
      open: false,
      memberId: null,
      type: 'cartao',
      amount: '',
      loanId: null,
    });

  if (!paymentModal.memberId) {
    return (
      <Modal
        isOpen={paymentModal.open}
        onClose={closeModal}
        title="Receber Pagamento"
      >
        <div />
      </Modal>
    );
  }

  const mTot = totals[paymentModal.memberId] || {
    card: 0,
    loan: 0,
    pCard: 0,
    pLoan: 0,
  };
  const cRest = Math.max(0, mTot.card - mTot.pCard);
  const lRest = Math.max(0, mTot.loan - mTot.pLoan);
  const targetM =
    selectedMonth === 'Todos' ? getCurrentMonthStr() : selectedMonth;
  const memberLoans = loanTxs.filter(
    (l) => l.assignedTo === paymentModal.memberId
  );
  const paidLoanIds = new Set(
    (group.payments || [])
      .filter(
        (p) =>
          p.memberId === paymentModal.memberId &&
          p.month === targetM &&
          p.type === 'emprestimo' &&
          p.loanId
      )
      .map((p) => p.loanId)
  );

  return (
    <Modal
      isOpen={paymentModal.open}
      onClose={closeModal}
      title="Receber Pagamento"
    >
      <form onSubmit={onSubmitPayment} className="space-y-3">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() =>
              setPaymentModal({
                ...paymentModal,
                type: 'cartao',
                amount: cRest > 0 ? cRest.toFixed(2) : '',
                loanId: null,
              })
            }
            className={`flex-1 p-2.5 border-2 rounded-xl text-center text-[12px] font-bold cursor-pointer transition-all ${
              paymentModal.type === 'cartao'
                ? 'border-indigo-600 bg-indigo-50 text-indigo-900'
                : 'border-gray-200 text-gray-500'
            }`}
          >
            💳 Cartão ({formatMoney(cRest)})
          </button>
          <button
            type="button"
            onClick={() => {
              const firstUnpaid = memberLoans.find(
                (l) => !l.paid && !paidLoanIds.has(l.id)
              );
              setPaymentModal({
                ...paymentModal,
                type: 'emprestimo',
                loanId: firstUnpaid ? firstUnpaid.id : null,
                amount: firstUnpaid
                  ? parseFloat(String(firstUnpaid.amount)).toFixed(2)
                  : lRest > 0
                  ? lRest.toFixed(2)
                  : '',
              });
            }}
            className={`flex-1 p-2.5 border-2 rounded-xl text-center text-[12px] font-bold cursor-pointer transition-all ${
              paymentModal.type === 'emprestimo'
                ? 'border-gray-800 bg-gray-100 text-gray-900'
                : 'border-gray-200 text-gray-500'
            }`}
          >
            🏦 Empréstimo ({formatMoney(lRest)})
          </button>
        </div>

        {paymentModal.type === 'emprestimo' && memberLoans.length > 0 && (
          <div className="space-y-1.5 bg-gray-50 p-2.5 rounded-xl border border-gray-200">
            <p className="text-[10px] font-black uppercase text-gray-600">
              Qual empréstimo ele pagou?
            </p>
            {memberLoans.map((ln) => {
              const isAlreadyPaid = !!ln.paid || paidLoanIds.has(ln.id);
              const isSelected = paymentModal.loanId === ln.id;
              return (
                <div
                  key={ln.id}
                  onClick={() => {
                    if (isAlreadyPaid) return;
                    setPaymentModal({
                      ...paymentModal,
                      loanId: ln.id,
                      amount: parseFloat(String(ln.amount || 0)).toFixed(2),
                    });
                  }}
                  className={`p-2 rounded-lg border flex justify-between items-center text-[11px] ${
                    isAlreadyPaid
                      ? 'bg-emerald-50 border-emerald-200 opacity-60 cursor-not-allowed'
                      : isSelected
                      ? 'bg-amber-50 border-amber-500 font-black cursor-pointer'
                      : 'bg-white border-gray-200 cursor-pointer'
                  }`}
                >
                  <div>
                    <span className="font-bold text-gray-900">
                      Dia {ln.date?.substring(0, 2)} - {ln.description}
                    </span>
                    {isAlreadyPaid && (
                      <span className="ml-1.5 text-[9px] text-emerald-700 font-black uppercase">
                        (Já Pago)
                      </span>
                    )}
                  </div>
                  <span className="font-black">{formatMoney(ln.amount)}</span>
                </div>
              );
            })}
          </div>
        )}

        <input
          type="number"
          step="0.01"
          placeholder="Valor R$"
          value={paymentModal.amount}
          onChange={(e) =>
            setPaymentModal({ ...paymentModal, amount: e.target.value })
          }
          className="w-full p-3 border rounded-xl font-black text-base text-center bg-gray-50 outline-none focus:border-indigo-400"
          required
        />
        <button
          type="submit"
          className="w-full bg-green-600 hover:bg-green-700 text-white py-3 rounded-xl font-black text-[12px] uppercase shadow-md transition-colors"
        >
          Confirmar Baixa
        </button>
      </form>
    </Modal>
  );
};
