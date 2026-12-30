import React, { useState } from 'react';
import { Download, Share, PlusSquare, Smartphone } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { Modal } from './Modal';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={
          compact
            ? 'inline-flex items-center gap-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-2.5 py-1 text-[10px] font-black text-white shadow-sm transition-colors'
            : 'w-full flex items-center justify-center gap-2 rounded-2xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 px-4 py-2.5 text-xs font-black text-indigo-800 transition-colors'
        }
      >
        <Download className={compact ? 'w-3 h-3' : 'w-4 h-4'} />
        {compact ? 'Instalar' : 'Instalar App no Celular'}
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={
            compact
              ? 'inline-flex items-center gap-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 px-2.5 py-1 text-[10px] font-black text-indigo-700 transition-colors'
              : 'w-full flex items-center justify-center gap-2 rounded-2xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 px-4 py-2.5 text-xs font-black text-indigo-800 transition-colors'
          }
        >
          <Smartphone className={compact ? 'w-3 h-3' : 'w-4 h-4'} />
          {compact ? 'Instalar' : 'Instalar no iPhone / iPad'}
        </button>

        <Modal
          isOpen={showIOSGuide}
          onClose={() => setShowIOSGuide(false)}
          title="Instalar no iPhone / iPad"
        >
          <div className="space-y-4">
            <div className="flex items-center gap-3 bg-indigo-50 p-3 rounded-xl border border-indigo-100">
              <img
                src="/pwa-192x192.png"
                alt="Ícone Fatura Família"
                className="w-12 h-12 rounded-xl shadow-md shrink-0"
                referrerPolicy="no-referrer"
              />
              <div>
                <p className="text-xs font-black text-indigo-950">
                  Fatura Família
                </p>
                <p className="text-[11px] text-indigo-700 font-medium">
                  Adicione à tela inicial para abrir como aplicativo.
                </p>
              </div>
            </div>

            <div className="space-y-2.5 text-xs text-slate-700 font-medium">
              <div className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-indigo-600 text-white text-[10px] font-black flex items-center justify-center shrink-0 mt-0.5">
                  1
                </span>
                <p>
                  Toque no botão{' '}
                  <strong className="inline-flex items-center gap-1 text-indigo-700">
                    <Share className="w-3.5 h-3.5" /> Compartilhar
                  </strong>{' '}
                  na barra do Safari.
                </p>
              </div>
              <div className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-indigo-600 text-white text-[10px] font-black flex items-center justify-center shrink-0 mt-0.5">
                  2
                </span>
                <p>
                  Role para baixo e toque em{' '}
                  <strong className="inline-flex items-center gap-1 text-indigo-700">
                    <PlusSquare className="w-3.5 h-3.5" /> Adicionar à Tela de
                    Início
                  </strong>
                  .
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="w-full rounded-xl bg-indigo-600 hover:bg-indigo-700 py-2.5 text-xs font-black text-white uppercase transition-colors"
            >
              Entendi
            </button>
          </div>
        </Modal>
      </>
    );
  }

  return null;
};
