import React, { useState } from 'react';
import { X, Trash2, Copy } from 'lucide-react';
import { BankConfig, ConfirmActionState, GroupData } from '../../types';
import { copyTextToClipboard } from '../../utils/formatters';

interface ConfigTabProps {
  group: GroupData;
  banks: BankConfig[];
  setBanks: React.Dispatch<React.SetStateAction<BankConfig[]>>;
  updateGroupData: (up: Partial<GroupData>) => Promise<void>;
  setConfirmAction: (action: ConfirmActionState | null) => void;
  onNotify: (text: string, variant?: 'success' | 'error' | 'info') => void;
}

export const ConfigTab: React.FC<ConfigTabProps> = ({
  group,
  banks,
  setBanks,
  updateGroupData,
  setConfirmAction,
  onNotify,
}) => {
  const [newMemberName, setNewMemberName] = useState('');
  const [newBankName, setNewBankName] = useState('');
  const [newBankColor, setNewBankColor] = useState('#8b5cf6');

  const handleCopyCode = async () => {
    if (!group.shortCode) return;
    const ok = await copyTextToClipboard(group.shortCode);
    if (ok) onNotify(`Código ${group.shortCode} copiado!`);
  };

  return (
    <div className="space-y-4">
      <div className="glass-card p-4 rounded-xl border border-gray-200">
        <h3 className="font-bold text-[12px] mb-1 text-gray-800">
          Familiares e Cartões
        </h3>
        <p className="text-[9px] text-gray-500 mb-3 font-bold">
          O robô marca as compras sozinho se você preencher os finais dos
          cartões!
        </p>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const cleanName = newMemberName.trim();
            if (!cleanName) return;
            await updateGroupData({
              members: [
                ...(group.members || []),
                { id: crypto.randomUUID(), name: cleanName },
              ],
            });
            setNewMemberName('');
            onNotify(`Familiar "${cleanName}" adicionado!`);
          }}
          className="flex gap-2 mb-3"
        >
          <input
            value={newMemberName}
            onChange={(e) => setNewMemberName(e.target.value)}
            placeholder="Novo familiar..."
            className="flex-1 border p-2 rounded-lg text-[13px] outline-none bg-white focus:border-indigo-400"
          />
          <button
            type="submit"
            className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 rounded-lg text-[11px] font-bold transition-colors"
          >
            Add
          </button>
        </form>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {(group.members || []).map((m) => (
            <div
              key={m.id}
              className="bg-white p-3 rounded-lg border shadow-sm flex flex-col relative"
            >
              <button
                type="button"
                onClick={() =>
                  setConfirmAction({
                    message: `Excluir o familiar ${m.name}?`,
                    onConfirm: async () => {
                      await updateGroupData({
                        members: (group.members || []).filter(
                          (x) => x.id !== m.id
                        ),
                      });
                      setConfirmAction(null);
                      onNotify(`Familiar "${m.name}" removido.`);
                    },
                  })
                }
                className="absolute top-2 right-2 text-red-400 hover:text-red-600"
                title={`Excluir ${m.name}`}
              >
                <X className="w-4 h-4" />
              </button>
              <span className="text-[13px] font-black text-gray-800 mb-2 truncate pr-6">
                {m.name}
              </span>

              <p className="text-[9px] font-bold text-gray-500 mb-0.5">
                Finais do cartão (separe por vírgula):
              </p>
              <input
                type="text"
                placeholder="Ex: 3163, 1234"
                defaultValue={m.cardEndings || ''}
                onBlur={async (e) => {
                  if (e.target.value !== (m.cardEndings || '')) {
                    await updateGroupData({
                      members: (group.members || []).map((x) =>
                        x.id === m.id
                          ? { ...x, cardEndings: e.target.value }
                          : x
                      ),
                    });
                    onNotify(`Finais de cartão de ${m.name} salvos!`);
                  }
                }}
                className="text-[13px] p-2 border rounded-md bg-gray-50 focus:bg-white focus:border-indigo-400 outline-none mb-2 text-gray-700 font-mono w-full"
              />

              <div className="flex justify-between items-center mt-1">
                <span className="text-[9px] font-bold text-gray-400 uppercase">
                  Enviar código:
                </span>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="text-[12px] font-mono font-black text-indigo-700 bg-indigo-50 hover:bg-indigo-100 py-1 px-2 rounded border border-indigo-100 flex items-center gap-1 transition-colors"
                  title="Copiar código da família"
                >
                  {group.shortCode} <Copy className="w-3 h-3" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="glass-card p-4 rounded-xl border border-gray-200">
        <h3 className="font-bold text-[12px] mb-2 text-gray-800">
          Gerenciar Bancos/Cores
        </h3>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const cleanBank = newBankName.trim();
            if (!cleanBank) return;
            const nextB = [...banks, { name: cleanBank, color: newBankColor }];
            await updateGroupData({ banks: nextB });
            setNewBankName('');
            setBanks(nextB);
            onNotify(`Cartão "${cleanBank}" adicionado!`);
          }}
          className="flex gap-2 mb-3"
        >
          <input
            type="color"
            value={newBankColor}
            onChange={(e) => setNewBankColor(e.target.value)}
            className="w-10 h-10 rounded cursor-pointer border p-0.5 bg-white shrink-0"
          />
          <input
            value={newBankName}
            onChange={(e) => setNewBankName(e.target.value)}
            placeholder="Nome do Cartão"
            className="flex-1 border p-2 rounded-lg text-[13px] outline-none bg-white focus:border-indigo-400"
          />
          <button
            type="submit"
            className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 rounded-lg text-[11px] font-bold transition-colors"
          >
            Add
          </button>
        </form>
        <div className="flex flex-wrap gap-2">
          {banks.map((b) => (
            <div
              key={b.name}
              className="bg-white px-3 py-2 rounded-lg border flex items-center gap-2 shadow-sm"
            >
              <input
                type="color"
                value={b.color || '#6366f1'}
                onChange={async (e) => {
                  const newColor = e.target.value;
                  const nb = banks.map((x) =>
                    x.name === b.name ? { ...x, color: newColor } : x
                  );
                  setBanks(nb);
                  await updateGroupData({ banks: nb });
                }}
                className="w-5 h-5 rounded-full cursor-pointer border-0 p-0 bg-transparent"
                title={`Trocar cor do ${b.name}`}
              />
              <span
                className="text-[12px] font-black"
                style={{ color: b.color || '#6366f1' }}
              >
                {b.name}
              </span>
              <button
                type="button"
                onClick={() => {
                  const nb = banks.filter((x) => x.name !== b.name);
                  updateGroupData({ banks: nb });
                  setBanks(nb);
                  onNotify(`Cartão "${b.name}" removido.`);
                }}
                className="text-red-400 hover:text-red-600 ml-1"
                title={`Remover ${b.name}`}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
