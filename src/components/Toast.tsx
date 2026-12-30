import React from 'react';
import { CheckCircle2, AlertCircle, Info } from 'lucide-react';
import { ToastMessage } from '../types';

interface ToastContainerProps {
  toasts: ToastMessage[];
}

export const ToastContainer: React.FC<ToastContainerProps> = ({ toasts }) => {
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[10000] flex flex-col gap-2 w-[calc(100%-2rem)] max-w-sm pointer-events-none">
      {toasts.map((toast) => {
        const styles =
          toast.variant === 'error'
            ? 'bg-red-600 text-white border-red-500'
            : toast.variant === 'info'
            ? 'bg-slate-900 text-white border-slate-700'
            : 'bg-emerald-600 text-white border-emerald-500';
        const Icon =
          toast.variant === 'error'
            ? AlertCircle
            : toast.variant === 'info'
            ? Info
            : CheckCircle2;

        return (
          <div
            key={toast.id}
            className={`${styles} border px-3.5 py-2.5 rounded-xl shadow-lg flex items-center gap-2 text-xs font-bold fade-in`}
          >
            <Icon className="w-4 h-4 shrink-0" />
            <span>{toast.text}</span>
          </div>
        );
      })}
    </div>
  );
};
