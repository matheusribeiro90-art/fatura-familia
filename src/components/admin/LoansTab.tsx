import React from 'react';
import { HandCoins } from 'lucide-react';
import { GroupData, Transaction } from '../../types';
import { formatMoney } from '../../utils/formatters';

interface LoansTabProps {
  group: GroupData;
  loanTxs: Transaction[];
  onAddLoan: (e: React.FormEvent<HTMLFormElement>) => void;
  onOpenEditTransaction: (tx: Transaction) => void;
  onToggleSingleLoanPaid: (tx: Transaction) => void;
}

export const LoansTab: React.FC<LoansTabProps> = ({
  group,
  loanTxs,
  onAddLoan,
  onOpenEditTransaction,
  onToggleSingleLoanPaid,
}) => {
  return (
    <div className="space-y-4">
      <div className="bg-gray-100 border border-gray-200 p-3 rounded-xl">
        <p className="text-gray-600 text-[10px] font-bold text-center leading-relaxed">
          Empréstimos ficam separados da fatura do cartão e destacam o Dia de
          Pagamento no topo da tela do familiar.
        </p>
      </div>

      <div className="glass-card p-4 rounded-xl border border-gray-200">
        <h3 className="font-bold text-[11px] mb-3 text-gray-700 uppercase flex items-center gap-1">
          <HandCoins className="w-3.5 h-3.5" /> Lançar Novo Empréstimo
        </h3>
        <form onSubmit={onAddLoan} className="flex flex-col gap-2.5">
          <div className="flex gap-2">
            <div className="w-1/3">
              <label className="text-[9px] font-bold text-gray-500 uppercase block mb-1">
                Dia Pagto
              </label>
              <input
                type="text"
                name="date"
                placeholder="Ex: 10"
                className="w-full p-2.5 border rounded-lg text-[13px] font-bold outline-none bg-white"
                required
              />
            </div>
            <div className="w-2/3">
              <label className="text-[9px] font-bold text-gray-500 uppercase block mb-1">
                Valor Total (R$)
              </label>
              <input
                type="number"
                name="amount"
                step="0.01"
                placeholder="Ex: 300.00"
                className="w-full p-2.5 border rounded-lg text-[13px] font-bold outline-none bg-white"
                required
              />
            </div>
          </div>
          <div className="flex gap-2">
            <div className="w-2/3">
              <label className="text-[9px] font-bold text-gray-500 uppercase block mb-1">
                Descrição
              </label>
              <input
                type="text"
                name="desc"
                placeholder="Motivo / Descrição..."
                className="w-full p-2.5 border rounded-lg text-[13px] font-bold outline-none bg-white"
                required
              />
            </div>
            <div className="w-1/3">
              <label className="text-[9px] font-bold text-gray-500 uppercase block mb-1">
                Nº Parcelas
              </label>
              <input
                type="number"
                name="installments"
                min="1"
                max="60"
                defaultValue="1"
                className="w-full p-2.5 border rounded-lg text-[13px] font-bold outline-none text-center bg-white"
                required
              />
            </div>
          </div>
          <div>
            <label className="text-[9px] font-bold text-gray-500 uppercase block mb-1">
              Familiar
            </label>
            <select
              name="memberId"
              className="w-full p-2.5 border rounded-lg text-[13px] font-bold outline-none bg-white"
              required
            >
              <option value="">Selecione o Familiar...</option>
              {(group.members || []).map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            className="bg-gray-900 hover:bg-black text-white py-3 rounded-xl text-[12px] font-black shadow-md uppercase mt-1 transition-colors"
          >
            Salvar Empréstimo
          </button>
        </form>
      </div>

      <div className="space-y-1.5">
        {loanTxs.length === 0 ? (
          <p className="text-center text-gray-400 text-[11px] py-4 bg-white rounded-xl border border-dashed">
            Nenhum empréstimo ativo neste mês.
          </p>
        ) : (
          loanTxs.map((tx) => {
            const isLoanPaid =
              !!tx.paid ||
              (group.payments || []).some((p) => p.loanId === tx.id);
            return (
              <div
                key={tx.id}
                className={`bg-white p-2.5 rounded-xl border shadow-sm flex justify-between items-center border-l-4 ${
                  isLoanPaid
                    ? 'border-l-emerald-500 bg-emerald-50/30'
                    : 'border-l-gray-800'
                }`}
              >
                <div
                  onClick={() => onOpenEditTransaction(tx)}
                  className="flex items-center gap-2 overflow-hidden flex-1 cursor-pointer"
                >
                  <div
                    className={`w-9 h-9 text-white rounded-lg flex flex-col items-center justify-center border shrink-0 ${
                      isLoanPaid ? 'bg-emerald-600' : 'bg-gray-900'
                    }`}
                  >
                    <span
                      className={`text-[7px] font-bold leading-none uppercase ${
                        isLoanPaid ? 'text-emerald-100' : 'text-amber-400'
                      }`}
                    >
                      Dia
                    </span>
                    <span className="text-[12px] font-black leading-none">
                      {tx.date ? tx.date.substring(0, 2) : '--'}
                    </span>
                  </div>
                  <div className="truncate pr-2">
                    <p
                      className={`font-bold text-[11px] truncate ${
                        isLoanPaid
                          ? 'line-through text-emerald-800'
                          : 'text-gray-900'
                      }`}
                    >
                      {tx.description}
                    </p>
                    <p className="text-[9px] text-gray-500">
                      👤{' '}
                      {group.members?.find((m) => m.id === tx.assignedTo)
                        ?.name || 'Sem Dono'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`font-black text-[12px] ${
                      isLoanPaid
                        ? 'line-through text-emerald-600'
                        : 'text-gray-900'
                    }`}
                  >
                    {formatMoney(tx.amount)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onToggleSingleLoanPaid(tx)}
                    className={`px-2 py-1 rounded-lg text-[9px] font-black uppercase border transition-all ${
                      isLoanPaid
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-gray-100 text-gray-700 border-gray-300 hover:bg-emerald-50 hover:text-emerald-700'
                    }`}
                  >
                    {isLoanPaid ? 'Pago ✓' : 'Baixar'}
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
