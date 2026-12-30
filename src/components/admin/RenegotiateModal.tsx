import React, { useState, useEffect, useMemo } from 'react';
import { Copy, CheckCircle } from 'lucide-react';
import {
  BankConfig,
  ConfirmActionState,
  GroupData,
  Transaction,
} from '../../types';
import {
  copyTextToClipboard,
  formatMoney,
  getCurrentMonthStr,
  getNextMonthStr,
  getTxMonth,
  parseMonthStr,
} from '../../utils/formatters';
import { Modal } from '../Modal';

interface RenegotiateModalProps {
  isOpen: boolean;
  onClose: () => void;
  group: GroupData;
  banks: BankConfig[];
  selectedMonth: string;
  selectableInvoiceMonths: string[];
  updateGroupData: (up: Partial<GroupData>) => Promise<void>;
  setConfirmAction: (action: ConfirmActionState | null) => void;
  setSelectedMonth: (month: string) => void;
  onNotify: (text: string, variant?: 'success' | 'error' | 'info') => void;
}

export const RenegotiateModal: React.FC<RenegotiateModalProps> = ({
  isOpen,
  onClose,
  group,
  banks,
  selectedMonth,
  selectableInvoiceMonths,
  updateGroupData,
  setConfirmAction,
  setSelectedMonth,
  onNotify,
}) => {
  const [renegBank, setRenegBank] = useState(banks[0]?.name || 'Inter');
  const [renegStartMonth, setRenegStartMonth] = useState(getCurrentMonthStr());
  const [renegFirstInstallmentMonth, setRenegFirstInstallmentMonth] = useState(
    getNextMonthStr(getCurrentMonthStr())
  );
  const [renegDueDay, setRenegDueDay] = useState('10');
  const [renegInstallments, setRenegInstallments] = useState<number | string>(12);
  const [renegMonthlyValue, setRenegMonthlyValue] = useState('');
  const [renegParticipants, setRenegParticipants] = useState<string[]>([]);
  const [renegCulprits, setRenegCulprits] = useState<string[]>([]);
  const [renegSplitInterestMode, setRenegSplitInterestMode] =
    useState<'proportional' | 'equal'>('proportional');
  const [renegDeductPaidInStartMonth, setRenegDeductPaidInStartMonth] =
    useState(true);
  const [renegManualOverrides, setRenegManualOverrides] = useState<
    Record<string, string>
  >({});
  const [renegDownPayments, setRenegDownPayments] = useState<
    Record<string, string>
  >({});
  const [copiedRenegSummary, setCopiedRenegSummary] = useState(false);

  useEffect(() => {
    if (isOpen) {
      const curM =
        selectedMonth === 'Todos' ? getCurrentMonthStr() : selectedMonth;
      setRenegStartMonth(curM);
      setRenegFirstInstallmentMonth(getNextMonthStr(curM));
    }
  }, [isOpen, selectedMonth]);

  const detectedCardData = useMemo(() => {
    const refMonth =
      renegStartMonth ||
      (selectedMonth === 'Todos' ? getCurrentMonthStr() : selectedMonth);
    const refDateObj = parseMonthStr(refMonth);

    const allCardsInRefMonth: Record<string, number> = {};
    const paidCardInRefMonth: Record<string, number> = {};
    (group.members || []).forEach((m) => {
      allCardsInRefMonth[m.id] = 0;
      paidCardInRefMonth[m.id] = 0;
    });

    (group.transactions || []).forEach((tx) => {
      if (tx.bank === 'Empréstimo' || tx.type === 'loan') return;
      if (getTxMonth(tx) === refMonth) {
        if (tx.splits && tx.splits.length > 0) {
          tx.splits.forEach((s) => {
            if (allCardsInRefMonth[s.memberId] !== undefined) {
              allCardsInRefMonth[s.memberId] += parseFloat(
                String(s.amount || 0)
              );
            }
          });
        } else if (
          tx.assignedTo &&
          allCardsInRefMonth[tx.assignedTo] !== undefined
        ) {
          allCardsInRefMonth[tx.assignedTo] += parseFloat(
            String(tx.amount || 0)
          );
        }
      }
    });

    (group.payments || []).forEach((p) => {
      if (
        p.month === refMonth &&
        p.type !== 'emprestimo' &&
        paidCardInRefMonth[p.memberId] !== undefined
      ) {
        paidCardInRefMonth[p.memberId] += parseFloat(String(p.amount || 0));
      }
    });

    const memberRaw: Record<
      string,
      {
        currentGross: number;
        currentNet: number;
        future: number;
        autoTotal: number;
        txCount: number;
      }
    > = {};
    (group.members || []).forEach((m) => {
      memberRaw[m.id] = {
        currentGross: 0,
        currentNet: 0,
        future: 0,
        autoTotal: 0,
        txCount: 0,
      };
    });

    let unassignedSum = 0;
    const affectedTxIds: string[] = [];

    (group.transactions || []).forEach((tx) => {
      if (tx.bank !== renegBank || tx.type === 'loan') return;
      const txM = getTxMonth(tx);
      if (!txM) return;
      const txDateObj = parseMonthStr(txM);

      const isCurrent = txM === refMonth;
      const isFuture = txDateObj > refDateObj;

      if (isCurrent || isFuture) {
        affectedTxIds.push(tx.id);
        if (tx.splits && tx.splits.length > 0) {
          tx.splits.forEach((s) => {
            if (memberRaw[s.memberId]) {
              const val = parseFloat(String(s.amount || 0));
              if (isCurrent) memberRaw[s.memberId].currentGross += val;
              else memberRaw[s.memberId].future += val;
              memberRaw[s.memberId].txCount += 1;
            }
          });
        } else if (tx.assignedTo && memberRaw[tx.assignedTo]) {
          const val = parseFloat(String(tx.amount || 0));
          if (isCurrent) memberRaw[tx.assignedTo].currentGross += val;
          else memberRaw[tx.assignedTo].future += val;
          memberRaw[tx.assignedTo].txCount += 1;
        } else {
          unassignedSum += parseFloat(String(tx.amount || 0));
        }
      }
    });

    (group.members || []).forEach((m) => {
      const info = memberRaw[m.id];
      const totalUnpaidAllCards = Math.max(
        0,
        allCardsInRefMonth[m.id] - paidCardInRefMonth[m.id]
      );
      info.currentNet = renegDeductPaidInStartMonth
        ? Math.min(info.currentGross, totalUnpaidAllCards)
        : info.currentGross;
      info.autoTotal = Math.max(0, info.currentNet + info.future);
    });

    return { memberRaw, unassignedSum, affectedTxIds, refMonth };
  }, [
    group.transactions,
    group.payments,
    group.members,
    renegBank,
    renegStartMonth,
    selectedMonth,
    renegDeductPaidInStartMonth,
  ]);

  useEffect(() => {
    if (!isOpen) return;
    const autoDetectedMembers = (group.members || [])
      .filter((m) => {
        const info = detectedCardData.memberRaw[m.id];
        return (
          info &&
          (info.autoTotal > 0.01 ||
            info.currentGross > 0.01 ||
            info.future > 0.01)
        );
      })
      .map((m) => m.id);

    setRenegParticipants(autoDetectedMembers);
    setRenegManualOverrides({});
    setCopiedRenegSummary(false);

    const unpaidCurrentMembers = autoDetectedMembers.filter(
      (mId) => (detectedCardData.memberRaw[mId]?.currentNet || 0) > 0.01
    );
    const initialCulprits =
      unpaidCurrentMembers.length === 1
        ? unpaidCurrentMembers
        : renegCulprits.filter((id) => autoDetectedMembers.includes(id));

    setRenegCulprits(initialCulprits);

    const defaultDowns: Record<string, string> = {};
    autoDetectedMembers.forEach((mId) => {
      const info = detectedCardData.memberRaw[mId];
      const isCulp = initialCulprits.includes(mId);
      if (!isCulp && info && info.currentNet > 0) {
        defaultDowns[mId] = info.currentNet.toFixed(2);
      } else {
        defaultDowns[mId] = '';
      }
    });
    setRenegDownPayments(defaultDowns);
  }, [renegBank, renegStartMonth, isOpen]);

  const handleFillNormalBillAsDownPayment = (excludeCulprits = true) => {
    const nextDowns: Record<string, string> = {};
    renegParticipants.forEach((mId) => {
      const info = detectedCardData.memberRaw[mId];
      const isCulp = renegCulprits.includes(mId);

      if (excludeCulprits && isCulp) {
        nextDowns[mId] = '';
      } else {
        const normalMonthBill = info?.currentNet || 0;
        nextDowns[mId] =
          normalMonthBill > 0 ? normalMonthBill.toFixed(2) : '';
      }
    });
    setRenegDownPayments(nextDowns);
  };

  const renegotiationCalc = useMemo(() => {
    const nInst = Math.max(1, parseInt(String(renegInstallments), 10) || 1);
    const monthlyBank = parseFloat(renegMonthlyValue) || 0;
    const totalBankWithInterest = monthlyBank * nInst;

    const effectiveDebts: Record<string, number> = {};
    const memberDownPayments: Record<string, number> = {};
    const remainingDebts: Record<string, number> = {};
    let totalOriginalAssigned = 0;
    let totalDownPayment = 0;
    let totalRemainingOriginal = 0;

    renegParticipants.forEach((mId) => {
      const overrideVal = renegManualOverrides[mId];
      const autoVal = detectedCardData.memberRaw[mId]?.autoTotal || 0;
      const finalDebt = Math.max(
        0,
        overrideVal !== undefined && overrideVal !== ''
          ? parseFloat(overrideVal) || 0
          : autoVal
      );
      const downVal = Math.max(0, parseFloat(renegDownPayments[mId]) || 0);
      const remDebt = finalDebt - downVal;

      effectiveDebts[mId] = finalDebt;
      memberDownPayments[mId] = downVal;
      remainingDebts[mId] = remDebt;

      totalOriginalAssigned += finalDebt;
      totalDownPayment += downVal;
      totalRemainingOriginal += remDebt;
    });

    const totalInterest =
      monthlyBank > 0
        ? Math.max(0, totalBankWithInterest - totalRemainingOriginal)
        : 0;
    const activeCulprits = renegCulprits.filter((cId) =>
      renegParticipants.includes(cId)
    );
    const culpritsTotalRemaining = activeCulprits.reduce(
      (acc, cId) => acc + Math.max(0, remainingDebts[cId] || 0),
      0
    );

    const memberPlan: Record<
      string,
      {
        debt: number;
        downPayment: number;
        remainingDebt: number;
        isFullyPaidInDownPayment: boolean;
        isCulprit: boolean;
        baseMonthly: number;
        interestMonthly: number;
        finalMonthly: number;
      }
    > = {};

    renegParticipants.forEach((mId) => {
      const debt = effectiveDebts[mId] || 0;
      const downPayment = memberDownPayments[mId] || 0;
      const remainingDebt = remainingDebts[mId] || 0;
      const isFullyPaidInDownPayment = debt > 0 && remainingDebt <= 0.01;
      const isCulprit = activeCulprits.includes(mId);
      const baseMonthly = remainingDebt / nInst;

      let interestShareTotal = 0;
      if (
        isCulprit &&
        monthlyBank > 0 &&
        activeCulprits.length > 0 &&
        totalInterest > 0
      ) {
        if (
          renegSplitInterestMode === 'proportional' &&
          culpritsTotalRemaining > 0
        ) {
          const weight = Math.max(0, remainingDebt) / culpritsTotalRemaining;
          interestShareTotal = totalInterest * weight;
        } else {
          interestShareTotal = totalInterest / activeCulprits.length;
        }
      }

      const interestMonthly = interestShareTotal / nInst;
      const finalMonthly = baseMonthly + interestMonthly;

      memberPlan[mId] = {
        debt,
        downPayment,
        remainingDebt,
        isFullyPaidInDownPayment,
        isCulprit,
        baseMonthly,
        interestMonthly,
        finalMonthly,
      };
    });

    return {
      nInst,
      monthlyBank,
      totalBankWithInterest,
      totalOriginalAssigned,
      totalDownPayment,
      totalRemainingOriginal,
      totalInterest,
      activeCulprits,
      memberPlan,
    };
  }, [
    renegParticipants,
    renegManualOverrides,
    renegDownPayments,
    detectedCardData,
    renegInstallments,
    renegMonthlyValue,
    renegCulprits,
    renegSplitInterestMode,
  ]);

  const handleTotalDownPaymentInput = (valStr: string) => {
    const nextDowns: Record<string, string> = {};
    renegParticipants.forEach((id) => {
      nextDowns[id] = '';
    });
    if (
      valStr === '' ||
      parseFloat(valStr) <= 0 ||
      renegParticipants.length === 0
    ) {
      setRenegDownPayments(nextDowns);
      return;
    }
    const totalVal = parseFloat(valStr) || 0;
    const share = totalVal / renegParticipants.length;
    renegParticipants.forEach((mId) => {
      nextDowns[mId] = Number(share.toFixed(2)).toString();
    });
    setRenegDownPayments(nextDowns);
  };

  const handleCopyRenegotiationSummary = async () => {
    const lines: string[] = [];
    lines.push(`*📋 ACORDO CARTÃO ${renegBank.toUpperCase()}*`);
    lines.push(
      `• Entrada Total (${renegStartMonth}): *${formatMoney(
        renegotiationCalc.totalDownPayment
      )}*`
    );
    if (renegotiationCalc.monthlyBank > 0) {
      lines.push(
        `• Parcelamento Restante (${renegFirstInstallmentMonth} em diante): *${renegotiationCalc.nInst}x de ${formatMoney(
          renegotiationCalc.monthlyBank
        )}*`
      );
    }
    lines.push(`------------------------`);
    renegParticipants.forEach((mId) => {
      const m = group.members?.find((x) => x.id === mId);
      const plan = renegotiationCalc.memberPlan[mId];
      if (!m || !plan) return;
      lines.push(`👤 *${m.name}*:`);
      lines.push(
        `   - Entrada neste mês (${renegStartMonth}): *${formatMoney(
          plan.downPayment
        )}*`
      );
      if (plan.remainingDebt <= 0.01 && !plan.isCulprit) {
        lines.push(`   - Próximos meses: *R$ 0,00 (Quitado na entrada!)*`);
      } else {
        lines.push(
          `   - Próximos meses (${renegotiationCalc.nInst}x): *${formatMoney(
            plan.finalMonthly
          )}/mês* ${
            plan.isCulprit && plan.interestMonthly > 0
              ? '(c/ juros)'
              : '(s/ juros)'
          }`
        );
      }
    });

    const ok = await copyTextToClipboard(lines.join('\n'));
    if (ok) {
      setCopiedRenegSummary(true);
      onNotify('Resumo da renegociação copiado!');
      setTimeout(() => setCopiedRenegSummary(false), 2500);
    }
  };

  const toggleRenegParticipant = (mId: string) => {
    setRenegParticipants((prev) =>
      prev.includes(mId) ? prev.filter((id) => id !== mId) : [...prev, mId]
    );
  };

  const toggleRenegCulprit = (mId: string) => {
    if (!renegParticipants.includes(mId)) {
      setRenegParticipants((prev) => [...prev, mId]);
    }
    setRenegCulprits((prev) =>
      prev.includes(mId) ? prev.filter((id) => id !== mId) : [...prev, mId]
    );
  };

  const handleApplyRenegotiation = () => {
    const activeMembers = renegParticipants.filter((mId) => {
      const p = renegotiationCalc.memberPlan[mId];
      return p && (p.downPayment > 0.01 || Math.abs(p.finalMonthly) > 0.01);
    });
    if (activeMembers.length === 0) return;

    const startCleanDateObj = parseMonthStr(renegStartMonth);
    const [startM] = renegStartMonth.split('/');
    const [firstM, firstY] = renegFirstInstallmentMonth.split('/');
    const nInst = renegotiationCalc.nInst;
    const dayClean = (renegDueDay || '10').padStart(2, '0').substring(0, 2);

    setConfirmAction({
      message: `Confirmar Renegociação do ${renegBank}? O app vai lançar a Entrada em ${renegStartMonth} (${formatMoney(
        renegotiationCalc.totalDownPayment
      )}) e as ${nInst} parcelas do restante a partir de ${renegFirstInstallmentMonth}, substituindo os lançamentos antigos deste cartão.`,
      onConfirm: async () => {
        const remainingTxs = (group.transactions || []).filter((tx) => {
          if (tx.bank !== renegBank || tx.type === 'loan') return true;
          const txM = getTxMonth(tx);
          if (!txM) return true;
          return parseMonthStr(txM) < startCleanDateObj;
        });

        const newAgreementTxs: Transaction[] = [];

        activeMembers.forEach((mId) => {
          const plan = renegotiationCalc.memberPlan[mId];
          if (plan.downPayment > 0.01) {
            const mName =
              group.members?.find((x) => x.id === mId)?.name || 'Familiar';
            newAgreementTxs.push({
              id: crypto.randomUUID(),
              date: `${dayClean}/${String(startM).padStart(2, '0')}`,
              description: `Entrada Renegociação ${renegBank} - ${mName}`,
              amount: parseFloat(plan.downPayment.toFixed(2)),
              assignedTo: mId,
              splits: null,
              bank: renegBank,
              type: 'card',
              invoiceMonth: renegStartMonth,
            });
          }
        });

        for (let i = 0; i < nInst; i++) {
          let curM = parseInt(firstM, 10) + i;
          let curY = parseInt(firstY, 10);
          while (curM > 12) {
            curM -= 12;
            curY++;
          }
          const mStr = `${String(curM).padStart(2, '0')}/${curY}`;
          const instLabel = `${String(i + 1).padStart(2, '0')}/${String(
            nInst
          ).padStart(2, '0')}`;

          activeMembers.forEach((mId) => {
            const plan = renegotiationCalc.memberPlan[mId];
            if (Math.abs(plan.finalMonthly) <= 0.01) return;
            const mName =
              group.members?.find((x) => x.id === mId)?.name || 'Familiar';
            const tag =
              plan.isCulprit && renegotiationCalc.totalInterest > 0
                ? 'c/ Juros'
                : 's/ Juros';

            newAgreementTxs.push({
              id: crypto.randomUUID(),
              date: `${dayClean}/${String(curM).padStart(2, '0')}`,
              description: `Renegociação ${renegBank} (${tag}) - ${mName} ${instLabel}`,
              amount: parseFloat(plan.finalMonthly.toFixed(2)),
              assignedTo: mId,
              splits: null,
              bank: renegBank,
              type: 'card',
              invoiceMonth: mStr,
            });
          });
        }

        await updateGroupData({
          transactions: [...remainingTxs, ...newAgreementTxs],
        });
        setConfirmAction(null);
        onClose();
        setSelectedMonth(renegStartMonth);
        onNotify(`Renegociação do ${renegBank} aplicada com sucesso!`);
      },
    });
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Renegociação: Entrada + Parcelas"
    >
      <div className="space-y-3">
        <div className="bg-amber-50 border border-amber-200 p-2.5 rounded-xl text-[10px] text-amber-900 font-medium leading-relaxed">
          Defina livremente quanto será dado de{' '}
          <b>Entrada neste mês ({renegStartMonth})</b> (sem trava de limite). O
          saldo restante vai para os{' '}
          <b>próximos meses ({renegFirstInstallmentMonth})</b> com as parcelas e
          juros que o banco calcular!
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-[9px] font-bold text-gray-500 uppercase block mb-1">
              1. Escolha o Cartão
            </label>
            <select
              value={renegBank}
              onChange={(e) => setRenegBank(e.target.value)}
              className="w-full p-2.5 border rounded-xl text-[12px] font-black bg-indigo-50 text-indigo-950 border-indigo-200 outline-none"
            >
              {banks.map((b) => (
                <option key={b.name} value={b.name}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[9px] font-bold text-gray-500 uppercase block mb-1">
              Mês Atual (Entrada):
            </label>
            <select
              value={renegStartMonth}
              onChange={(e) => {
                setRenegStartMonth(e.target.value);
                setRenegFirstInstallmentMonth(getNextMonthStr(e.target.value));
              }}
              className="w-full p-2.5 border rounded-xl text-[12px] font-black bg-gray-50 outline-none"
            >
              {selectableInvoiceMonths.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
        </div>

        <label className="flex items-center gap-2 text-[10px] font-bold text-gray-700 bg-gray-100 p-2 rounded-lg cursor-pointer">
          <input
            type="checkbox"
            checked={renegDeductPaidInStartMonth}
            onChange={(e) => setRenegDeductPaidInStartMonth(e.target.checked)}
            className="w-4 h-4 rounded text-indigo-600"
          />
          Descontar quem já deu baixa em {renegStartMonth}
        </label>

        {detectedCardData.unassignedSum > 0.01 && (
          <div className="bg-orange-50 border border-orange-200 p-2 rounded-xl text-[10px] text-orange-800 font-bold">
            ⚠️ Existem {formatMoney(detectedCardData.unassignedSum)} sem dono
            neste cartão.
          </div>
        )}

        <div className="bg-emerald-950 text-white p-3 rounded-2xl border border-emerald-500/40 shadow-md space-y-2">
          <div className="flex justify-between items-center gap-2">
            <div>
              <span className="text-[9px] font-black uppercase tracking-wider text-emerald-300 block">
                2. Entrada Total ({renegStartMonth})
              </span>
              <span className="text-[9px] text-emerald-100/80">
                Soma das entradas individuais (livre, sem limite de teto):
              </span>
            </div>
            <div className="flex items-center gap-1 bg-emerald-900/90 border border-emerald-400/50 rounded-xl px-2 py-1.5 w-32 shrink-0">
              <span className="text-[10px] font-black text-emerald-300">
                R$
              </span>
              <input
                type="number"
                step="0.01"
                placeholder="0,00"
                value={
                  renegotiationCalc.totalDownPayment > 0
                    ? Number(renegotiationCalc.totalDownPayment.toFixed(2))
                    : ''
                }
                onChange={(e) => handleTotalDownPaymentInput(e.target.value)}
                className="w-full bg-transparent text-right font-black text-[14px] text-white outline-none"
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5 pt-1">
            <button
              type="button"
              onClick={() => handleFillNormalBillAsDownPayment(true)}
              className="flex-1 bg-emerald-800 hover:bg-emerald-700 text-emerald-100 py-1.5 px-2 rounded-lg text-[9px] font-black uppercase border border-emerald-600/50"
            >
              ⚡ Fatura Normal (Sem Devedor)
            </button>
            <button
              type="button"
              onClick={() => handleFillNormalBillAsDownPayment(false)}
              className="bg-emerald-900/80 hover:bg-emerald-800 text-emerald-200 py-1.5 px-2 rounded-lg text-[9px] font-bold uppercase border border-emerald-700/50"
            >
              Fatura de Todos
            </button>
            <button
              type="button"
              onClick={() => {
                const empty: Record<string, string> = {};
                renegParticipants.forEach((id) => {
                  empty[id] = '';
                });
                setRenegDownPayments(empty);
              }}
              className="bg-black/30 hover:bg-black/50 text-gray-300 py-1.5 px-2 rounded-lg text-[9px] font-bold uppercase border border-white/10"
            >
              Zerar
            </button>
          </div>
          <div className="flex justify-between items-center pt-1.5 border-t border-emerald-800/80 text-[10px]">
            <span className="text-emerald-200 font-bold">
              Restante p/ o Banco Parcelar ({renegFirstInstallmentMonth}):
            </span>
            <span className="font-black text-amber-300 text-[12px]">
              {formatMoney(renegotiationCalc.totalRemainingOriginal)}
            </span>
          </div>
        </div>

        <div className="bg-gray-50 p-2.5 rounded-xl border border-gray-200 space-y-2">
          <div className="flex justify-between items-center">
            <span className="text-[9px] font-black uppercase text-gray-600">
              Entrada Individual por Pessoa ({renegParticipants.length})
            </span>
            <span className="text-[8px] font-bold text-red-600 uppercase">
              Toque em quem paga os Juros
            </span>
          </div>

          {(group.members || []).map((m) => {
            const info = detectedCardData.memberRaw[m.id] || {
              currentNet: 0,
              future: 0,
              autoTotal: 0,
            };
            const isParticipant = renegParticipants.includes(m.id);
            const isCulprit = renegCulprits.includes(m.id);
            const displayDebt =
              renegManualOverrides[m.id] !== undefined
                ? renegManualOverrides[m.id]
                : info.autoTotal.toFixed(2);
            const downVal =
              renegDownPayments[m.id] !== undefined
                ? renegDownPayments[m.id]
                : '';
            const plan = renegotiationCalc.memberPlan[m.id];
            const remDebt = plan?.remainingDebt || 0;

            if (!isParticipant && info.autoTotal <= 0.01) {
              return (
                <div
                  key={m.id}
                  className="flex justify-between items-center px-2 py-1 bg-white/60 rounded-lg border border-dashed text-[10px] text-gray-400"
                >
                  <span>
                    {m.name} (Sem gastos no {renegBank})
                  </span>
                  <button
                    type="button"
                    onClick={() => toggleRenegParticipant(m.id)}
                    className="text-[9px] font-bold text-indigo-600 underline"
                  >
                    Incluir
                  </button>
                </div>
              );
            }

            return (
              <div
                key={m.id}
                className={`p-2.5 rounded-xl border transition-all space-y-2 ${
                  isCulprit
                    ? 'bg-red-50/70 border-red-300'
                    : 'bg-white border-gray-200'
                }`}
              >
                <div className="flex justify-between items-center">
                  <div className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={isParticipant}
                      onChange={() => toggleRenegParticipant(m.id)}
                      className="w-4 h-4 rounded text-indigo-600"
                    />
                    <span className="font-black text-[12px] text-gray-900">
                      {m.name}
                    </span>
                    {plan?.isFullyPaidInDownPayment && (
                      <span className="text-[8px] font-black uppercase bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded border border-emerald-300">
                        ✅ Quita na Entrada
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleRenegCulprit(m.id)}
                    className={`px-2 py-1 rounded-lg text-[9px] font-black uppercase border transition-all ${
                      isCulprit
                        ? 'bg-red-600 text-white border-red-600 shadow-sm'
                        : 'bg-gray-100 text-gray-600 border-gray-300'
                    }`}
                  >
                    {isCulprit ? '🔥 Paga Juros' : 'Zero Juros'}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="bg-white/90 p-1.5 rounded-lg border border-gray-200">
                    <label className="text-[8px] font-bold text-gray-400 uppercase block">
                      Total dele no Cartão
                    </label>
                    <div className="flex items-center gap-1 mt-0.5">
                      <span className="text-[9px] text-gray-400 font-bold">
                        R$
                      </span>
                      <input
                        type="number"
                        step="0.01"
                        value={displayDebt}
                        onChange={(e) =>
                          setRenegManualOverrides({
                            ...renegManualOverrides,
                            [m.id]: e.target.value,
                          })
                        }
                        className="w-full text-right text-[11px] font-black text-gray-800 bg-transparent outline-none"
                      />
                    </div>
                  </div>

                  <div className="bg-emerald-50 p-1.5 rounded-lg border border-emerald-300">
                    <div className="flex justify-between items-center gap-1">
                      <label className="text-[8px] font-black text-emerald-800 uppercase">
                        Entrada Livre ({renegStartMonth})
                      </label>
                      <div className="flex gap-1">
                        {info.currentNet > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setRenegDownPayments({
                                ...renegDownPayments,
                                [m.id]: info.currentNet.toFixed(2),
                              })
                            }
                            className="text-[7px] bg-emerald-200/80 text-emerald-900 px-1 rounded font-bold"
                            title="Colocar o valor da fatura atual dele"
                          >
                            Mês: {formatMoney(info.currentNet)}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setRenegDownPayments({
                              ...renegDownPayments,
                              [m.id]: '0',
                            })
                          }
                          className="text-[7px] bg-gray-200 text-gray-700 px-1 rounded font-bold"
                          title="Deixar sem entrada (R$ 0)"
                        >
                          R$ 0
                        </button>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 mt-0.5">
                      <span className="text-[9px] text-emerald-700 font-black">
                        R$
                      </span>
                      <input
                        type="number"
                        step="0.01"
                        placeholder="0,00"
                        value={downVal}
                        onChange={(e) =>
                          setRenegDownPayments({
                            ...renegDownPayments,
                            [m.id]: e.target.value,
                          })
                        }
                        className="w-full text-right text-[11px] font-black text-emerald-900 bg-transparent outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex justify-between items-center text-[9px] font-bold text-gray-500 px-0.5">
                  <span>
                    Fatura atual: {formatMoney(info.currentNet)} | Futuro:{' '}
                    {formatMoney(info.future)}
                  </span>
                  <span
                    className={
                      remDebt <= 0.01
                        ? 'text-emerald-700 font-black'
                        : 'text-indigo-900 font-black'
                    }
                  >
                    {remDebt <= 0.01
                      ? `Saldo: ${formatMoney(remDebt)}`
                      : `Vai p/ ${renegFirstInstallmentMonth}: ${formatMoney(
                          remDebt
                        )}`}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        <div className="bg-orange-50 border-2 border-orange-300 p-3 rounded-2xl space-y-2.5 shadow-sm">
          <div className="flex justify-between items-center">
            <span className="text-[10px] font-black uppercase text-orange-900">
              3. Parcelas Futuras e Valor c/ Juros do Banco
            </span>
            {renegCulprits.length > 1 && (
              <select
                value={renegSplitInterestMode}
                onChange={(e) =>
                  setRenegSplitInterestMode(
                    e.target.value as 'proportional' | 'equal'
                  )
                }
                className="text-[9px] font-black bg-white border border-orange-300 text-orange-900 px-2 py-1 rounded-lg outline-none"
              >
                <option value="proportional">Juros Proporcionais</option>
                <option value="equal">Juros Iguais</option>
              </select>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[8px] font-bold text-gray-600 uppercase block mb-0.5">
                1ª Parcela (Mês Seguinte)
              </label>
              <select
                value={renegFirstInstallmentMonth}
                onChange={(e) => setRenegFirstInstallmentMonth(e.target.value)}
                className="w-full p-2 border border-orange-200 rounded-xl text-[11px] font-black bg-white outline-none"
              >
                {selectableInvoiceMonths.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[8px] font-bold text-gray-600 uppercase block mb-0.5">
                Dia de Vencimento
              </label>
              <input
                type="text"
                value={renegDueDay}
                onChange={(e) => setRenegDueDay(e.target.value)}
                placeholder="Ex: 10"
                className="w-full p-2 border border-orange-200 rounded-xl text-[11px] font-black bg-white text-center outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[8px] font-black text-orange-900 uppercase block mb-0.5">
                Nº de Parcelas Futuras
              </label>
              <input
                type="number"
                min="1"
                max="72"
                value={renegInstallments}
                onChange={(e) => setRenegInstallments(e.target.value)}
                className="w-full p-2.5 border-2 border-orange-300 rounded-xl text-[13px] font-black bg-white text-center outline-none"
              />
            </div>
            <div>
              <label className="text-[8px] font-black text-orange-900 uppercase block mb-0.5">
                Valor da Parcela no Banco (R$)
              </label>
              <input
                type="number"
                step="0.01"
                placeholder="Ex: 557,76"
                value={renegMonthlyValue}
                onChange={(e) => setRenegMonthlyValue(e.target.value)}
                className="w-full p-2.5 border-2 border-orange-400 rounded-xl text-[13px] font-black bg-white text-right text-orange-900 outline-none"
              />
            </div>
          </div>

          <div className="bg-white/90 p-2 rounded-xl border border-orange-200 flex justify-between items-center text-[10px]">
            <div>
              <span className="text-gray-500 font-bold block">
                Total Final no Banco ({renegotiationCalc.nInst}x):
              </span>
              <span className="font-black text-gray-900">
                {formatMoney(renegotiationCalc.totalBankWithInterest)}
              </span>
            </div>
            <div className="text-right">
              <span className="text-red-600 font-bold block uppercase text-[9px]">
                Total de Juros Embutidos:
              </span>
              <span className="font-black text-red-600 text-[12px]">
                {formatMoney(renegotiationCalc.totalInterest)}
              </span>
            </div>
          </div>
        </div>

        <div className="space-y-1.5">
          <span className="text-[9px] font-black uppercase text-gray-600 block px-1">
            4. Resumo Final (Entrada em {renegStartMonth} + Parcelas em{' '}
            {renegFirstInstallmentMonth})
          </span>
          {renegParticipants.map((mId) => {
            const m = group.members?.find((x) => x.id === mId);
            const plan = renegotiationCalc.memberPlan[mId];
            if (!m || !plan) return null;

            return (
              <div
                key={mId}
                className={`p-2.5 rounded-xl border flex justify-between items-center ${
                  plan.isCulprit
                    ? 'bg-red-50 border-red-200'
                    : 'bg-indigo-50/50 border-indigo-100'
                }`}
              >
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-black text-[12px] text-gray-900">
                      {m.name}
                    </span>
                    {plan.isFullyPaidInDownPayment && !plan.isCulprit ? (
                      <span className="text-[8px] font-black uppercase bg-emerald-600 text-white px-1.5 py-0.5 rounded">
                        Quitado na Entrada
                      </span>
                    ) : plan.isCulprit && plan.interestMonthly > 0 ? (
                      <span className="text-[8px] font-black uppercase bg-red-600 text-white px-1.5 py-0.5 rounded">
                        +{formatMoney(plan.interestMonthly)}/mês juros
                      </span>
                    ) : (
                      <span className="text-[8px] font-black uppercase bg-green-100 text-green-800 px-1.5 py-0.5 rounded">
                        Sem Juros
                      </span>
                    )}
                  </div>
                  <p className="text-[10px] text-emerald-800 font-black mt-0.5">
                    Entrada ({renegStartMonth}): {formatMoney(plan.downPayment)}
                  </p>
                  <p className="text-[9px] text-gray-500 font-bold">
                    {plan.isFullyPaidInDownPayment && !plan.isCulprit
                      ? 'Não participa das parcelas futuras'
                      : `Restante s/ juros: ${formatMoney(
                          plan.remainingDebt
                        )} (${formatMoney(plan.baseMonthly)}/mês)`}
                  </p>
                </div>
                <div className="text-right shrink-0 ml-2">
                  <span className="text-[8px] text-gray-500 font-bold block uppercase">
                    A partir de {renegFirstInstallmentMonth}
                  </span>
                  <span
                    className={`text-[13px] font-black ${
                      plan.isFullyPaidInDownPayment && !plan.isCulprit
                        ? 'text-emerald-700'
                        : plan.isCulprit
                        ? 'text-red-700'
                        : 'text-indigo-700'
                    }`}
                  >
                    {plan.isFullyPaidInDownPayment && !plan.isCulprit
                      ? 'R$ 0,00'
                      : `${renegotiationCalc.nInst}x ${formatMoney(
                          plan.finalMonthly
                        )}`}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex flex-col gap-2 pt-1">
          <button
            type="button"
            onClick={handleCopyRenegotiationSummary}
            className="w-full bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 py-2.5 rounded-xl font-black text-[11px] uppercase flex items-center justify-center gap-1.5 transition-colors"
          >
            <Copy className="w-4 h-4" />
            {copiedRenegSummary
              ? 'Resumo Copiado!'
              : 'Copiar Resumo p/ WhatsApp'}
          </button>
          <button
            type="button"
            onClick={handleApplyRenegotiation}
            className="w-full bg-green-600 hover:bg-green-700 text-white py-3.5 rounded-xl font-black text-[11px] uppercase shadow-lg active:scale-95 transition-all flex items-center justify-center gap-2"
          >
            <CheckCircle className="w-4 h-4" />
            OK - Lançar Entrada ({renegStartMonth}) + Parcelas (
            {renegFirstInstallmentMonth})
          </button>
        </div>
      </div>
    </Modal>
  );
};
