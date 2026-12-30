export interface BankConfig {
  name: string;
  color: string;
}

export interface Member {
  id: string;
  name: string;
  cardEndings?: string;
}

export interface TransactionSplit {
  memberId: string;
  amount: number;
}

export interface Transaction {
  id: string;
  date: string;
  description: string;
  amount: number;
  assignedTo?: string | null;
  splits?: TransactionSplit[] | null;
  bank?: string;
  type?: 'card' | 'loan' | string;
  paid?: boolean;
  isFuture?: boolean;
  invoiceMonth?: string;
}

export interface Payment {
  id: string;
  memberId: string;
  amount: number;
  type: 'cartao' | 'emprestimo' | string;
  month: string;
  date: string;
  loanId?: string | null;
  loanDesc?: string | null;
}

export interface GroupData {
  id: string;
  shortCode?: string;
  members?: Member[];
  banks?: BankConfig[];
  transactions?: Transaction[];
  payments?: Payment[];
  invoiceStatuses?: Record<string, boolean>;
}

export interface RawParsedTransaction {
  date: string;
  description: string;
  amount: number;
  isPayment: boolean;
  isRefund: boolean;
}

export interface ImportPreviewItem extends RawParsedTransaction {
  id: string;
  selected: boolean;
  isDup: boolean;
  forward: Transaction[];
  assignedTo: string | null;
  invoiceMonth: string;
}

export interface MemberMonthTotal {
  card: number;
  loan: number;
  pCard: number;
  pLoan: number;
}

export interface ZeroedMonthSummary {
  month: string;
  total: number;
  paid: number;
  rest?: number;
  txCount?: number;
}

export interface ConfirmActionState {
  message: string;
  onConfirm: () => Promise<void> | void;
}

export interface PaymentModalState {
  open: boolean;
  memberId: string | null;
  type: 'cartao' | 'emprestimo';
  amount: string;
  loanId: string | null;
}

export type ImportFilterType = 'all' | 'new' | 'dup' | 'ignored';
export type AdminTabType = 'transactions' | 'summary' | 'loans' | 'config';
export type AppViewType = 'landing' | 'select_member' | 'admin' | 'member';
export type ToastVariant = 'success' | 'error' | 'info';

export interface ToastMessage {
  id: string;
  text: string;
  variant: ToastVariant;
}
