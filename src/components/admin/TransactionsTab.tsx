import React from 'react';
import {
  Upload,
  ClipboardPaste,
  PlusCircle,
  CheckSquare,
  AlertCircle,
  CheckCircle,
  Search,
  X,
  Loader2,
  Sparkles,
  Zap,
} from 'lucide-react';
import { BankConfig, Member, Transaction } from '../../types';
import { formatMoney, getCurrentMonthStr } from '../../utils/formatters';

interface TransactionsTabProps {
  selectedMonth: string;
  selectedBank: string;
  setSelectedBank: (bank: string) => void;
  banks: BankConfig[];
  members: Member[];
  filterBank: string;
  setFilterBank: (bank: string) => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  isParsingFile: boolean;
  useAIImport: boolean;
  setUseAIImport: (v: boolean) => void;
  isBulkMode: boolean;
  setIsBulkMode: (v: boolean) => void;
  bulkSelection: string[];
  setBulkSelection: React.Dispatch<React.SetStateAction<string[]>>;
  cardTxs: Transaction[];
  unassignedTxs: Transaction[];
  assignedTxs: Transaction[];
  negativeNonRefundTxs: Transaction[];
  bankTotals: Record<string, number>;
  getBankColor: (bank?: string) => string;
  onFileUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onOpenPasteModal: () => void;
  onOpenManualModal: () => void;
  onFixNegativePurchases: () => void;
  onBulkDelete: () => void;
  onOpenEditTransaction: (tx: Transaction) => void;
}

export const TransactionsTab: React.FC<TransactionsTabProps> = ({
  selectedMonth,
  selectedBank,
  setSelectedBank,
  banks,
  members,
  filterBank,
  setFilterBank,
  searchQuery,
  setSearchQuery,
  isParsingFile,
  useAIImport,
  setUseAIImport,
  isBulkMode,
  setIsBulkMode,
  bulkSelection,
  setBulkSelection,
  cardTxs,
  unassignedTxs,
  assignedTxs,
  negativeNonRefundTxs,
  bankTotals,
  getBankColor,
  onFileUpload,
  onOpenPasteModal,
  onOpenManualModal,
  onFixNegativePurchases,
  onBulkDelete,
  onOpenEditTransaction,
}) => {
  const toggleBulkId = (id: string, checked: boolean) => {
    if (checked) setBulkSelection([...bulkSelection, id]);
    else setBulkSelection(bulkSelection.filter((x) => x !== id));
  };

  return (
    <div className="space-y-3">
      <div className="glass-card p-3.5 rounded-2xl flex flex-col gap-2.5 border border-gray-200">
        <div className="flex justify-between items-center gap-2">
          <div className="flex-1 min-w-0">
            <h3 className="text-[10px] font-bold text-gray-500 uppercase truncate">
              Importar Fatura p/{' '}
              {selectedMonth === 'Todos' ? getCurrentMonthStr() : selectedMonth}
            </h3>
            <select
              value={selectedBank}
              onChange={(e) => setSelectedBank(e.target.value)}
              className="text-[12px] font-bold p-2 bg-gray-100 rounded-lg mt-1 outline-none w-full border"
            >
              {banks.map((b) => (
                <option key={b.name} value={b.name}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex gap-1.5 shrink-0 mt-3">
            <label
              className={`${
                useAIImport
                  ? 'bg-purple-600 hover:bg-purple-700'
                  : 'bg-indigo-600 hover:bg-indigo-700'
              } text-white px-3 py-2.5 rounded-xl cursor-pointer shadow-md transition-all active:scale-95 flex items-center gap-1.5 text-[11px] font-bold ${
                isParsingFile ? 'opacity-70 pointer-events-none' : ''
              }`}
            >
              {isParsingFile ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : useAIImport ? (
                <Sparkles className="w-4 h-4" />
              ) : (
                <Upload className="w-4 h-4" />
              )}
              {isParsingFile
                ? useAIImport
                  ? 'IA lendo...'
                  : 'Lendo...'
                : useAIImport
                ? 'PDF c/ IA'
                : 'PDF/CSV'}
              <input
                type="file"
                className="hidden"
                accept=".pdf,.csv"
                onChange={onFileUpload}
                disabled={isParsingFile}
              />
            </label>
            <button
              type="button"
              onClick={onOpenPasteModal}
              className="bg-gray-800 hover:bg-gray-900 text-white px-3 py-2.5 rounded-xl shadow-md transition-all active:scale-95 flex items-center gap-1 text-[11px] font-bold"
              title="Colar texto copiado da fatura ou app do banco"
            >
              <ClipboardPaste className="w-4 h-4" /> Colar
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-gray-100">
          <span className="text-[9px] font-bold text-gray-500 uppercase tracking-wide">
            Motor de leitura PDF:
          </span>
          <div className="flex bg-gray-100 p-0.5 rounded-lg border border-gray-200 text-[9px] font-black uppercase">
            <button
              type="button"
              onClick={() => setUseAIImport(false)}
              className={`px-2 py-1 rounded-md flex items-center gap-1 transition-all ${
                !useAIImport
                  ? 'bg-white text-indigo-700 shadow-sm'
                  : 'text-gray-500 hover:text-gray-700'
              }`}
            >
              <Zap className="w-3 h-3" /> Rápido
            </button>
            <button
              type="button"
              onClick={() => setUseAIImport(true)}
              className={`px-2 py-1 rounded-md flex items-center gap-1 transition-all ${
                useAIImport
                  ? 'bg-purple-600 text-white shadow-sm'
                  : 'text-gray-500 hover:text-gray-700'
              }`}
            >
              <Sparkles className="w-3 h-3" /> Com IA
            </button>
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={onOpenManualModal}
        className="w-full bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-200 py-3 px-4 rounded-2xl font-black text-[11px] uppercase tracking-wider shadow-sm flex items-center justify-center gap-2 transition-all active:scale-95"
      >
        <PlusCircle className="w-4 h-4 text-indigo-600" />
        Novo Lançamento Manual
      </button>

      {negativeNonRefundTxs.length > 0 && (
        <div className="bg-amber-50 border border-amber-300 p-3 rounded-2xl flex items-center justify-between gap-2 shadow-sm">
          <div>
            <p className="text-[10px] font-black text-amber-900 uppercase">
              ⚠️ {negativeNonRefundTxs.length} compras com sinal negativo (-)
            </p>
            <p className="text-[9px] text-amber-800 font-medium">
              Compras negativas abatem em vez de somar na fatura. Corrija com 1
              toque:
            </p>
          </div>
          <button
            type="button"
            onClick={onFixNegativePurchases}
            className="bg-amber-600 hover:bg-amber-700 text-white px-3 py-2 rounded-xl text-[10px] font-black uppercase shrink-0 shadow transition-colors"
          >
            Tornar Positivos (+)
          </button>
        </div>
      )}

      <div className="flex justify-between items-center px-1 pt-1 gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <h3 className="font-bold text-gray-700 text-[12px] shrink-0">
            Lançamentos
          </h3>
          <select
            value={filterBank}
            onChange={(e) => setFilterBank(e.target.value)}
            className="text-[10px] font-bold p-1.5 bg-white rounded outline-none border text-gray-600 max-w-[140px]"
          >
            <option value="Todos">Todos os Cartões</option>
            {banks.map((b) => (
              <option key={b.name} value={b.name}>
                {b.name}
              </option>
            ))}
          </select>
        </div>
        {isBulkMode ? (
          <div className="flex gap-1 shrink-0">
            <button
              type="button"
              onClick={() =>
                setBulkSelection(
                  bulkSelection.length === cardTxs.length
                    ? []
                    : cardTxs.map((t) => t.id)
                )
              }
              className="bg-indigo-100 text-indigo-700 px-3 py-1.5 rounded-lg text-[10px] font-bold"
            >
              Todos
            </button>
            <button
              type="button"
              onClick={onBulkDelete}
              className="bg-red-500 text-white px-3 py-1.5 rounded-lg text-[10px] font-bold shadow"
            >
              Apagar ({bulkSelection.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setIsBulkMode(false);
                setBulkSelection([]);
              }}
              className="bg-gray-200 text-gray-700 px-3 py-1.5 rounded-lg text-[10px] font-bold"
            >
              X
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setIsBulkMode(true)}
            className="bg-gray-200 hover:bg-gray-300 text-gray-700 px-3 py-1.5 rounded-lg text-[10px] font-bold flex items-center gap-1 shrink-0 transition-colors"
          >
            <CheckSquare className="w-3 h-3" /> Sel. Vários
          </button>
        )}
      </div>

      {cardTxs.length > 0 && (
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filtrar por loja, final do cartão, familiar ou data..."
            className="w-full pl-8 pr-8 py-2 bg-white border border-gray-200 rounded-xl text-[11px] font-semibold outline-none focus:border-indigo-400"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {Object.keys(bankTotals).length > 0 && (
        <div className="flex gap-2 overflow-x-auto hide-scroll mb-2 px-1">
          {Object.entries(bankTotals).map(([b, total]) => {
            const bColor = getBankColor(b);
            return (
              <div
                key={b}
                style={{ borderColor: bColor, backgroundColor: `${bColor}12` }}
                className="px-2.5 py-1.5 rounded-lg border-2 shadow-sm shrink-0 flex items-center gap-1.5"
              >
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: bColor }}
                />
                <span
                  className="text-[9px] font-black uppercase"
                  style={{ color: bColor }}
                >
                  {b}
                </span>
                <span className="text-[11px] font-black text-gray-900">
                  {formatMoney(total)}
                </span>
              </div>
            );
          })}
        </div>
      )}

      <div className="mb-4">
        <h4 className="text-[10px] font-black text-orange-600 mb-2 uppercase flex items-center gap-1 bg-orange-50 p-2 rounded-lg border border-orange-100">
          <AlertCircle className="w-3.5 h-3.5" /> Pendentes (
          {unassignedTxs.length})
        </h4>
        <div className="space-y-1.5">
          {unassignedTxs.length === 0 ? (
            <p className="text-center text-gray-400 text-[11px] py-2">
              {searchQuery ? 'Nenhuma pendente nesta busca.' : 'Tudo identificado!'}
            </p>
          ) : (
            unassignedTxs.map((t) => {
              const bColor = getBankColor(t.bank);
              return (
                <div
                  key={t.id}
                  style={{ borderLeftColor: bColor, borderLeftWidth: '5px' }}
                  className="bg-white p-2.5 rounded-xl shadow-sm border flex items-center gap-2 hover:border-gray-300 transition-colors"
                >
                  {isBulkMode && (
                    <input
                      type="checkbox"
                      checked={bulkSelection.includes(t.id)}
                      onChange={(e) => toggleBulkId(t.id, e.target.checked)}
                      className="w-5 h-5 rounded border-gray-300 shrink-0 text-indigo-600 focus:ring-indigo-500"
                    />
                  )}
                  <div
                    className="flex-1 flex justify-between items-center overflow-hidden cursor-pointer"
                    onClick={() => {
                      if (!isBulkMode) onOpenEditTransaction(t);
                    }}
                  >
                    <div className="truncate pr-2">
                      <p
                        className="font-black text-[11px] truncate"
                        style={{ color: bColor }}
                      >
                        {t.description}
                      </p>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span
                          className="text-[8px] font-black px-1.5 py-0.5 rounded uppercase text-white"
                          style={{ backgroundColor: bColor }}
                        >
                          {t.bank}
                        </span>
                        <span className="text-[9px] text-gray-500">
                          {t.date}
                        </span>
                        <span className="text-[9px] text-orange-500 font-bold">
                          • Sem Dono
                        </span>
                      </div>
                    </div>
                    <div
                      className={`font-black text-[13px] shrink-0 ${
                        parseFloat(String(t.amount)) < 0
                          ? 'text-green-600'
                          : 'text-gray-900'
                      }`}
                    >
                      {formatMoney(t.amount)}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      <div>
        <h4 className="text-[10px] font-black text-green-600 mb-2 uppercase flex items-center gap-1 bg-green-50 p-2 rounded-lg border border-green-100">
          <CheckCircle className="w-3.5 h-3.5" /> Identificados (
          {assignedTxs.length})
        </h4>
        <div className="space-y-1.5">
          {assignedTxs.length === 0 ? (
            <p className="text-center text-gray-400 text-[11px] py-2">
              {searchQuery
                ? 'Nenhum lançamento identificado nesta busca.'
                : 'Nenhum lançamento identificado.'}
            </p>
          ) : (
            assignedTxs.map((t) => {
              const bColor = getBankColor(t.bank);
              return (
                <div
                  key={t.id}
                  style={{ borderLeftColor: bColor, borderLeftWidth: '5px' }}
                  className="bg-white p-2.5 rounded-xl shadow-sm border flex items-center gap-2 hover:border-gray-300 transition-colors"
                >
                  {isBulkMode && (
                    <input
                      type="checkbox"
                      checked={bulkSelection.includes(t.id)}
                      onChange={(e) => toggleBulkId(t.id, e.target.checked)}
                      className="w-5 h-5 rounded border-gray-300 shrink-0 text-indigo-600 focus:ring-indigo-500"
                    />
                  )}
                  <div
                    className="flex-1 flex justify-between items-center overflow-hidden cursor-pointer"
                    onClick={() => {
                      if (!isBulkMode) onOpenEditTransaction(t);
                    }}
                  >
                    <div className="truncate pr-2">
                      <p
                        className="font-black text-[11px] truncate"
                        style={{ color: bColor }}
                      >
                        {t.description}
                      </p>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span
                          className="text-[8px] font-black px-1.5 py-0.5 rounded uppercase text-white"
                          style={{ backgroundColor: bColor }}
                        >
                          {t.bank}
                        </span>
                        <span className="text-[9px] text-gray-500">
                          {t.date}{' '}
                          {t.splits && t.splits.length > 0
                            ? `• Rateio (${t.splits.length})`
                            : t.assignedTo
                            ? `• 👤 ${
                                members.find((m) => m.id === t.assignedTo)?.name
                              }`
                            : ''}
                        </span>
                      </div>
                    </div>
                    <div
                      className={`font-black text-[13px] shrink-0 ${
                        parseFloat(String(t.amount)) < 0
                          ? 'text-green-600'
                          : 'text-gray-900'
                      }`}
                    >
                      {formatMoney(t.amount)}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
