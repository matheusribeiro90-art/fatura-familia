import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-4 left-4 z-[9998] flex items-center gap-2 rounded-xl bg-amber-500 px-3 py-2 text-[11px] font-bold text-white shadow-lg fade-in">
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Sem conexão — exibindo dados em cache</span>
    </div>
  );
};
