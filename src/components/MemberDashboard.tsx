import React, { useState, useEffect, useMemo } from 'react';
import {
  Archive,
  LogOut,
  Lock,
  Unlock,
  Check,
  Calculator,
  CheckCircle2,
  Landmark,
  CreditCard,
  Search,
  X,
} from 'lucide-react';
import { GroupData } from '../types';
import {
  formatMoney,
  getCurrentMonthStr,
  getTxMonth,
  parseMonthStr,
  resolveBankColor,
} from '../utils/formatters';
import { Modal } from './Modal';

interface MemberDashboardProps {
  group: GroupData;
  memberId: string;
  onLogout: () => void;
}

export const MemberDashboard: React.FC<MemberDashboardProps> = ({
  group,
  memberId,
  onLogout,
}) => {
  const member = group.members?.find((m) => m.id === memberId);
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonthStr());
  const [includeCardInCalc, setIncludeCardInCalc] = useState(true);
  const [selectedLoanIds, setSelectedLoanIds] = useState<string[]>([]);
  const [isZeroedModalOpen, setIsZeroedModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const { activeMonthSummaries, zeroedMonthSummaries } = useMemo(() => {
    if (!member) return { activeMonthSummaries: [], zeroedMonthSummaries: [] };
    const monthsData: Record<string, { total: number; paid: number }> = {};

    (group.transactions || []).forEach((tx) => {
      const txMonth = getTxMonth(tx);
      if (!txMonth) return;
      if (
        tx.assignedTo === memberId ||
        (tx.splits && tx.splits.some((s) => s.memberId === memberId))
      ) {
        if (!monthsData[txMonth]) monthsData[txMonth] = { total: 0, paid: 0 };
        const splitEntry = tx.splits?.find((s) => s.memberId === memberId);
        const amt = splitEntry
          ? parseFloat(String(splitEntry.amount || 0))
          : parseFloat(String(tx.amount || 0));
        monthsData[txMonth].total += amt;
      }
    });

    (group.payments || []).forEach((p) => {
      if (p.memberId === memberId && monthsData[p.month]) {
        monthsData[p.month].paid += parseFloat(String(p.amount || 0));
      }
    });

    const currObj = parseMonthStr(getCurrentMonthStr());
    const allList = Object.keys(monthsData)
      .map((month) => ({
        month,
        total: monthsData[month].total,
        paid: monthsData[month].paid,
        rest: monthsData[month].total - monthsData[month].paid,
        dateObj: parseMonthStr(month),
      }))
      .sort((a, b) => a.dateObj.getTime() - b.dateObj.getTime());

    const activeList = allList.filter(
      (m) => !(m.dateObj < currObj && m.rest <= 0.05)
    );
    const zeroedList = allList
      .filter((m) => m.dateObj < currObj && m.rest <= 0.05)
      .reverse();
    return { activeMonthSummaries: activeList, zeroedMonthSummaries: zeroedList };
  }, [group.transactions, group.payments, memberId, member]);

  const monthTxs = useMemo(() => {
    return (group.transactions || [])
      .filter(
        (tx) =>
          getTxMonth(tx) === selectedMonth &&
          (tx.assignedTo === memberId ||
            (tx.splits && tx.splits.some((s) => s.memberId === memberId)))
      )
      .map((tx) => {
        const splitEntry = tx.splits?.find((s) => s.memberId === memberId);
        return {
          ...tx,
          displayAmount: splitEntry
            ? parseFloat(String(splitEntry.amount || 0))
            : parseFloat(String(tx.amount || 0)),
        };
      });
  }, [group.transactions, selectedMonth, memberId]);

  const memberCardTxs = useMemo(
    () => monthTxs.filter((tx) => tx.bank !== 'Empréstimo' && tx.type !== 'loan'),
    [monthTxs]
  );

  const filteredCardTxs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return memberCardTxs;
    return memberCardTxs.filter(
      (tx) =>
        (tx.description || '').toLowerCase().includes(q) ||
        (tx.bank || '').toLowerCase().includes(q) ||
        (tx.date || '').toLowerCase().includes(q)
    );
  }, [memberCardTxs, searchQuery]);

  const memberCardPayments = useMemo(
    () =>
      (group.payments || []).filter(
        (p) =>
          p.memberId === memberId &&
          p.month === selectedMonth &&
          p.type !== 'emprestimo'
      ),
    [group.payments, memberId, selectedMonth]
  );

  const memberLoanPayments = useMemo(
    () =>
      (group.payments || []).filter(
        (p) =>
          p.memberId === memberId &&
          p.month === selectedMonth &&
          p.type === 'emprestimo'
      ),
    [group.payments, memberId, selectedMonth]
  );

  const memberLoanTxs = useMemo(() => {
    const rawLoans = monthTxs.filter(
      (tx) => tx.bank === 'Empréstimo' || tx.type === 'loan'
    );
    const paidLoanIds = new Set(
      memberLoanPayments.filter((p) => p.loanId).map((p) => p.loanId)
    );
    let genericPaidPool = memberLoanPayments
      .filter((p) => !p.loanId)
      .reduce((a, c) => a + parseFloat(String(c.amount || 0)), 0);

    return rawLoans.map((loan) => {
      if (loan.paid || paidLoanIds.has(loan.id)) {
        return { ...loan, isPaidLoan: true };
      }
      if (
        genericPaidPool >= loan.displayAmount - 0.05 &&
        loan.displayAmount > 0
      ) {
        genericPaidPool -= loan.displayAmount;
        return { ...loan, isPaidLoan: true };
      }
      return { ...loan, isPaidLoan: false };
    });
  }, [monthTxs, memberLoanPayments]);

  const loanStateKey = memberLoanTxs
    .map((l) => `${l.id}_${l.isPaidLoan}`)
    .join(',');

  useEffect(() => {
    setIncludeCardInCalc(true);
    setSelectedLoanIds(
      memberLoanTxs.filter((l) => !l.isPaidLoan).map((l) => l.id)
    );
  }, [selectedMonth, loanStateKey]);

  if (!member) {
    return (
      <div className="p-8 text-center font-bold text-gray-500">
        Familiar não encontrado.
      </div>
    );
  }

  const cardTotal = memberCardTxs.reduce((acc, tx) => acc + tx.displayAmount, 0);
  const myPaidCard = memberCardPayments.reduce(
    (a, c) => a + parseFloat(String(c.amount || 0)),
    0
  );
  const myPaidLoan = memberLoanPayments.reduce(
    (a, c) => a + parseFloat(String(c.amount || 0)),
    0
  );
  const cardRest = Math.max(0, cardTotal - myPaidCard);

  const isClosed = group.invoiceStatuses?.[selectedMonth] || false;

  const toggleLoanSelection = (loanId: string, isPaidLoan: boolean) => {
    if (isPaidLoan) return;
    setSelectedLoanIds((prev) =>
      prev.includes(loanId)
        ? prev.filter((id) => id !== loanId)
        : [...prev, loanId]
    );
  };

  const unpaidLoanTxs = memberLoanTxs.filter((l) => !l.isPaidLoan);
  const selectedLoansSum = unpaidLoanTxs
    .filter((l) => selectedLoanIds.includes(l.id))
    .reduce((acc, l) => acc + l.displayAmount, 0);

  const effectiveCardForCalc = includeCardInCalc ? Math.max(0, cardRest) : 0;
  const genericUnmatchedLoanPaid = Math.max(
    0,
    myPaidLoan -
      memberLoanTxs
        .filter((l) => l.isPaidLoan)
        .reduce((a, l) => a + l.displayAmount, 0)
  );
  const effectiveLoansForCalc = Math.max(
    0,
    selectedLoansSum - genericUnmatchedLoanPaid
  );

  const calculatedTotalToPay = effectiveCardForCalc + effectiveLoansForCalc;
  const selectedCount =
    (includeCardInCalc && cardRest > 0 ? 1 : 0) +
    unpaidLoanTxs.filter((l) => selectedLoanIds.includes(l.id)).length;

  return (
    <div className="pb-16 min-h-screen bg-gray-50 fade-in w-full max-w-lg mx-auto overflow-x-hidden">
      <div className="bg-gray-900 pt-6 pb-5 rounded-b-[2rem] shadow-xl text-white px-5">
        <div className="flex justify-between items-center mb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-indigo-600 rounded-full flex items-center justify-center font-black text-lg">
              {member.name.charAt(0).toUpperCase()}
            </div>
            <div>
              <h1 className="font-black text-[15px]">{member.name}</h1>
              <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">
                Mês de Referência: {selectedMonth}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            {zeroedMonthSummaries.length > 0 && (
              <button
                type="button"
                onClick={() => setIsZeroedModalOpen(true)}
                className="bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 px-2.5 py-2 rounded-xl text-[10px] font-black uppercase flex items-center gap-1 transition-colors"
                title="Consultar faturas antigas já pagas"
              >
                <Archive className="w-3.5 h-3.5" /> Zeradas (
                {zeroedMonthSummaries.length})
              </button>
            )}
            <button
              type="button"
              onClick={onLogout}
              className="text-gray-400 hover:text-white bg-white/10 p-2 rounded-xl transition-colors"
              title="Trocar familiar"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div
          className={`mb-3 p-2.5 rounded-xl flex items-center justify-between gap-2 text-[10px] font-bold border ${
            isClosed
              ? 'bg-red-500/15 text-red-300 border-red-500/30'
              : 'bg-green-500/15 text-green-300 border-green-500/30'
          }`}
        >
          <div className="flex items-center gap-2">
            {isClosed ? (
              <Lock className="w-4 h-4 shrink-0" />
            ) : (
              <Unlock className="w-4 h-4 shrink-0" />
            )}
            <span>
              {isClosed
                ? 'Fatura Fechada: O valor não sofrerá mais alterações.'
                : 'Fatura Aberta: O administrador ainda está lançando.'}
            </span>
          </div>
          <span className="text-[8px] font-black uppercase px-2 py-0.5 rounded bg-black/30 shrink-0">
            {isClosed ? 'Fechada' : 'Aberta'}
          </span>
        </div>

        <div className="mb-2">
          <div
            onClick={() => setIncludeCardInCalc(!includeCardInCalc)}
            className={`p-3 rounded-2xl border transition-all cursor-pointer ${
              includeCardInCalc
                ? 'bg-indigo-950/80 border-indigo-500/60 shadow-md'
                : 'bg-gray-800/40 border-gray-800 opacity-60'
            }`}
          >
            <div className="flex justify-between items-center">
              <div className="flex items-center gap-3">
                <div
                  className={`w-6 h-6 rounded-lg flex items-center justify-center border transition-colors shrink-0 ${
                    includeCardInCalc
                      ? 'bg-indigo-500 border-indigo-400 text-white'
                      : 'border-gray-600 bg-gray-800 text-transparent'
                  }`}
                >
                  <Check className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-indigo-300 text-[10px] font-black uppercase tracking-widest mb-0.5">
                    💳 Fatura dos Cartões ({selectedMonth})
                  </p>
                  <div
                    className={`text-2xl font-black tracking-tight ${
                      cardRest <= 0 ? 'text-green-400' : 'text-white'
                    }`}
                  >
                    {formatMoney(cardRest)}
                  </div>
                </div>
              </div>
              <span className="text-[9px] font-bold text-indigo-300 bg-indigo-500/20 px-2 py-1 rounded-lg border border-indigo-500/30">
                {includeCardInCalc ? 'Somando' : 'Ignorado'}
              </span>
            </div>

            {myPaidCard > 0 && (
              <div className="mt-2.5 pt-2 border-t border-indigo-500/30 flex flex-wrap items-center justify-between gap-1 text-[10px]">
                <span className="text-indigo-200 font-semibold">
                  Total Compras: <b>{formatMoney(cardTotal)}</b>
                </span>
                <span className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 px-2 py-0.5 rounded-md font-black">
                  ✅ Já Pago (Parcial): -{formatMoney(myPaidCard)}
                </span>
              </div>
            )}
          </div>

          <div className="mt-3 pt-3 border-t border-gray-800">
            <div className="flex justify-between items-center mb-2">
              <p className="text-[10px] text-amber-400 uppercase font-black tracking-wider flex items-center gap-1.5">
                🏦 Empréstimos Separados ({unpaidLoanTxs.length} em aberto)
              </p>
              {myPaidLoan > 0 && (
                <span className="text-[9px] bg-green-500/20 text-green-300 px-2 py-0.5 rounded font-bold">
                  Pago: {formatMoney(myPaidLoan)}
                </span>
              )}
            </div>

            {memberLoanTxs.length === 0 ? (
              <p className="text-[11px] text-gray-500 font-bold bg-gray-800/50 p-2.5 rounded-xl border border-gray-800">
                Nenhum empréstimo registrado para este mês.
              </p>
            ) : (
              <div className="space-y-1.5">
                {memberLoanTxs.map((loan) => {
                  const loanDay = loan.date ? loan.date.substring(0, 2) : '--';
                  const isLoanSelected =
                    !loan.isPaidLoan && selectedLoanIds.includes(loan.id);
                  return (
                    <div
                      key={loan.id}
                      onClick={() =>
                        toggleLoanSelection(loan.id, loan.isPaidLoan)
                      }
                      className={`p-2.5 rounded-xl flex justify-between items-center border transition-all ${
                        loan.isPaidLoan
                          ? 'bg-emerald-950/30 border-emerald-700/40 opacity-60 cursor-default'
                          : isLoanSelected
                          ? 'bg-gray-800 border-amber-500/60 shadow-sm cursor-pointer'
                          : 'bg-gray-800/30 border-gray-800 opacity-55 cursor-pointer'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 truncate pr-2">
                        <div
                          className={`w-5 h-5 rounded-md flex items-center justify-center border transition-colors shrink-0 ${
                            loan.isPaidLoan
                              ? 'bg-emerald-600 border-emerald-500 text-white'
                              : isLoanSelected
                              ? 'bg-amber-500 border-amber-400 text-gray-950'
                              : 'border-gray-600 bg-gray-900 text-transparent'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" />
                        </div>
                        <div
                          className={`${
                            loan.isPaidLoan
                              ? 'bg-emerald-700 text-white'
                              : 'bg-amber-500 text-gray-950'
                          } font-black px-2 py-1 rounded-lg text-center shrink-0`}
                        >
                          <span className="text-[8px] uppercase block leading-none">
                            Dia
                          </span>
                          <span className="text-[12px] leading-none">
                            {loanDay}
                          </span>
                        </div>
                        <div className="truncate">
                          <p
                            className={`text-[12px] font-bold truncate ${
                              loan.isPaidLoan
                                ? 'line-through text-emerald-300'
                                : 'text-white'
                            }`}
                          >
                            {loan.description}
                          </p>
                          <p className="text-[9px] text-gray-400 font-bold uppercase">
                            {loan.isPaidLoan
                              ? '✅ EMPRÉSTIMO JÁ PAGO'
                              : `Vencimento dia ${loan.date}`}
                          </p>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div
                          className={`text-[13px] font-black ${
                            loan.isPaidLoan
                              ? 'line-through text-emerald-400'
                              : 'text-amber-400'
                          }`}
                        >
                          {formatMoney(loan.displayAmount)}
                        </div>
                        {loan.isPaidLoan && (
                          <span className="text-[8px] font-black uppercase bg-emerald-500/20 text-emerald-300 px-1.5 py-0.5 rounded">
                            PAGO
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="mt-3 bg-gradient-to-r from-emerald-950 to-teal-900 border border-emerald-500/40 p-3 rounded-2xl shadow-lg">
            <div className="flex justify-between items-center mb-1">
              <span className="text-[9px] font-black uppercase tracking-wider text-emerald-300 flex items-center gap-1">
                <Calculator className="w-3.5 h-3.5" /> Soma para Pagamento (
                {selectedCount} {selectedCount === 1 ? 'item' : 'itens'})
              </span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setIncludeCardInCalc(true);
                    setSelectedLoanIds(unpaidLoanTxs.map((l) => l.id));
                  }}
                  className="text-[9px] font-bold bg-emerald-800/60 hover:bg-emerald-700/60 text-emerald-200 px-2 py-0.5 rounded border border-emerald-600/30"
                >
                  Tudo Pendente
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIncludeCardInCalc(false);
                    setSelectedLoanIds([]);
                  }}
                  className="text-[9px] font-bold bg-gray-900/50 hover:bg-gray-900/80 text-gray-300 px-2 py-0.5 rounded border border-white/10"
                >
                  Limpar
                </button>
              </div>
            </div>
            <div className="flex justify-between items-baseline">
              <p className="text-[10px] text-emerald-200/80 font-medium">
                Toque nos itens acima p/ somar ou separar:
              </p>
              <span className="text-xl font-black text-emerald-400 tracking-tight">
                {formatMoney(calculatedTotalToPay)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {activeMonthSummaries.length > 0 && (
        <div className="mt-4 w-full">
          <div className="flex gap-2 overflow-x-auto hide-scroll pb-2 px-5">
            {activeMonthSummaries.map(({ month, rest }) => (
              <button
                key={month}
                type="button"
                onClick={() => setSelectedMonth(month)}
                className={`flex flex-col items-center justify-center p-2 rounded-2xl shrink-0 border transition-all w-[76px] shadow-sm ${
                  selectedMonth === month
                    ? 'bg-indigo-600 border-indigo-500 text-white transform scale-105'
                    : 'bg-white border-gray-200 text-gray-600'
                }`}
              >
                <span
                  className={`text-[9px] font-black uppercase mb-1 ${
                    selectedMonth === month
                      ? 'text-indigo-200'
                      : 'text-gray-400'
                  }`}
                >
                  {month}
                </span>
                <span
                  className={`font-black text-[10px] truncate w-full ${
                    rest <= 0 ? 'text-green-500' : ''
                  }`}
                >
                  {formatMoney(rest)}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="px-3 mt-4 space-y-4">
        {(memberCardPayments.length > 0 || memberLoanPayments.length > 0) && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3 space-y-1.5 shadow-sm">
            <h3 className="text-[10px] font-black uppercase text-emerald-900 flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                Pagamentos Já Realizados em {selectedMonth}
              </span>
              <span className="text-emerald-700 font-black">
                -{formatMoney(myPaidCard + myPaidLoan)}
              </span>
            </h3>
            {memberCardPayments.map((p) => (
              <div
                key={p.id}
                className="bg-white/90 px-2.5 py-1.5 rounded-xl border border-emerald-200/80 flex justify-between items-center text-[11px]"
              >
                <div className="flex items-center gap-2">
                  <span className="text-[9px] font-black bg-emerald-600 text-white px-1.5 py-0.5 rounded uppercase">
                    💳 Cartão
                  </span>
                  <span className="font-bold text-gray-700">
                    Pagamento registrado em {p.date}
                  </span>
                </div>
                <span className="font-black text-emerald-700">
                  -{formatMoney(p.amount)}
                </span>
              </div>
            ))}
            {memberLoanPayments.map((p) => (
              <div
                key={p.id}
                className="bg-white/90 px-2.5 py-1.5 rounded-xl border border-emerald-200/80 flex justify-between items-center text-[11px]"
              >
                <div className="flex items-center gap-2 truncate pr-2">
                  <span className="text-[9px] font-black bg-gray-900 text-amber-400 px-1.5 py-0.5 rounded uppercase shrink-0">
                    🏦 Empréstimo
                  </span>
                  <span className="font-bold text-gray-700 truncate">
                    {p.loanDesc || `Pago em ${p.date}`}
                  </span>
                </div>
                <span className="font-black text-emerald-700 shrink-0">
                  -{formatMoney(p.amount)}
                </span>
              </div>
            ))}
          </div>
        )}

        {memberLoanTxs.length > 0 && (
          <div className="space-y-1.5">
            <h3 className="text-[10px] font-black uppercase text-gray-700 px-1 flex items-center gap-1.5">
              <Landmark className="w-3.5 h-3.5 text-gray-800" /> Empréstimos do
              Mês ({memberLoanTxs.length})
            </h3>
            {memberLoanTxs.map((tx) => {
              const safeDateDisplay = tx.date ? tx.date.substring(0, 2) : '--';
              const isLoanSelected =
                !tx.isPaidLoan && selectedLoanIds.includes(tx.id);
              return (
                <div
                  key={tx.id}
                  onClick={() => toggleLoanSelection(tx.id, tx.isPaidLoan)}
                  className={`bg-white p-2.5 rounded-xl shadow-sm border border-l-4 flex justify-between items-center transition-opacity ${
                    tx.isPaidLoan
                      ? 'border-emerald-500 bg-emerald-50/40 opacity-75 cursor-default'
                      : isLoanSelected
                      ? 'border-gray-800 cursor-pointer'
                      : 'border-gray-300 opacity-50 cursor-pointer'
                  }`}
                >
                  <div className="flex gap-2.5 items-center truncate pr-2">
                    <div
                      className={`w-10 h-10 rounded-lg flex flex-col items-center justify-center shrink-0 border text-white ${
                        tx.isPaidLoan
                          ? 'bg-emerald-600 border-emerald-500'
                          : 'bg-gray-900 border-gray-800'
                      }`}
                    >
                      <span
                        className={`text-[7px] font-bold uppercase leading-none mb-0.5 ${
                          tx.isPaidLoan ? 'text-emerald-100' : 'text-amber-400'
                        }`}
                      >
                        Dia
                      </span>
                      <span className="text-[13px] font-black leading-none">
                        {safeDateDisplay}
                      </span>
                    </div>
                    <div className="truncate">
                      <p
                        className={`font-bold text-[11px] truncate ${
                          tx.isPaidLoan
                            ? 'line-through text-emerald-800'
                            : 'text-gray-900'
                        }`}
                      >
                        {tx.description || 'Empréstimo'}
                      </p>
                      <span
                        className={`text-[8px] font-bold px-1.5 py-0.5 rounded uppercase inline-block mt-0.5 ${
                          tx.isPaidLoan
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-gray-800 text-amber-400'
                        }`}
                      >
                        {tx.isPaidLoan
                          ? '✅ PAGO'
                          : `🏦 Vencimento Dia ${safeDateDisplay}`}
                      </span>
                    </div>
                  </div>
                  <div
                    className={`font-black text-[12px] shrink-0 ${
                      tx.isPaidLoan
                        ? 'line-through text-emerald-600'
                        : 'text-gray-900'
                    }`}
                  >
                    {formatMoney(tx.displayAmount)}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div className="space-y-1.5">
          <h3 className="text-[10px] font-black uppercase text-indigo-700 px-1 flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <CreditCard className="w-3.5 h-3.5 text-indigo-600" /> Compras nos
              Cartões ({memberCardTxs.length})
            </span>
            {myPaidCard > 0 && (
              <span className="text-[9px] text-emerald-700 font-black">
                Restam {formatMoney(cardRest)} de {formatMoney(cardTotal)}
              </span>
            )}
          </h3>

          {memberCardTxs.length > 4 && (
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar compra por loja, cartão ou data..."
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

          {filteredCardTxs.length === 0 ? (
            <p className="text-center text-gray-400 text-[11px] py-6 bg-white rounded-2xl border border-dashed">
              {searchQuery
                ? 'Nenhuma compra encontrada para essa busca.'
                : 'Nenhuma compra de cartão registrada neste mês.'}
            </p>
          ) : (
            filteredCardTxs.map((tx) => {
              const safeDateDisplay = tx.date ? tx.date.substring(0, 2) : '--';
              const bColor = resolveBankColor(tx.bank, group.banks);
              return (
                <div
                  key={tx.id}
                  style={{ borderLeftColor: bColor, borderLeftWidth: '5px' }}
                  className="bg-white p-2.5 rounded-xl shadow-sm border border-gray-200 flex justify-between items-center"
                >
                  <div className="flex gap-2.5 items-center truncate pr-2">
                    <div
                      className="w-9 h-9 rounded-lg flex flex-col items-center justify-center shrink-0 border"
                      style={{
                        backgroundColor: `${bColor}12`,
                        borderColor: `${bColor}35`,
                      }}
                    >
                      <span
                        className="text-[7px] font-bold uppercase leading-none mb-0.5"
                        style={{ color: bColor }}
                      >
                        Dia
                      </span>
                      <span
                        className="text-[12px] font-black leading-none"
                        style={{ color: bColor }}
                      >
                        {safeDateDisplay}
                      </span>
                    </div>
                    <div className="truncate">
                      <p
                        className="font-black text-[11px] truncate"
                        style={{ color: bColor }}
                      >
                        {tx.description || 'Sem descrição'}
                      </p>
                      <div className="flex gap-1 mt-0.5">
                        <span
                          className="text-[8px] font-black px-1.5 py-0.5 rounded uppercase text-white"
                          style={{ backgroundColor: bColor }}
                        >
                          {tx.bank || 'Cartão'}
                        </span>
                        {tx.splits && tx.splits.length > 0 && (
                          <span className="text-[8px] font-bold px-1.5 py-0.5 rounded bg-blue-50 text-blue-600 uppercase">
                            Rateio
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div
                    className={`font-black text-[12px] shrink-0 ${
                      tx.displayAmount < 0 ? 'text-green-600' : 'text-gray-900'
                    }`}
                  >
                    {formatMoney(tx.displayAmount)}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      <Modal
        isOpen={isZeroedModalOpen}
        onClose={() => setIsZeroedModalOpen(false)}
        title="Faturas Anteriores Zeradas"
      >
        <div className="space-y-2">
          <p className="text-[10px] text-gray-500 font-semibold">
            Toque em qualquer fatura passada já quitada para rever o
            detalhamento das suas compras:
          </p>
          {zeroedMonthSummaries.length === 0 ? (
            <p className="text-center text-gray-400 text-xs py-6">
              Nenhuma fatura anterior zerada.
            </p>
          ) : (
            zeroedMonthSummaries.map((item) => (
              <div
                key={item.month}
                onClick={() => {
                  setSelectedMonth(item.month);
                  setIsZeroedModalOpen(false);
                }}
                className="p-3 rounded-xl border border-emerald-200 bg-emerald-50/50 hover:bg-emerald-50 cursor-pointer flex justify-between items-center transition-colors"
              >
                <div>
                  <span className="font-black text-[13px] text-gray-900">
                    Fatura {item.month}
                  </span>
                  <p className="text-[10px] text-emerald-700 font-bold">
                    Total: {formatMoney(item.total)} • Pago:{' '}
                    {formatMoney(item.paid)}
                  </p>
                </div>
                <span className="bg-emerald-600 text-white text-[9px] font-black uppercase px-2.5 py-1 rounded-lg">
                  Zerada ✓
                </span>
              </div>
            ))
          )}
        </div>
      </Modal>
    </div>
  );
};
