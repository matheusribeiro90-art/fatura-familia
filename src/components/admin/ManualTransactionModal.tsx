import React from 'react';
import { BankConfig, Member } from '../../types';
import { getCurrentMonthStr } from '../../utils/formatters';
import { Modal } from '../Modal';

interface ManualTransactionModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedMonth: string;
  selectedBank: string;
  banks: BankConfig[];
  members: Member[];
  selectableInvoiceMonths: string[];
  onSubmit: (e: React.FormEvent<HTMLFormElement>) => void;
}

export const ManualTransactionModal: React.FC<ManualTransactionModalProps> = ({
  isOpen,
  onClose,
  selectedMonth,
  selectedBank,
  banks,
  members,
  selectableInvoiceMonths,
  onSubmit,
}) => {
  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Novo Lançamento Manual">
      <form onSubmit={onSubmit} className="space-y-3">
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-[10px] font-bold text-gray-500 uppercase block mb-1">
              Mês da 1ª Fatura
            </label>
            <select
              name="targetMonth"
              defaultValue={
                selectedMonth === 'Todos' ? getCurrentMonthStr() : selectedMonth
              }
              className="w-full p-2.5 border rounded-xl text-[13px] font-black bg-indigo-50 text-indigo-900 border-indigo-200 outline-none"
            >
              {selectableInvoiceMonths.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[10px] font-bold text-gray-500 uppercase block mb-1">
              Cartão
            </label>
            <select
              name="bankChoice"
              defaultValue={selectedBank}
              className="w-full p-2.5 border rounded-xl text-[13px] font-bold bg-gray-50 outline-none"
            >
              {banks.map((b) => (
                <option key={b.name} value={b.name}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="flex gap-2">
          <div className="w-1/4">
            <label className="text-[10px] font-bold text-gray-500 uppercase block mb-1">
              Data
            </label>
            <input
              type="text"
              name="date"
              placeholder="DD/MM"
              className="w-full p-2.5 border rounded-xl text-[13px] font-bold bg-gray-50 outline-none text-center"
              required
            />
          </div>
          <div className="w-2/4">
            <label className="text-[10px] font-bold text-gray-500 uppercase block mb-1">
              Valor Parcela (R$)
            </label>
            <input
              type="number"
              name="amount"
              step="0.01"
              placeholder="0,00"
              className="w-full p-2.5 border rounded-xl text-[13px] font-black bg-gray-50 outline-none"
              required
            />
          </div>
          <div className="w-1/4">
            <label className="text-[10px] font-bold text-gray-500 uppercase block mb-1">
              Parcelas
            </label>
            <input
              type="number"
              name="installments"
              min="1"
              max="48"
              defaultValue="1"
              className="w-full p-2.5 border rounded-xl text-[13px] font-black bg-gray-50 outline-none text-center"
              required
            />
          </div>
        </div>
        <div>
          <label className="text-[10px] font-bold text-gray-500 uppercase block mb-1">
            Descrição da Compra
          </label>
          <input
            type="text"
            name="desc"
            placeholder="Ex: Supermercado, Saldo Anterior..."
            className="w-full p-2.5 border rounded-xl text-[13px] font-bold bg-gray-50 outline-none"
            required
          />
        </div>
        <div>
          <label className="text-[10px] font-bold text-gray-500 uppercase block mb-1">
            Atribuir a um Familiar (Opcional)
          </label>
          <select
            name="memberChoice"
            className="w-full p-2.5 border rounded-xl text-[13px] font-bold bg-gray-50 outline-none"
          >
            <option value="">Deixar Pendente (Sem Dono)</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </div>
        <button
          type="submit"
          className="w-full bg-indigo-600 hover:bg-indigo-700 text-white py-3 rounded-xl text-[12px] font-black uppercase tracking-wider shadow-md mt-2 transition-colors"
        >
          Salvar Lançamento
        </button>
      </form>
    </Modal>
  );
};
