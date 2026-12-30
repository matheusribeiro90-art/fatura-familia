import React, { useState, useEffect, useMemo } from 'react';
import { Crown, Archive, Lock, Unlock, Copy } from 'lucide-react';
import {
  AdminTabType,
  BankConfig,
  ConfirmActionState,
  GroupData,
  ImportFilterType,
  ImportPreviewItem,
  Payment,
  PaymentModalState,
  ToastVariant,
  Transaction,
  ZeroedMonthSummary,
} from '../../types';
import {
  DEFAULT_BANKS,
  copyTextToClipboard,
  formatMoney,
  generateCode,
  getCurrentMonthStr,
  getTxMonth,
  normalizeString,
  parseMonthStr,
  resolveBankColor,
} from '../../utils/formatters';
import {
  parseCSV,
  parseInvoiceLines,
  parsePDFWithAI,
  readPDFContent,
} from '../../utils/invoiceParser';
import {
  buildImportPreview,
  calculateMemberTotals,
} from '../../utils/calculations';
import { Modal } from '../Modal';
import { TransactionsTab } from './TransactionsTab';
import { SummaryTab } from './SummaryTab';
import { LoansTab } from './LoansTab';
import { ConfigTab } from './ConfigTab';
import { ZeroedMonthsModal } from './ZeroedMonthsModal';
import { PasteInvoiceModal } from './PasteInvoiceModal';
import { ManualTransactionModal } from './ManualTransactionModal';
import { ImportModal, ImportModalMeta } from './ImportModal';
import { EditTransactionModal } from './EditTransactionModal';
import { PaymentModal } from './PaymentModal';
import { RenegotiateModal } from './RenegotiateModal';

interface AdminDashboardProps {
  group: GroupData;
  updateGroupData: (up: Partial<GroupData>) => Promise<void>;
  onNotify: (text: string, variant?: ToastVariant) => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  group,
  updateGroupData,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTabType>('transactions');
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonthStr());

  const [banks, setBanks] = useState<BankConfig[]>(() => {
    const existing = group.banks || DEFAULT_BANKS;
    const hasMP = existing.some(
      (b) => b.name.toLowerCase() === 'mercado pago'
    );
    return hasMP
      ? existing
      : [...existing, { name: 'Mercado Pago', color: '#009ee3' }];
  });

  useEffect(() => {
    if (group.banks && group.banks.length > 0) {
      const hasMP = group.banks.some(
        (b) => b.name.toLowerCase() === 'mercado pago'
      );
      setBanks(
        hasMP
          ? group.banks
          : [...group.banks, { name: 'Mercado Pago', color: '#009ee3' }]
      );
    }
  }, [group.banks]);

  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isPasteModalOpen, setIsPasteModalOpen] = useState(false);
  const [pasteRawText, setPasteRawText] = useState('');
  const [importTargetMonth, setImportTargetMonth] = useState(
    getCurrentMonthStr()
  );
  const [importFilter, setImportFilter] = useState<ImportFilterType>('all');
  const [isParsingFile, setIsParsingFile] = useState(false);
  const [useAIImport, setUseAIImport] = useState(false);
  const [lastUploadedPDF, setLastUploadedPDF] = useState<File | null>(null);
  const [isReanalyzingAI, setIsReanalyzingAI] = useState(false);
  const [importMeta, setImportMeta] = useState<ImportModalMeta>({
    source: 'local',
    officialInvoiceTotal: null,
    officialExpensesTotal: null,
    detectedInvoiceMonth: null,
  });

  const [isManualModalOpen, setIsManualModalOpen] = useState(false);
  const [isRenegotiateModalOpen, setIsRenegotiateModalOpen] = useState(false);
  const [isZeroedAdminModalOpen, setIsZeroedAdminModalOpen] = useState(false);
  const [importPreview, setImportPreview] = useState<ImportPreviewItem[]>([]);
  const [selectedBank, setSelectedBank] = useState(banks[0]?.name || 'Cartão');
  const [replaceBank, setReplaceBank] = useState(false);

  const [assignTx, setAssignTx] = useState<
    (Omit<Transaction, 'amount'> & { amount: number | string }) | null
  >(null);
  const [assignSelections, setAssignSelections] = useState<string[]>([]);
  const [isCustomSplit, setIsCustomSplit] = useState(false);
  const [customSplitsValues, setCustomSplitsValues] = useState<
    Record<string, string | number>
  >({});

  const [bulkSelection, setBulkSelection] = useState<string[]>([]);
  const [isBulkMode, setIsBulkMode] = useState(false);
  const [paymentModal, setPaymentModal] = useState<PaymentModalState>({
    open: false,
    memberId: null,
    type: 'cartao',
    amount: '',
    loanId: null,
  });
  const [confirmAction, setConfirmAction] =
    useState<ConfirmActionState | null>(null);

  const [filterBank, setFilterBank] = useState('Todos');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (group && !group.shortCode) {
      updateGroupData({ shortCode: generateCode(6) });
    }
  }, [group?.shortCode]);

  const getBankColor = (bName?: string) => resolveBankColor(bName, banks);

  const { availableMonths, zeroedAdminMonths, selectableInvoiceMonths } =
    useMemo(() => {
      const now = new Date();
      const curMonthStr = getCurrentMonthStr();
      const curDateObj = parseMonthStr(curMonthStr);
      const minWindowDate = new Date(now.getFullYear(), now.getMonth() - 3, 1);

      const monthStats: Record<
        string,
        { total: number; paid: number; txCount: number }
      > = {};
      const ensureMonth = (m: string) => {
        if (!m) return;
        if (!monthStats[m]) monthStats[m] = { total: 0, paid: 0, txCount: 0 };
      };

      for (let offset = -3; offset <= 12; offset++) {
        const d = new Date(now.getFullYear(), now.getMonth() + offset, 1);
        ensureMonth(
          `${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`
        );
      }

      (group.transactions || []).forEach((tx) => {
        const m = getTxMonth(tx);
        if (!m) return;
        ensureMonth(m);
        monthStats[m].total += parseFloat(String(tx.amount || 0));
        monthStats[m].txCount += 1;
      });

      (group.payments || []).forEach((p) => {
        if (!p.month) return;
        ensureMonth(p.month);
        monthStats[p.month].paid += parseFloat(String(p.amount || 0));
      });

      const zeroedList: ZeroedMonthSummary[] = [];
      const activeList: string[] = [];

      Object.keys(monthStats)
        .sort((a, b) => parseMonthStr(a).getTime() - parseMonthStr(b).getTime())
        .forEach((m) => {
          const dObj = parseMonthStr(m);
          const st = monthStats[m];
          const remaining = st.total - st.paid;
          const isPastAndZeroed =
            dObj < curDateObj && st.txCount > 0 && remaining <= 0.05;

          if (isPastAndZeroed) {
            zeroedList.push({
              month: m,
              total: st.total,
              paid: st.paid,
              txCount: st.txCount,
            });
            if (m === selectedMonth) {
              activeList.push(m);
            }
          } else if (dObj >= minWindowDate || st.txCount > 0) {
            activeList.push(m);
          }
        });

      const launchMonths: string[] = [];
      for (let offset = -3; offset <= 12; offset++) {
        const d = new Date(now.getFullYear(), now.getMonth() + offset, 1);
        launchMonths.push(
          `${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`
        );
      }

      return {
        availableMonths: ['Todos', ...activeList],
        zeroedAdminMonths: zeroedList.reverse(),
        selectableInvoiceMonths: launchMonths,
      };
    }, [group.transactions, group.payments, selectedMonth]);

  const { cardTxs, loanTxs } = useMemo(() => {
    const c: Transaction[] = [];
    const l: Transaction[] = [];
    (group.transactions || []).forEach((tx) => {
      const m = getTxMonth(tx);
      if (selectedMonth === 'Todos' || m === selectedMonth) {
        if (tx.bank === 'Empréstimo' || tx.type === 'loan') l.push(tx);
        else if (filterBank === 'Todos' || tx.bank === filterBank) c.push(tx);
      }
    });
    return { cardTxs: c, loanTxs: l };
  }, [group.transactions, selectedMonth, filterBank]);

  const filteredCardTxs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return cardTxs;
    return cardTxs.filter((t) => {
      const ownerName =
        group.members?.find((m) => m.id === t.assignedTo)?.name || '';
      return (
        (t.description || '').toLowerCase().includes(q) ||
        (t.bank || '').toLowerCase().includes(q) ||
        (t.date || '').toLowerCase().includes(q) ||
        ownerName.toLowerCase().includes(q)
      );
    });
  }, [cardTxs, searchQuery, group.members]);

  const negativeNonRefundTxs = useMemo(
    () =>
      cardTxs.filter(
        (t) =>
          parseFloat(String(t.amount)) < 0 &&
          !/\b(?:estorno|devolu[çc][ãa]o|cr[ée]dito|desconto)\b/i.test(
            t.description || ''
          )
      ),
    [cardTxs]
  );

  const fixNegativePurchases = async () => {
    const negIds = new Set(negativeNonRefundTxs.map((t) => t.id));
    const updated = (group.transactions || []).map((tx) => {
      if (negIds.has(tx.id)) {
        return {
          ...tx,
          amount: Math.abs(parseFloat(String(tx.amount)) || 0),
          splits: tx.splits
            ? tx.splits.map((s) => ({
                ...s,
                amount: Math.abs(parseFloat(String(s.amount)) || 0),
              }))
            : null,
        };
      }
      return tx;
    });
    await updateGroupData({ transactions: updated });
    onNotify('Valores negativos convertidos para positivos!');
  };

  const unassignedTxs = filteredCardTxs.filter(
    (t) => !t.assignedTo && (!t.splits || t.splits.length === 0)
  );
  const assignedTxs = filteredCardTxs.filter(
    (t) => t.assignedTo || (t.splits && t.splits.length > 0)
  );

  const isClosed = group.invoiceStatuses?.[selectedMonth] || false;
  const toggleInvoiceStatus = async () => {
    if (selectedMonth === 'Todos') return;
    const newStatus = !isClosed;
    await updateGroupData({
      invoiceStatuses: {
        ...(group.invoiceStatuses || {}),
        [selectedMonth]: newStatus,
      },
    });
    onNotify(
      newStatus
        ? `Fatura ${selectedMonth} fechada.`
        : `Fatura ${selectedMonth} reaberta.`,
      'info'
    );
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsParsingFile(true);
    try {
      let txs = [];
      let bankToUse = selectedBank;
      let detectedMonth: string | null = null;
      let officialInvoiceTotal: number | null = null;
      let officialExpensesTotal: number | null = null;
      let source: 'local' | 'ai' = 'local';

      if (file.name.toLowerCase().endsWith('.pdf')) {
        setLastUploadedPDF(file);
        let pdfResult;

        if (useAIImport) {
          try {
            pdfResult = await parsePDFWithAI(file, banks);
            source = 'ai';
          } catch (aiErr) {
            const msg =
              aiErr instanceof Error
                ? aiErr.message
                : 'IA indisponível no momento.';
            onNotify(`${msg} Usando leitura rápida local.`, 'info');
            pdfResult = await readPDFContent(file, banks);
            source = 'local';
          }
        } else {
          pdfResult = await readPDFContent(file, banks);
          source = 'local';
        }

        txs = pdfResult.transactions || [];
        if (pdfResult.detectedBank) {
          bankToUse = pdfResult.detectedBank;
          setSelectedBank(pdfResult.detectedBank);
        }
        detectedMonth = pdfResult.detectedInvoiceMonth || null;
        officialInvoiceTotal = pdfResult.officialInvoiceTotal ?? null;
        officialExpensesTotal = pdfResult.officialExpensesTotal ?? null;
      } else if (file.name.toLowerCase().endsWith('.csv')) {
        setLastUploadedPDF(null);
        txs = parseCSV(await file.text());
      }

      const targetMonth =
        detectedMonth ||
        (selectedMonth === 'Todos' ? getCurrentMonthStr() : selectedMonth);
      setImportTargetMonth(targetMonth);
      setImportFilter('all');
      setImportMeta({
        source,
        officialInvoiceTotal,
        officialExpensesTotal,
        detectedInvoiceMonth: detectedMonth,
      });
      const marked = buildImportPreview(group, txs, targetMonth, bankToUse);
      setImportPreview(marked);
      setIsImportModalOpen(true);

      if (txs.length === 0) {
        onNotify(
          'Nenhuma compra detectada no arquivo. Tente "Reanalisar com IA" ou "Colar".',
          'info'
        );
      } else {
        onNotify(
          `${txs.length} lançamentos lidos de ${bankToUse} (${
            source === 'ai' ? 'via IA' : 'leitura rápida'
          })!`
        );
      }
    } catch {
      onNotify(
        'Não foi possível ler o arquivo (verifique se o PDF possui senha). Use "Colar".',
        'error'
      );
    } finally {
      setIsParsingFile(false);
      e.target.value = '';
    }
  };

  const handleReanalyzeWithAI = async () => {
    if (!lastUploadedPDF) return;
    setIsReanalyzingAI(true);
    try {
      const pdfResult = await parsePDFWithAI(lastUploadedPDF, banks);
      const bankToUse = pdfResult.detectedBank || selectedBank;
      if (pdfResult.detectedBank) setSelectedBank(pdfResult.detectedBank);
      const targetMonth =
        pdfResult.detectedInvoiceMonth || importTargetMonth;
      setImportTargetMonth(targetMonth);
      setImportFilter('all');
      setImportMeta({
        source: 'ai',
        officialInvoiceTotal: pdfResult.officialInvoiceTotal ?? null,
        officialExpensesTotal: pdfResult.officialExpensesTotal ?? null,
        detectedInvoiceMonth: pdfResult.detectedInvoiceMonth || null,
      });
      const marked = buildImportPreview(
        group,
        pdfResult.transactions || [],
        targetMonth,
        bankToUse
      );
      setImportPreview(marked);
      onNotify(
        `IA analisou ${pdfResult.transactions.length} lançamentos de ${bankToUse}!`
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Não foi possível concluir a leitura com IA.';
      onNotify(msg, 'error');
    } finally {
      setIsReanalyzingAI(false);
    }
  };

  const handleChangeImportTargetMonth = (newMonth: string) => {
    setImportTargetMonth(newMonth);
    const rawList = importPreview.map((item) => ({
      date: item.date,
      description: item.description,
      amount: item.amount,
      isPayment: item.isPayment,
      isRefund: item.isRefund,
    }));
    setImportPreview(
      buildImportPreview(group, rawList, newMonth, selectedBank)
    );
  };

  const handleProcessPastedText = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pasteRawText.trim()) return;
    const lines = pasteRawText.split('\n');
    const txs = parseInvoiceLines(lines, selectedBank);
    const targetMonth =
      selectedMonth === 'Todos' ? getCurrentMonthStr() : selectedMonth;
    setLastUploadedPDF(null);
    setImportMeta({
      source: 'local',
      officialInvoiceTotal: null,
      officialExpensesTotal: null,
      detectedInvoiceMonth: null,
    });
    setImportTargetMonth(targetMonth);
    setImportFilter('all');
    setImportPreview(buildImportPreview(group, txs, targetMonth, selectedBank));
    setIsPasteModalOpen(false);
    setPasteRawText('');
    setIsImportModalOpen(true);
  };

  const confirmImport = async () => {
    const toAdd: Transaction[] = [];
    importPreview.forEach((tx) => {
      if (tx.selected) {
        toAdd.push({
          id: tx.id,
          date: tx.date,
          description: tx.description,
          amount: tx.amount,
          bank: selectedBank,
          assignedTo: tx.assignedTo,
          invoiceMonth: importTargetMonth,
        });
        if (tx.forward) tx.forward.forEach((f) => toAdd.push(f));
      }
    });
    let updated = [...(group.transactions || [])];
    if (replaceBank) {
      const selObj = parseMonthStr(importTargetMonth);
      updated = updated.filter((tx) => {
        if (tx.bank !== selectedBank) return true;
        return parseMonthStr(getTxMonth(tx)) < selObj;
      });
    }
    await updateGroupData({ transactions: [...updated, ...toAdd] });
    setSelectedMonth(importTargetMonth);
    setIsImportModalOpen(false);
    onNotify(`${toAdd.length} lançamentos salvos na fatura ${importTargetMonth}!`);
  };

  const handleAddManualCard = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const date = String(data.get('date') || '').trim();
    const desc = String(data.get('desc') || '').trim();
    const amount = parseFloat(String(data.get('amount') || '0'));
    const installments = parseInt(String(data.get('installments') || '1'), 10) || 1;
    const bankChoice = String(data.get('bankChoice') || selectedBank);
    const memberChoice = String(data.get('memberChoice') || '') || null;
    const targetMonth = String(
      data.get('targetMonth') ||
        (selectedMonth === 'Todos' ? getCurrentMonthStr() : selectedMonth)
    );
    if (!date || !desc || !amount) return;

    const [tM, tY] = targetMonth.split('/');
    const newTxs: Transaction[] = [];

    for (let i = 0; i < installments; i++) {
      let curM = parseInt(tM, 10) + i;
      let curY = parseInt(tY, 10);
      while (curM > 12) {
        curM -= 12;
        curY++;
      }
      const mStr = `${String(curM).padStart(2, '0')}/${curY}`;
      const finalDesc =
        installments > 1
          ? `${desc} ${String(i + 1).padStart(2, '0')}/${String(
              installments
            ).padStart(2, '0')}`
          : desc;

      newTxs.push({
        id: crypto.randomUUID(),
        date,
        description: finalDesc,
        amount,
        assignedTo: memberChoice,
        splits: null,
        bank: bankChoice,
        type: 'card',
        invoiceMonth: mStr,
      });
    }

    await updateGroupData({
      transactions: [...(group.transactions || []), ...newTxs],
    });
    setSelectedMonth(targetMonth);
    form.reset();
    setIsManualModalOpen(false);
    onNotify('Lançamento salvo com sucesso!');
  };

  const handleAddLoan = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const rawDay = String(data.get('date') || '').trim();
    const desc = String(data.get('desc') || '').trim();
    const totalAmount = parseFloat(String(data.get('amount') || '0'));
    const installments =
      parseInt(String(data.get('installments') || '1'), 10) || 1;
    const memberId = String(data.get('memberId') || '');
    if (!rawDay || !desc || !totalAmount || !memberId) return;

    const baseMStr =
      selectedMonth === 'Todos' ? getCurrentMonthStr() : selectedMonth;
    const [bM, bY] = baseMStr.split('/');
    let currentMonth = parseInt(bM, 10);
    let currentYear = parseInt(bY, 10);

    const installmentAmount = (totalAmount / installments).toFixed(2);
    const newTxs: Transaction[] = [];
    const dayClean = rawDay.substring(0, 2).padStart(2, '0');

    for (let i = 1; i <= installments; i++) {
      const mStr = `${String(currentMonth).padStart(2, '0')}/${currentYear}`;
      newTxs.push({
        id: crypto.randomUUID(),
        date: `${dayClean}/${String(currentMonth).padStart(2, '0')}`,
        description: installments > 1 ? `${desc} ${i}/${installments}` : desc,
        amount: parseFloat(installmentAmount),
        assignedTo: memberId,
        splits: null,
        bank: 'Empréstimo',
        type: 'loan',
        paid: false,
        invoiceMonth: mStr,
      });

      currentMonth++;
      if (currentMonth > 12) {
        currentMonth = 1;
        currentYear++;
      }
    }

    await updateGroupData({
      transactions: [...(group.transactions || []), ...newTxs],
    });
    form.reset();
    onNotify('Empréstimo salvo com sucesso!');
  };

  const openEditTransaction = (tx: Transaction) => {
    setAssignTx({ ...tx });
    let initialSelections: string[] = [];
    const splitsVals: Record<string, string | number> = {};
    if (tx.splits && tx.splits.length > 0) {
      initialSelections = tx.splits.map((s) => s.memberId);
      tx.splits.forEach((s) => {
        splitsVals[s.memberId] = s.amount;
      });
      setIsCustomSplit(true);
    } else if (tx.assignedTo) {
      initialSelections = [tx.assignedTo];
      setIsCustomSplit(false);
    } else {
      setIsCustomSplit(false);
    }
    setAssignSelections(initialSelections);
    setCustomSplitsValues(splitsVals);
  };

  const saveEdit = async () => {
    if (!assignTx) return;
    let assignedTo: string | null = null;
    let splits = null;
    const numericAmount = parseFloat(String(assignTx.amount)) || 0;

    if (assignSelections.length === 1) {
      assignedTo = assignSelections[0];
    } else if (assignSelections.length > 1) {
      if (isCustomSplit) {
        splits = assignSelections.map((memberId) => ({
          memberId,
          amount: parseFloat(String(customSplitsValues[memberId])) || 0,
        }));
      } else {
        const amount = numericAmount / assignSelections.length;
        splits = assignSelections.map((memberId) => ({ memberId, amount }));
      }
    }

    let up = (group.transactions || []).map((t) =>
      t.id === assignTx.id
        ? {
            ...t,
            date: assignTx.date,
            description: assignTx.description,
            amount: numericAmount,
            assignedTo,
            splits,
          }
        : t
    );

    const instMatch = assignTx.description.match(/(\d+)\/(\d+)/);
    if (instMatch) {
      const totalInst = parseInt(instMatch[2], 10);
      const baseDesc = normalizeString(
        assignTx.description.replace(instMatch[0], '')
      );
      up = up.map((t) => {
        if (t.id === assignTx.id) return t;
        const tMatch = t.description.match(/(\d+)\/(\d+)/);
        if (tMatch && parseInt(tMatch[2], 10) === totalInst) {
          const tBase = normalizeString(t.description.replace(tMatch[0], ''));
          if (tBase === baseDesc) {
            return { ...t, assignedTo, splits };
          }
        }
        return t;
      });
    }

    await updateGroupData({ transactions: up });
    setAssignTx(null);
    onNotify('Alterações salvas!');
  };

  const handleBulkDelete = () => {
    if (bulkSelection.length === 0) return;
    setConfirmAction({
      message: `Excluir permanentemente ${bulkSelection.length} compras selecionadas?`,
      onConfirm: async () => {
        await updateGroupData({
          transactions: (group.transactions || []).filter(
            (t) => !bulkSelection.includes(t.id)
          ),
        });
        setBulkSelection([]);
        setIsBulkMode(false);
        setConfirmAction(null);
        onNotify('Compras excluídas.');
      },
    });
  };

  const handleRollover = (memberId: string, amount: number) => {
    if (amount <= 0) return;
    setConfirmAction({
      message: `Zerar neste mês e jogar ${formatMoney(
        amount
      )} para o próximo mês?`,
      onConfirm: async () => {
        const paym: Payment = {
          id: crypto.randomUUID(),
          memberId,
          amount,
          type: 'cartao',
          month: selectedMonth,
          date: new Date().toLocaleDateString('pt-BR'),
        };
        const currMObj = parseMonthStr(selectedMonth);
        let nextM = currMObj.getMonth() + 2;
        let nextY = currMObj.getFullYear();
        if (nextM > 12) {
          nextM -= 12;
          nextY++;
        }
        const targetInvoice = `${String(nextM).padStart(2, '0')}/${nextY}`;
        const loan: Transaction = {
          id: crypto.randomUUID(),
          date: `01/${String(nextM).padStart(2, '0')}`,
          description: `Restante Fatura ${selectedMonth}`,
          amount,
          assignedTo: memberId,
          bank: 'Empréstimo',
          type: 'loan',
          paid: false,
          invoiceMonth: targetInvoice,
        };
        await updateGroupData({
          payments: [...(group.payments || []), paym],
          transactions: [...(group.transactions || []), loan],
        });
        setConfirmAction(null);
        onNotify(`Saldo jogado para ${targetInvoice}!`);
      },
    });
  };

  const totals = useMemo(
    () => calculateMemberTotals(group, selectedMonth),
    [group, selectedMonth]
  );

  const handleToggleSingleLoanPaid = async (loanTx: Transaction) => {
    const targetM =
      getTxMonth(loanTx) ||
      (selectedMonth === 'Todos' ? getCurrentMonthStr() : selectedMonth);
    const mId = loanTx.assignedTo || '';
    const amt = parseFloat(String(loanTx.amount || 0));
    const existingPayment = (group.payments || []).find(
      (p) => p.loanId === loanTx.id
    );
    const isCurrentlyPaid = !!loanTx.paid || !!existingPayment;

    if (isCurrentlyPaid) {
      const nextTxs = (group.transactions || []).map((t) =>
        t.id === loanTx.id ? { ...t, paid: false } : t
      );
      let removedLegacy = false;
      const nextPayments = (group.payments || []).filter((p) => {
        if (p.loanId === loanTx.id) return false;
        if (
          !removedLegacy &&
          !p.loanId &&
          p.memberId === mId &&
          p.month === targetM &&
          p.type === 'emprestimo' &&
          Math.abs(parseFloat(String(p.amount || 0)) - amt) < 0.05
        ) {
          removedLegacy = true;
          return false;
        }
        return true;
      });
      await updateGroupData({ transactions: nextTxs, payments: nextPayments });
      onNotify('Baixa de empréstimo desfeita.', 'info');
    } else {
      const nextTxs = (group.transactions || []).map((t) =>
        t.id === loanTx.id ? { ...t, paid: true } : t
      );
      const newPay: Payment = {
        id: crypto.randomUUID(),
        memberId: mId,
        amount: parseFloat(amt.toFixed(2)),
        type: 'emprestimo',
        loanId: loanTx.id,
        loanDesc: loanTx.description,
        month: targetM,
        date: new Date().toLocaleDateString('pt-BR'),
      };
      await updateGroupData({
        transactions: nextTxs,
        payments: [...(group.payments || []), newPay],
      });
      onNotify('Empréstimo marcado como pago!');
    }
  };

  const handleInstantFullPayoff = async (memberId: string) => {
    const mTot = totals[memberId] || { card: 0, loan: 0, pCard: 0, pLoan: 0 };
    const cRest = Math.max(0, mTot.card - mTot.pCard);
    const lRest = Math.max(0, mTot.loan - mTot.pLoan);
    if (cRest <= 0.01 && lRest <= 0.01) return;

    const targetM =
      selectedMonth === 'Todos' ? getCurrentMonthStr() : selectedMonth;
    const todayStr = new Date().toLocaleDateString('pt-BR');
    const newPayments: Payment[] = [];

    if (cRest > 0.01) {
      newPayments.push({
        id: crypto.randomUUID(),
        memberId,
        amount: parseFloat(cRest.toFixed(2)),
        type: 'cartao',
        month: targetM,
        date: todayStr,
      });
    }

    const paidLoanIdsSet = new Set(
      (group.payments || [])
        .filter(
          (p) =>
            p.memberId === memberId &&
            p.month === targetM &&
            p.type === 'emprestimo' &&
            p.loanId
        )
        .map((p) => p.loanId)
    );
    const memberUnpaidLoans = (group.transactions || []).filter(
      (t) =>
        (t.bank === 'Empréstimo' || t.type === 'loan') &&
        t.assignedTo === memberId &&
        getTxMonth(t) === targetM &&
        !t.paid &&
        !paidLoanIdsSet.has(t.id)
    );

    if (memberUnpaidLoans.length > 0) {
      memberUnpaidLoans.forEach((ln) => {
        newPayments.push({
          id: crypto.randomUUID(),
          memberId,
          amount: parseFloat(parseFloat(String(ln.amount || 0)).toFixed(2)),
          type: 'emprestimo',
          loanId: ln.id,
          loanDesc: ln.description,
          month: targetM,
          date: todayStr,
        });
      });
    } else if (lRest > 0.01) {
      newPayments.push({
        id: crypto.randomUUID(),
        memberId,
        amount: parseFloat(lRest.toFixed(2)),
        type: 'emprestimo',
        month: targetM,
        date: todayStr,
      });
    }

    const nextTxs = (group.transactions || []).map((t) => {
      if (
        (t.bank === 'Empréstimo' || t.type === 'loan') &&
        t.assignedTo === memberId &&
        getTxMonth(t) === targetM
      ) {
        return { ...t, paid: true };
      }
      return t;
    });

    await updateGroupData({
      transactions: nextTxs,
      payments: [...(group.payments || []), ...newPayments],
    });
    onNotify('Baixa total registrada!');
  };

  const handleDeletePayment = async (paymentId: string) => {
    const targetPay = (group.payments || []).find((p) => p.id === paymentId);
    const nextPayments = (group.payments || []).filter(
      (p) => p.id !== paymentId
    );
    if (targetPay && targetPay.loanId) {
      const nextTxs = (group.transactions || []).map((t) =>
        t.id === targetPay.loanId ? { ...t, paid: false } : t
      );
      await updateGroupData({ transactions: nextTxs, payments: nextPayments });
    } else {
      await updateGroupData({ payments: nextPayments });
    }
    onNotify('Baixa removida.', 'info');
  };

  const handleSubmitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentModal.amount || !paymentModal.memberId) return;
    const targetM =
      selectedMonth === 'Todos' ? getCurrentMonthStr() : selectedMonth;
    const memberLoans = loanTxs.filter(
      (l) => l.assignedTo === paymentModal.memberId
    );
    const chosenLoan = memberLoans.find((l) => l.id === paymentModal.loanId);

    const newPay: Payment = {
      id: crypto.randomUUID(),
      memberId: paymentModal.memberId,
      amount: parseFloat(paymentModal.amount),
      type: paymentModal.type,
      loanId:
        paymentModal.type === 'emprestimo' ? paymentModal.loanId || null : null,
      loanDesc: chosenLoan ? chosenLoan.description : null,
      month: targetM,
      date: new Date().toLocaleDateString('pt-BR'),
    };
    let nextTxs = group.transactions || [];
    if (paymentModal.type === 'emprestimo' && paymentModal.loanId) {
      nextTxs = nextTxs.map((t) =>
        t.id === paymentModal.loanId ? { ...t, paid: true } : t
      );
    }
    await updateGroupData({
      transactions: nextTxs,
      payments: [...(group.payments || []), newPay],
    });
    setPaymentModal({
      open: false,
      memberId: null,
      type: 'cartao',
      amount: '',
      loanId: null,
    });
    onNotify('Pagamento registrado!');
  };

  const bankTotals = useMemo(() => {
    const map: Record<string, number> = {};
    cardTxs.forEach((t) => {
      const b = t.bank || 'Cartão';
      if (!map[b]) map[b] = 0;
      map[b] += parseFloat(String(t.amount || 0));
    });
    return map;
  }, [cardTxs]);

  const totalMonthCards = useMemo(
    () =>
      cardTxs.reduce((acc, t) => acc + parseFloat(String(t.amount || 0)), 0),
    [cardTxs]
  );

  const handleCopyFamilyCode = async () => {
    if (!group.shortCode) return;
    const ok = await copyTextToClipboard(group.shortCode);
    if (ok) onNotify(`Código ${group.shortCode} copiado!`);
  };

  return (
    <div className="w-full max-w-lg mx-auto fade-in pb-20 overflow-x-hidden">
      <div className="bg-gray-900 rounded-b-3xl p-4 text-white mb-4 shadow-xl mx-2 mt-2">
        <div className="flex justify-between items-center mb-3">
          <div>
            <h1 className="text-lg font-black flex items-center gap-2">
              <Crown className="text-yellow-400 w-5 h-5" /> Admin
            </h1>
            <p className="text-[10px] text-gray-400 font-bold mt-0.5">
              Total Cartões ({selectedMonth}):{' '}
              <span className="text-white">{formatMoney(totalMonthCards)}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={handleCopyFamilyCode}
            className="bg-white/10 hover:bg-white/15 px-3 py-1 rounded-lg text-center backdrop-blur-sm transition-colors"
            title="Toque para copiar o código da família"
          >
            <p className="text-[9px] uppercase tracking-wider font-bold text-gray-400 flex items-center justify-center gap-1">
              Código da Família <Copy className="w-2.5 h-2.5" />
            </p>
            <div className="text-sm font-mono font-black">
              {group.shortCode || 'GERANDO'}
            </div>
          </button>
        </div>

        <div className="bg-gray-800 p-2 rounded-xl flex items-center justify-between gap-1.5 border border-gray-700">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-bold text-gray-300 ml-1">
              Fatura:
            </span>
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="bg-gray-900 text-white font-bold rounded-lg px-2.5 py-1 text-[13px] border border-gray-700 outline-none"
            >
              {availableMonths.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
            {zeroedAdminMonths.length > 0 && (
              <button
                type="button"
                onClick={() => setIsZeroedAdminModalOpen(true)}
                className="bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 px-2 py-1.5 rounded-lg text-[9px] font-black uppercase flex items-center gap-1 shrink-0 transition-colors"
                title="Ver faturas passadas já zeradas"
              >
                <Archive className="w-3 h-3" /> Zeradas (
                {zeroedAdminMonths.length})
              </button>
            )}
          </div>
          {selectedMonth !== 'Todos' && (
            <button
              type="button"
              onClick={toggleInvoiceStatus}
              className={`px-2.5 py-1.5 rounded-lg flex items-center gap-1 text-[10px] font-bold uppercase transition-colors shadow-sm shrink-0 ${
                isClosed
                  ? 'bg-red-500/20 text-red-400 border border-red-500/30'
                  : 'bg-green-500/20 text-green-400 border border-green-500/30'
              }`}
            >
              {isClosed ? (
                <Lock className="w-3.5 h-3.5" />
              ) : (
                <Unlock className="w-3.5 h-3.5" />
              )}{' '}
              {isClosed ? 'Fechada' : 'Aberta'}
            </button>
          )}
        </div>
      </div>

      <div className="flex px-2 space-x-2 mb-4 overflow-x-auto hide-scroll text-[11px] w-full">
        <button
          type="button"
          onClick={() => setActiveTab('transactions')}
          className={`shrink-0 px-4 py-2 rounded-xl font-bold shadow-sm transition-colors ${
            activeTab === 'transactions'
              ? 'bg-indigo-600 text-white'
              : 'bg-white text-gray-600 hover:bg-gray-100'
          }`}
        >
          Extrato
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('summary')}
          className={`shrink-0 px-4 py-2 rounded-xl font-bold shadow-sm transition-colors ${
            activeTab === 'summary'
              ? 'bg-green-600 text-white'
              : 'bg-white text-gray-600 hover:bg-gray-100'
          }`}
        >
          Resumo
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('loans')}
          className={`shrink-0 px-4 py-2 rounded-xl font-bold shadow-sm transition-colors ${
            activeTab === 'loans'
              ? 'bg-gray-800 text-white'
              : 'bg-white text-gray-600 hover:bg-gray-100'
          }`}
        >
          Empréstimos
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('config')}
          className={`shrink-0 px-4 py-2 rounded-xl font-bold shadow-sm transition-colors ${
            activeTab === 'config'
              ? 'bg-purple-600 text-white'
              : 'bg-white text-gray-600 hover:bg-gray-100'
          }`}
        >
          Config
        </button>
      </div>

      <div className="px-2 w-full">
        {activeTab === 'transactions' && (
          <TransactionsTab
            selectedMonth={selectedMonth}
            selectedBank={selectedBank}
            setSelectedBank={setSelectedBank}
            banks={banks}
            members={group.members || []}
            filterBank={filterBank}
            setFilterBank={setFilterBank}
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            isParsingFile={isParsingFile}
            useAIImport={useAIImport}
            setUseAIImport={setUseAIImport}
            isBulkMode={isBulkMode}
            setIsBulkMode={setIsBulkMode}
            bulkSelection={bulkSelection}
            setBulkSelection={setBulkSelection}
            cardTxs={cardTxs}
            unassignedTxs={unassignedTxs}
            assignedTxs={assignedTxs}
            negativeNonRefundTxs={negativeNonRefundTxs}
            bankTotals={bankTotals}
            getBankColor={getBankColor}
            onFileUpload={handleFileUpload}
            onOpenPasteModal={() => setIsPasteModalOpen(true)}
            onOpenManualModal={() => setIsManualModalOpen(true)}
            onFixNegativePurchases={fixNegativePurchases}
            onBulkDelete={handleBulkDelete}
            onOpenEditTransaction={openEditTransaction}
          />
        )}

        {activeTab === 'loans' && (
          <LoansTab
            group={group}
            loanTxs={loanTxs}
            onAddLoan={handleAddLoan}
            onOpenEditTransaction={openEditTransaction}
            onToggleSingleLoanPaid={handleToggleSingleLoanPaid}
          />
        )}

        {activeTab === 'summary' && (
          <SummaryTab
            group={group}
            selectedMonth={selectedMonth}
            totals={totals}
            loanTxs={loanTxs}
            onOpenRenegotiate={() => setIsRenegotiateModalOpen(true)}
            onToggleSingleLoanPaid={handleToggleSingleLoanPaid}
            onInstantFullPayoff={handleInstantFullPayoff}
            onOpenPaymentModal={setPaymentModal}
            onRollover={handleRollover}
            onDeletePayment={handleDeletePayment}
            onNotify={onNotify}
          />
        )}

        {activeTab === 'config' && (
          <ConfigTab
            group={group}
            banks={banks}
            setBanks={setBanks}
            updateGroupData={updateGroupData}
            setConfirmAction={setConfirmAction}
            onNotify={onNotify}
          />
        )}
      </div>

      <ZeroedMonthsModal
        isOpen={isZeroedAdminModalOpen}
        onClose={() => setIsZeroedAdminModalOpen(false)}
        months={zeroedAdminMonths}
        onSelectMonth={setSelectedMonth}
      />

      <PasteInvoiceModal
        isOpen={isPasteModalOpen}
        onClose={() => setIsPasteModalOpen(false)}
        pasteRawText={pasteRawText}
        setPasteRawText={setPasteRawText}
        onSubmit={handleProcessPastedText}
      />

      <RenegotiateModal
        isOpen={isRenegotiateModalOpen}
        onClose={() => setIsRenegotiateModalOpen(false)}
        group={group}
        banks={banks}
        selectedMonth={selectedMonth}
        selectableInvoiceMonths={selectableInvoiceMonths}
        updateGroupData={updateGroupData}
        setConfirmAction={setConfirmAction}
        setSelectedMonth={setSelectedMonth}
        onNotify={onNotify}
      />

      <ManualTransactionModal
        isOpen={isManualModalOpen}
        onClose={() => setIsManualModalOpen(false)}
        selectedMonth={selectedMonth}
        selectedBank={selectedBank}
        banks={banks}
        members={group.members || []}
        selectableInvoiceMonths={selectableInvoiceMonths}
        onSubmit={handleAddManualCard}
      />

      <Modal
        isOpen={!!confirmAction}
        onClose={() => setConfirmAction(null)}
        title="Confirmação"
      >
        {confirmAction && (
          <div className="space-y-4">
            <p className="text-[13px] text-gray-700 font-bold text-center">
              {confirmAction.message}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="flex-1 bg-gray-200 hover:bg-gray-300 text-gray-800 py-2.5 rounded-xl font-bold text-[12px] transition-colors"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmAction.onConfirm}
                className="flex-1 bg-green-600 hover:bg-green-700 text-white py-2.5 rounded-xl font-black text-[12px] shadow-md transition-colors"
              >
                Confirmar
              </button>
            </div>
          </div>
        )}
      </Modal>

      <ImportModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        selectedBank={selectedBank}
        importTargetMonth={importTargetMonth}
        selectableInvoiceMonths={selectableInvoiceMonths}
        importPreview={importPreview}
        setImportPreview={setImportPreview}
        importFilter={importFilter}
        setImportFilter={setImportFilter}
        replaceBank={replaceBank}
        setReplaceBank={setReplaceBank}
        members={group.members || []}
        getBankColor={getBankColor}
        onChangeTargetMonth={handleChangeImportTargetMonth}
        onConfirmImport={confirmImport}
        importMeta={importMeta}
        canReanalyzeWithAI={!!lastUploadedPDF}
        isReanalyzingAI={isReanalyzingAI}
        onReanalyzeWithAI={handleReanalyzeWithAI}
      />

      <EditTransactionModal
        assignTx={assignTx}
        setAssignTx={setAssignTx}
        members={group.members || []}
        assignSelections={assignSelections}
        setAssignSelections={setAssignSelections}
        isCustomSplit={isCustomSplit}
        setIsCustomSplit={setIsCustomSplit}
        customSplitsValues={customSplitsValues}
        setCustomSplitsValues={setCustomSplitsValues}
        onSave={saveEdit}
        onRequestDelete={(txId) =>
          setConfirmAction({
            message: 'Excluir este lançamento permanentemente?',
            onConfirm: async () => {
              await updateGroupData({
                transactions: (group.transactions || []).filter(
                  (x) => x.id !== txId
                ),
              });
              setAssignTx(null);
              setConfirmAction(null);
              onNotify('Lançamento excluído.');
            },
          })
        }
      />

      <PaymentModal
        paymentModal={paymentModal}
        setPaymentModal={setPaymentModal}
        group={group}
        selectedMonth={selectedMonth}
        totals={totals}
        loanTxs={loanTxs}
        onSubmitPayment={handleSubmitPayment}
      />
    </div>
  );
};
