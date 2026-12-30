import React from 'react';
import { Modal } from '../Modal';

interface PasteInvoiceModalProps {
  isOpen: boolean;
  onClose: () => void;
  pasteRawText: string;
  setPasteRawText: (text: string) => void;
  onSubmit: (e: React.FormEvent) => void;
}

export const PasteInvoiceModal: React.FC<PasteInvoiceModalProps> = ({
  isOpen,
  onClose,
  pasteRawText,
  setPasteRawText,
  onSubmit,
}) => {
  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Colar Texto da Fatura">
      <form onSubmit={onSubmit} className="space-y-3">
        <div className="bg-indigo-50 border border-indigo-100 p-2.5 rounded-xl text-[10px] text-indigo-900 font-medium">
          Se o PDF for apenas um boleto bancário sem lista ou estiver protegido,
          copie as linhas de compras do PDF/App do Banco (Inter, Nubank, etc.) e
          cole abaixo:
        </div>
        <textarea
          rows={6}
          value={pasteRawText}
          onChange={(e) => setPasteRawText(e.target.value)}
          placeholder={
            'Exemplo:\n12 de set. 2026 SUPERMERCADO R$ 150,00\n15/09 FARMACIA Parcela 01 de 03 R$ 90,00'
          }
          className="w-full p-2.5 border rounded-xl text-[11px] font-mono bg-gray-50 focus:bg-white focus:border-indigo-400 outline-none"
          required
        />
        <button
          type="submit"
          className="w-full bg-indigo-600 hover:bg-indigo-700 text-white py-3 rounded-xl text-[12px] font-black uppercase shadow-md transition-colors"
        >
          Analisar Compras Coladas
        </button>
      </form>
    </Modal>
  );
};
