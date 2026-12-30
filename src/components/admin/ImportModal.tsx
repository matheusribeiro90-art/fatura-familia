import React, { useMemo } from 'react';
import { Sparkles, CheckCircle2, AlertTriangle, Loader2, Zap } from 'lucide-react';
import {
  ImportFilterType,
  ImportPreviewItem,
  Member,
} from '../../types';
import { formatMoney } from '../../utils/formatters';
import { Modal } from '../Modal';

export interface ImportModalMeta {
  source: 'local' | 'ai';
  officialInvoiceTotal: number | null;
  officialExpensesTotal: number | null;
  detectedInvoiceMonth: string | null;
}

interface ImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedBank: string;
  importTargetMonth: string;
  selectableInvoiceMonths: string[];
  importPreview: ImportPreviewItem[];
  setImportPreview: React.Dispatch<React.SetStateAction<ImportPreviewItem[]>>;
  importFilter: ImportFilterType;
  setImportFilter: (f: ImportFilterType) => void;
  replaceBank: boolean;
  setReplaceBank: (val: boolean) => void;
  members: Member[];
  getBankColor: (bankName?: string) => string;
  onChangeTargetMonth: (month: string) => void;
  onConfirmImport: () => void;
  importMeta?: ImportModalMeta;
  canReanalyzeWithAI?: boolean;
  isReanalyzingAI?: boolean;
  onReanalyzeWithAI?: () => void;
}

export const ImportModal: React.FC<ImportModalProps> = ({
  isOpen,
  onClose,
  selectedBank,
  importTargetMonth,
  selectableInvoiceMonths,
  importPreview,
  setImportPreview,
  importFilter,
  setImportFilter,
  replaceBank,
  setReplaceBank,
  members,
  getBankColor,
  onChangeTargetMonth,
  onConfirmImport,
  importMeta,
  canReanalyzeWithAI,
  isReanalyzingAI,
  onReanalyzeWithAI,
}) => {
  const totalImportGrossPDF = useMemo(
    () =>
      importPreview
        .filter((t) => !t.isPayment)
        .reduce((acc, t) => acc + parseFloat(String(t.amount || 0)), 0),
    [importPreview]
  );

  const totalImportPositiveExpenses = useMemo(
    () =>
      importPreview
        .filter((t) => !t.isPayment && parseFloat(String(t.amount || 0)) > 0)
        .reduce((acc, t) => acc + parseFloat(String(t.amount || 0)), 0),
    [importPreview]
  );

  const totalImportSelected = useMemo(
    () =>
      importPreview
        .filter((t) => t.selected)
        .reduce((acc, t) => acc + parseFloat(String(t.amount || 0)), 0),
    [importPreview]
  );

  const totalImportAlreadyLaunched = useMemo(
    () =>
      importPreview
        .filter((t) => t.isDup && !t.isPayment)
        .reduce((acc, t) => acc + parseFloat(String(t.amount || 0)), 0),
    [importPreview]
  );

  const referenceOfficialTotal =
    importMeta?.officialExpensesTotal ?? importMeta?.officialInvoiceTotal ?? null;

  const matchesOfficialTotal = useMemo(() => {
    if (referenceOfficialTotal === null) return null;
    const diffNet = Math.abs(totalImportGrossPDF - referenceOfficialTotal);
    const diffPos = Math.abs(totalImportPositiveExpenses - referenceOfficialTotal);
    return diffNet <= 0.05 || diffPos <= 0.05;
  }, [referenceOfficialTotal, totalImportGrossPDF, totalImportPositiveExpenses]);

  const monthOptions = useMemo(() => {
    if (
      importTargetMonth &&
      !selectableInvoiceMonths.includes(importTargetMonth)
    ) {
      return [importTargetMonth, ...selectableInvoiceMonths];
    }
    return selectableInvoiceMonths;
  }, [importTargetMonth, selectableInvoiceMonths]);

  const filteredImportPreview = useMemo(() => {
    if (importFilter === 'new') return importPreview.filter((t) => t.selected);
    if (importFilter === 'dup') return importPreview.filter((t) => t.isDup);
    if (importFilter === 'ignored')
      return importPreview.filter((t) => !t.selected);
    return importPreview;
  }, [importPreview, importFilter]);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Conferir Fatura (${selectedBank})`}
    >
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2 bg-gray-50 border border-gray-200 px-2.5 py-1.5 rounded-xl">
          <div className="flex items-center gap-1.5 text-[10px] font-black uppercase">
            {importMeta?.source === 'ai' ? (
              <span className="text-purple-700 flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5" /> Lido com IA
              </span>
            ) : (
              <span className="text-indigo-700 flex items-center gap-1">
                <Zap className="w-3.5 h-3.5" /> Leitura Rápida
              </span>
            )}
          </div>
          {canReanalyzeWithAI && onReanalyzeWithAI && (
            <button
              type="button"
              disabled={isReanalyzingAI}
              onClick={onReanalyzeWithAI}
              className="bg-purple-600 hover:bg-purple-700 disabled:opacity-60 text-white px-2.5 py-1 rounded-lg text-[9px] font-black uppercase flex items-center gap-1 shadow-sm transition-colors"
            >
              {isReanalyzingAI ? (
                <>
                  <Loader2 className="w-3 h-3 animate-spin" /> Analisando...
                </>
              ) : (
                <>
                  <Sparkles className="w-3 h-3" />{' '}
                  {importMeta?.source === 'ai'
                    ? 'Reler com IA'
                    : 'Reanalisar com IA'}
                </>
              )}
            </button>
          )}
        </div>

        <div className="bg-indigo-50 border border-indigo-200 p-2 rounded-xl flex items-center justify-between">
          <div>
            <span className="text-[10px] font-black text-indigo-900 uppercase block">
              Lançar em qual Fatura?
            </span>
            {importMeta?.detectedInvoiceMonth && (
              <span className="text-[8px] font-bold text-indigo-600 block">
                Vencimento detectado no PDF: {importMeta.detectedInvoiceMonth}
              </span>
            )}
          </div>
          <select
            value={importTargetMonth}
            onChange={(e) => onChangeTargetMonth(e.target.value)}
            className="bg-white text-indigo-900 font-black text-[12px] px-3 py-1 rounded-lg border border-indigo-300 outline-none"
          >
            {monthOptions.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="bg-gray-900 text-white p-2.5 rounded-xl shadow-md">
            <span className="text-[8px] uppercase font-bold text-amber-400 block">
              📄 Total Lido da Fatura
            </span>
            <span className="text-[15px] font-black block mt-0.5">
              {formatMoney(totalImportGrossPDF)}
            </span>
            <span className="text-[8px] text-gray-400 block mt-0.5">
              {importPreview.filter((x) => !x.isPayment).length} itens na fatura
            </span>
          </div>

          <div className="bg-indigo-600 text-white p-2.5 rounded-xl shadow-md">
            <span className="text-[8px] uppercase font-bold text-indigo-200 block">
              ✅ A Lançar Agora (Novos)
            </span>
            <span className="text-[15px] font-black block mt-0.5">
              {formatMoney(totalImportSelected)}
            </span>
            <span className="text-[8px] text-indigo-100 block mt-0.5">
              {importPreview.filter((x) => x.selected).length} selecionados
            </span>
          </div>
        </div>

        {referenceOfficialTotal !== null && (
          <div
            className={`px-2.5 py-2 rounded-xl border flex items-center justify-between gap-2 text-[10px] ${
              matchesOfficialTotal
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}
          >
            <div className="flex items-center gap-1.5 min-w-0">
              {matchesOfficialTotal ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              )}
              <div className="truncate">
                <p className="font-black uppercase text-[9px]">
                  {matchesOfficialTotal
                    ? 'Prova Real: Bateu 100% com o PDF'
                    : 'Prova Real: Confira a diferença'}
                </p>
                <p className="text-[9px] opacity-80 truncate">
                  {importMeta?.officialExpensesTotal
                    ? `Despesas do mês no PDF: ${formatMoney(importMeta.officialExpensesTotal)}`
                    : `Total a pagar no PDF: ${formatMoney(referenceOfficialTotal)}`}
                  {importMeta?.officialInvoiceTotal &&
                  importMeta?.officialExpensesTotal &&
                  Math.abs(
                    importMeta.officialInvoiceTotal -
                      importMeta.officialExpensesTotal
                  ) > 0.05
                    ? ` • Fatura a pagar: ${formatMoney(importMeta.officialInvoiceTotal)}`
                    : ''}
                </p>
              </div>
            </div>
          </div>
        )}

        {totalImportAlreadyLaunched > 0.01 && (
          <div className="bg-red-50 border border-red-200 px-2.5 py-1.5 rounded-xl flex justify-between items-center text-[10px]">
            <span className="font-bold text-red-800">
              Parcelas já lançadas anteriormente (desmarcadas):
            </span>
            <span className="font-black text-red-700">
              {formatMoney(totalImportAlreadyLaunched)}
            </span>
          </div>
        )}

        <div className="grid grid-cols-4 gap-1 bg-gray-100 p-1 rounded-xl text-[9px] font-black uppercase">
          <button
            type="button"
            onClick={() => setImportFilter('all')}
            className={`py-1.5 rounded-lg transition-all ${
              importFilter === 'all'
                ? 'bg-white text-gray-900 shadow-sm'
                : 'text-gray-500'
            }`}
          >
            Todos ({importPreview.length})
          </button>
          <button
            type="button"
            onClick={() => setImportFilter('new')}
            className={`py-1.5 rounded-lg transition-all ${
              importFilter === 'new'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-gray-500'
            }`}
          >
            Novos ({importPreview.filter((x) => x.selected).length})
          </button>
          <button
            type="button"
            onClick={() => setImportFilter('dup')}
            className={`py-1.5 rounded-lg transition-all ${
              importFilter === 'dup'
                ? 'bg-red-600 text-white shadow-sm'
                : 'text-gray-500'
            }`}
          >
            Lançados ({importPreview.filter((x) => x.isDup).length})
          </button>
          <button
            type="button"
            onClick={() => setImportFilter('ignored')}
            className={`py-1.5 rounded-lg transition-all ${
              importFilter === 'ignored'
                ? 'bg-gray-800 text-white shadow-sm'
                : 'text-gray-500'
            }`}
          >
            Ocultos ({importPreview.filter((x) => !x.selected).length})
          </button>
        </div>

        <div className="flex justify-between items-center px-1">
          <label className="flex items-center gap-2 text-[10px] font-bold text-red-700 bg-red-50 px-2 py-1.5 rounded-lg border border-red-100 cursor-pointer">
            <input
              type="checkbox"
              checked={replaceBank}
              onChange={(e) => setReplaceBank(e.target.checked)}
              className="w-4 h-4 rounded text-red-600"
            />
            Substituir fatura atual
          </label>
          <button
            type="button"
            onClick={() => {
              const allSel = importPreview.every((x) => x.selected);
              setImportPreview(
                importPreview.map((x) => ({ ...x, selected: !allSel }))
              );
            }}
            className="text-[10px] font-bold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 px-2.5 py-1.5 rounded-lg transition-colors"
          >
            Inverter Seleção
          </button>
        </div>

        <div className="max-h-56 overflow-y-auto space-y-1 pr-1 custom-scroll">
          {filteredImportPreview.length === 0 ? (
            <div className="text-center py-6 bg-gray-50 rounded-xl border border-dashed p-3">
              <p className="text-[11px] font-bold text-gray-600">
                Nenhum item neste filtro.
              </p>
            </div>
          ) : (
            filteredImportPreview.map((t) => {
              const origIdx = importPreview.findIndex(
                (item) => item.id === t.id
              );
              return (
                <div
                  key={t.id}
                  className={`p-2 border rounded-lg flex items-center gap-2 text-[11px] ${
                    t.selected
                      ? 'bg-white border-gray-200'
                      : 'bg-gray-100 opacity-65 border-transparent'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={t.selected}
                    onChange={(e) => {
                      const up = [...importPreview];
                      up[origIdx] = {
                        ...up[origIdx],
                        selected: e.target.checked,
                      };
                      setImportPreview(up);
                    }}
                    className="w-5 h-5 rounded text-indigo-600 shrink-0"
                  />
                  <div className="truncate flex-1">
                    <div className="flex items-center gap-1 flex-wrap">
                      <p
                        className={`font-bold truncate ${
                          t.isDup ? 'line-through text-red-500' : ''
                        }`}
                        style={
                          !t.isDup
                            ? { color: getBankColor(selectedBank) }
                            : undefined
                        }
                      >
                        {t.description}
                      </p>
                      {t.isDup && (
                        <span className="bg-red-100 text-red-600 text-[8px] font-black px-1.5 py-0.5 rounded uppercase shrink-0">
                          JÁ LANÇADO
                        </span>
                      )}
                      {t.isPayment && (
                        <span className="bg-amber-100 text-amber-800 text-[8px] font-black px-1.5 py-0.5 rounded uppercase shrink-0">
                          PAGTO ANTERIOR (IGNORADO)
                        </span>
                      )}
                      {t.isRefund && (
                        <span className="bg-green-100 text-green-700 text-[8px] font-black px-1.5 py-0.5 rounded uppercase shrink-0">
                          ESTORNO (-)
                        </span>
                      )}
                    </div>
                    <div className="flex gap-1 items-center mt-0.5">
                      <span className="text-[9px] text-gray-400">{t.date}</span>
                      {t.assignedTo && (
                        <span className="text-[8px] bg-green-50 text-green-700 px-1 rounded font-bold">
                          Auto:{' '}
                          {members.find((m) => m.id === t.assignedTo)?.name}
                        </span>
                      )}
                      {t.forward?.length > 0 && (
                        <span className="text-[8px] bg-indigo-50 text-indigo-600 px-1 rounded font-bold">
                          +{t.forward.length} parc.
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const up = [...importPreview];
                      const flipped = -parseFloat(String(up[origIdx].amount));
                      up[origIdx] = {
                        ...up[origIdx],
                        amount: flipped,
                        isRefund: flipped < 0,
                        forward: up[origIdx].forward
                          ? up[origIdx].forward.map((f) => ({
                              ...f,
                              amount: flipped,
                            }))
                          : [],
                      };
                      setImportPreview(up);
                    }}
                    className={`font-black shrink-0 px-1.5 py-0.5 rounded border text-[11px] ${
                      t.amount < 0
                        ? 'text-green-700 bg-green-50 border-green-200'
                        : 'text-gray-900 bg-gray-50 border-gray-200'
                    }`}
                    title="Toque se quiser inverter o sinal (+ / -)"
                  >
                    {formatMoney(t.amount)}
                  </button>
                </div>
              );
            })
          )}
        </div>

        <button
          type="button"
          onClick={onConfirmImport}
          className="w-full bg-indigo-600 hover:bg-indigo-700 text-white py-3 rounded-xl font-black text-[12px] uppercase shadow-md transition-colors"
        >
          OK - Lançar {importPreview.filter((x) => x.selected).length} Novos (
          {formatMoney(totalImportSelected)})
        </button>
      </div>
    </Modal>
  );
};
