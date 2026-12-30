import React from 'react';
import { ZeroedMonthSummary } from '../../types';
import { formatMoney } from '../../utils/formatters';
import { Modal } from '../Modal';

interface ZeroedMonthsModalProps {
  isOpen: boolean;
  onClose: () => void;
  months: ZeroedMonthSummary[];
  onSelectMonth: (month: string) => void;
}

export const ZeroedMonthsModal: React.FC<ZeroedMonthsModalProps> = ({
  isOpen,
  onClose,
  months,
  onSelectMonth,
}) => {
  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Faturas Passadas Já Zeradas">
      <div className="space-y-2">
        <p className="text-[10px] text-gray-500 font-semibold">
          Faturas anteriores totalmente quitadas ficam ocultas do seletor
          principal para evitar cliques errados. Toque abaixo se precisar
          reabrir ou conferir alguma:
        </p>
        {months.length === 0 ? (
          <p className="text-center text-gray-400 text-xs py-6">
            Nenhuma fatura anterior zerada.
          </p>
        ) : (
          months.map((item) => (
            <div
              key={item.month}
              onClick={() => {
                onSelectMonth(item.month);
                onClose();
              }}
              className="p-3 rounded-xl border border-emerald-200 bg-emerald-50/50 hover:bg-emerald-50 cursor-pointer flex justify-between items-center transition-colors"
            >
              <div>
                <span className="font-black text-[13px] text-gray-900">
                  Fatura {item.month}
                </span>
                <p className="text-[10px] text-emerald-700 font-bold">
                  {item.txCount ?? 0} lançamentos • Total:{' '}
                  {formatMoney(item.total)} • Pago: {formatMoney(item.paid)}
                </p>
              </div>
              <span className="bg-emerald-600 text-white text-[9px] font-black uppercase px-2.5 py-1 rounded-lg">
                Abrir ✓
              </span>
            </div>
          ))
        )}
      </div>
    </Modal>
  );
};
