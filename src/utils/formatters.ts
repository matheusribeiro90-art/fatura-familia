import { BankConfig, Transaction } from '../types';

export const DEFAULT_BANK_COLORS_MAP: Record<string, string> = {
  nubank: '#8b5cf6',
  inter: '#f97316',
  'mercado pago': '#009ee3',
  itau: '#ec7000',
  itaú: '#ec7000',
  bradesco: '#cc092f',
  santander: '#ec0000',
  c6: '#1f2937',
  xp: '#111827',
  caixa: '#005ca9',
  'banco do brasil': '#d97706',
};

export const DEFAULT_BANKS: BankConfig[] = [
  { name: 'Nubank', color: '#8b5cf6' },
  { name: 'Inter', color: '#f97316' },
  { name: 'Mercado Pago', color: '#009ee3' },
];

export const resolveBankColor = (bankName?: string, banksArray: BankConfig[] = []): string => {
  if (!bankName) return '#4f46e5';
  const clean = bankName.trim().toLowerCase();
  const found = (banksArray || []).find(
    (b) => (b.name || '').trim().toLowerCase() === clean
  );
  if (found && found.color) return found.color;
  if (DEFAULT_BANK_COLORS_MAP[clean]) return DEFAULT_BANK_COLORS_MAP[clean];
  for (const [k, v] of Object.entries(DEFAULT_BANK_COLORS_MAP)) {
    if (clean.includes(k)) return v;
  }
  return '#4f46e5';
};

export const formatMoney = (val: number | string | undefined | null): string =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(
    parseFloat(String(val ?? 0)) || 0
  );

export const generateCode = (len: number): string => {
  const c = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let r = '';
  for (let i = 0; i < len; i++) {
    r += c.charAt(Math.floor(Math.random() * c.length));
  }
  return r;
};

export const getCurrentMonthStr = (): string => {
  const d = new Date();
  return `${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
};

export const getNextMonthStr = (monthStr?: string): string => {
  if (!monthStr || monthStr === 'Todos') return getCurrentMonthStr();
  const [m, y] = monthStr.split('/');
  let nextM = parseInt(m, 10) + 1;
  let nextY = parseInt(y, 10);
  if (nextM > 12) {
    nextM = 1;
    nextY++;
  }
  return `${String(nextM).padStart(2, '0')}/${nextY}`;
};

export const safeExtractMonth = (dateString?: string): string => {
  if (!dateString) return '';
  const match = dateString.match(/\d{2}\/(\d{2}(?:\/\d{4})?)/);
  if (!match) return '';
  let mStr = match[1];
  if (mStr.length === 2) mStr += `/${new Date().getFullYear()}`;
  return mStr;
};

export const parseMonthStr = (str?: string): Date => {
  if (!str || str === 'Todos') return new Date(9999, 11);
  const [m, y] = str.split('/');
  return new Date(Number(y), Number(m) - 1);
};

export const normalizeString = (str?: string): string =>
  (str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

export const getTxMonth = (tx: Pick<Transaction, 'invoiceMonth' | 'date'>): string =>
  tx.invoiceMonth || safeExtractMonth(tx.date);

export const copyTextToClipboard = async (text: string): Promise<boolean> => {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const textArea = document.createElement('textarea');
    textArea.value = text;
    textArea.style.position = 'fixed';
    textArea.style.left = '-9999px';
    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textArea);
    return ok;
  } catch {
    return false;
  }
};
