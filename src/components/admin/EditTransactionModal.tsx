import React from 'react';
import { Trash2 } from 'lucide-react';
import { Member, Transaction } from '../../types';
import { formatMoney } from '../../utils/formatters';
import { Modal } from '../Modal';

interface EditTransactionModalProps {
  assignTx: (Omit<Transaction, 'amount'> & { amount: number | string }) | null;
  setAssignTx: React.Dispatch<
    React.SetStateAction<
      (Omit<Transaction, 'amount'> & { amount: number | string }) | null
    >
  >;
  members: Member[];
  assignSelections: string[];
  setAssignSelections: React.Dispatch<React.SetStateAction<string[]>>;
  isCustomSplit: boolean;
  setIsCustomSplit: React.Dispatch<React.SetStateAction<boolean>>;
  customSplitsValues: Record<string, string | number>;
  setCustomSplitsValues: React.Dispatch<
    React.SetStateAction<Record<string, string | number>>
  >;
  onSave: () => void;
  onRequestDelete: (txId: string) => void;
}

export const EditTransactionModal: React.FC<EditTransactionModalProps> = ({
  assignTx,
  setAssignTx,
  members,
  assignSelections,
  setAssignSelections,
  isCustomSplit,
  setIsCustomSplit,
  customSplitsValues,
  setCustomSplitsValues,
  onSave,
  onRequestDelete,
}) => {
  const txAmountNum = assignTx ? parseFloat(String(assignTx.amount)) || 0 : 0;
  const customSplitsSum = assignSelections.reduce(
    (acc, mId) => acc + (parseFloat(String(customSplitsValues[mId])) || 0),
    0
  );
  const splitDiff = txAmountNum - customSplitsSum;

  const handleEqualizeSplits = () => {
    if (assignSelections.length === 0) return;
    const share = txAmountNum / assignSelections.length;
    const next: Record<string, string> = {};
    assignSelections.forEach((id) => {
      next[id] = share.toFixed(2);
    });
    setCustomSplitsValues(next);
  };

  return (
    <Modal
      isOpen={!!assignTx}
      onClose={() => setAssignTx(null)}
      title="Editar Lançamento"
    >
      {assignTx && (
        <div className="space-y-3">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => onRequestDelete(assignTx.id)}
              className="bg-red-50 hover:bg-red-100 text-red-600 p-2.5 rounded-xl border border-red-100 font-bold text-[11px] flex items-center gap-1 transition-colors"
            >
              <Trash2 className="w-4 h-4" /> Excluir
            </button>
            <button
              type="button"
              onClick={onSave}
              className="flex-1 bg-green-600 hover:bg-green-700 text-white p-2.5 rounded-xl font-black text-[12px] shadow-md uppercase transition-colors"
            >
              Salvar Alterações
            </button>
          </div>

          <div className="bg-gray-50 p-2.5 rounded-xl border space-y-2">
            <div className="flex gap-2">
              <input
                value={assignTx.date}
                onChange={(e) =>
                  setAssignTx({ ...assignTx, date: e.target.value })
                }
                className="w-1/3 p-2 border rounded-lg text-[13px] text-center font-bold bg-white outline-none focus:border-indigo-400"
              />
              <div className="w-2/3 flex gap-1">
                <button
                  type="button"
                  onClick={() =>
                    setAssignTx({
                      ...assignTx,
                      amount: -(parseFloat(String(assignTx.amount)) || 0),
                    })
                  }
                  className="px-2.5 bg-gray-200 hover:bg-gray-300 text-gray-800 rounded-lg font-black text-[11px] shrink-0"
                  title="Inverter sinal Positivo / Negativo"
                >
                  +/-
                </button>
                <input
                  type="number"
                  step="0.01"
                  value={assignTx.amount}
                  onChange={(e) =>
                    setAssignTx({ ...assignTx, amount: e.target.value })
                  }
                  className={`w-full p-2 border rounded-lg text-[13px] font-black text-right bg-white outline-none focus:border-indigo-400 ${
                    txAmountNum < 0 ? 'text-green-600' : 'text-indigo-700'
                  }`}
                />
              </div>
            </div>
            <input
              value={assignTx.description}
              onChange={(e) =>
                setAssignTx({ ...assignTx, description: e.target.value })
              }
              className="w-full p-2 border rounded-lg text-[13px] font-bold bg-white outline-none focus:border-indigo-400"
            />
          </div>

          <p className="text-[10px] font-bold text-gray-500 uppercase text-center pt-1">
            Selecione o(s) Dono(s):
          </p>
          <div className="flex flex-wrap gap-1.5 justify-center">
            {members.map((m) => {
              const sel = assignSelections.includes(m.id);
              return (
                <button
                  type="button"
                  key={m.id}
                  onClick={() =>
                    setAssignSelections(
                      sel
                        ? assignSelections.filter((x) => x !== m.id)
                        : [...assignSelections, m.id]
                    )
                  }
                  className={`px-3 py-2 rounded-xl text-[11px] font-bold border-2 transition-all ${
                    sel
                      ? 'border-indigo-600 bg-indigo-50 text-indigo-900 shadow-sm'
                      : 'border-gray-200 bg-white text-gray-500 hover:border-gray-300'
                  }`}
                >
                  {m.name}
                </button>
              );
            })}
          </div>

          {assignSelections.length > 1 && (
            <div className="p-3 bg-indigo-50/50 border border-indigo-100 rounded-xl mt-2 fade-in">
              <div className="flex items-center justify-between gap-2 mb-2">
                <label className="flex items-center gap-2 text-[11px] font-bold text-indigo-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isCustomSplit}
                    onChange={(e) => setIsCustomSplit(e.target.checked)}
                    className="w-4 h-4 rounded text-indigo-600"
                  />
                  Ativar Valores Quebrados (Rateio Manual)
                </label>
                {isCustomSplit && (
                  <button
                    type="button"
                    onClick={handleEqualizeSplits}
                    className="text-[9px] font-black uppercase bg-indigo-100 hover:bg-indigo-200 text-indigo-800 px-2 py-1 rounded-lg shrink-0"
                  >
                    Dividir Igual
                  </button>
                )}
              </div>

              {isCustomSplit && (
                <div className="space-y-1.5 mt-2">
                  {assignSelections.map((mId) => (
                    <div
                      key={mId}
                      className="flex justify-between items-center bg-white p-2 border rounded-lg"
                    >
                      <span className="text-[11px] font-bold text-gray-700">
                        {members.find((m) => m.id === mId)?.name}
                      </span>
                      <div className="flex items-center gap-1">
                        <span className="text-[10px] text-gray-400 font-bold">
                          R$
                        </span>
                        <input
                          type="number"
                          step="0.01"
                          value={customSplitsValues[mId] ?? ''}
                          onChange={(e) =>
                            setCustomSplitsValues({
                              ...customSplitsValues,
                              [mId]: e.target.value,
                            })
                          }
                          className="w-20 p-1 bg-gray-50 border rounded text-[13px] font-black text-right outline-none text-indigo-700"
                          placeholder="0.00"
                        />
                      </div>
                    </div>
                  ))}
                  <div
                    className={`flex justify-between items-center px-2 py-1.5 rounded-lg text-[10px] font-black ${
                      Math.abs(splitDiff) <= 0.02
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border border-amber-200'
                    }`}
                  >
                    <span>Soma do rateio: {formatMoney(customSplitsSum)}</span>
                    <span>
                      {Math.abs(splitDiff) <= 0.02
                        ? 'Bateu 100% ✓'
                        : `Diferença: ${formatMoney(splitDiff)}`}
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </Modal>
  );
};
