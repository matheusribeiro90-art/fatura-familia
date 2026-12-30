import React from 'react';
import { Shield, Users, Loader2, ArrowLeft } from 'lucide-react';
import { GroupData } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

interface LandingViewProps {
  email: string;
  setEmail: (val: string) => void;
  password: string;
  setPassword: (val: string) => void;
  code: string;
  setCode: (val: string) => void;
  err: string;
  isSubmittingAdmin: boolean;
  isSubmittingCode: boolean;
  onAdminSubmit: (e: React.FormEvent) => void;
  onFamilyCodeSubmit: (e: React.FormEvent) => void;
}

export const LandingView: React.FC<LandingViewProps> = ({
  email,
  setEmail,
  password,
  setPassword,
  code,
  setCode,
  err,
  isSubmittingAdmin,
  isSubmittingCode,
  onAdminSubmit,
  onFamilyCodeSubmit,
}) => {
  return (
    <div className="max-w-sm mx-auto space-y-3.5 py-6 fade-in">
      <div className="text-center mb-3">
        <img
          src="/pwa-192x192.png"
          alt="Fatura Família"
          referrerPolicy="no-referrer"
          className="w-16 h-16 rounded-2xl mx-auto mb-2.5 shadow-lg shadow-indigo-900/20 object-cover"
        />
        <h1 className="text-xl font-black text-slate-900 tracking-tight">
          Fatura Família
        </h1>
        <p className="text-[11px] text-slate-500 font-medium">
          Divisão inteligente de contas e cartões
        </p>
      </div>

      {err && (
        <div className="bg-red-50 text-red-600 p-2.5 rounded-xl text-[11px] font-bold text-center border border-red-100 fade-in">
          {err}
        </div>
      )}

      <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200/80">
        <h2 className="text-xs font-black text-slate-800 mb-2.5 flex items-center gap-1.5">
          <Shield className="w-4 h-4 text-indigo-600" /> Sou Administrador
        </h2>
        <form onSubmit={onAdminSubmit} className="space-y-2.5">
          <input
            type="email"
            placeholder="E-mail"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full p-2.5 border border-slate-200 rounded-xl text-[13px] font-bold bg-slate-50 focus:bg-white focus:border-indigo-500 outline-none transition-colors"
            required
          />
          <input
            type="password"
            placeholder="Senha"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full p-2.5 border border-slate-200 rounded-xl text-[13px] font-bold bg-slate-50 focus:bg-white focus:border-indigo-500 outline-none transition-colors"
            required
          />
          <button
            type="submit"
            disabled={isSubmittingAdmin}
            className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white py-2.5 rounded-xl font-black text-[12px] uppercase shadow-md active:scale-[0.99] transition-all flex items-center justify-center gap-2"
          >
            {isSubmittingAdmin ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" /> Entrando...
              </>
            ) : (
              'Entrar'
            )}
          </button>
        </form>
      </div>

      <div className="bg-slate-900 p-4 rounded-2xl shadow-md text-white">
        <h2 className="text-xs font-black mb-2.5 flex items-center gap-1.5">
          <Users className="w-4 h-4 text-indigo-400" /> Sou da Família
        </h2>
        <form onSubmit={onFamilyCodeSubmit} className="space-y-2.5">
          <input
            type="text"
            placeholder="CÓDIGO DO GRUPO"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            className="w-full p-2.5 border border-slate-700 rounded-xl font-mono text-center uppercase text-sm font-black bg-slate-800 text-white focus:border-indigo-400 outline-none tracking-widest transition-colors"
            required
          />
          <button
            type="submit"
            disabled={isSubmittingCode}
            className="w-full bg-indigo-500 hover:bg-indigo-600 disabled:opacity-60 text-white py-2.5 rounded-xl font-black text-[12px] uppercase shadow-md active:scale-[0.99] transition-all flex items-center justify-center gap-2"
          >
            {isSubmittingCode ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" /> Buscando...
              </>
            ) : (
              'Ver Minha Fatura'
            )}
          </button>
        </form>
      </div>

      <PWAInstallButton />
    </div>
  );
};

interface SelectMemberViewProps {
  group: GroupData;
  onSelectMember: (memberId: string) => void;
  onBack: () => void;
}

export const SelectMemberView: React.FC<SelectMemberViewProps> = ({
  group,
  onSelectMember,
  onBack,
}) => {
  return (
    <div className="max-w-sm mx-auto pt-8 px-4 fade-in text-center">
      <h2 className="text-lg font-black text-slate-800 mb-1">Quem é você?</h2>
      <p className="text-xs text-slate-500 mb-6 font-medium">
        Toque no seu nome para abrir sua fatura
      </p>
      <div className="grid grid-cols-2 gap-3">
        {(group.members || []).map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => onSelectMember(m.id)}
            className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm cursor-pointer hover:border-indigo-500 hover:shadow-md active:scale-95 transition-all flex flex-col items-center"
          >
            <div className="w-12 h-12 rounded-full bg-indigo-50 text-indigo-600 font-black text-lg flex items-center justify-center mb-2">
              {m.name.charAt(0).toUpperCase()}
            </div>
            <span className="font-bold text-slate-800 text-xs truncate w-full">
              {m.name}
            </span>
          </button>
        ))}
      </div>
      <button
        type="button"
        onClick={onBack}
        className="mt-8 inline-flex items-center gap-1.5 text-xs font-bold text-slate-400 hover:text-slate-600 transition-colors"
      >
        <ArrowLeft className="w-3.5 h-3.5" /> Voltar
      </button>
    </div>
  );
};
