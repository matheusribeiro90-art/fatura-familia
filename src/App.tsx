import React, { useState, useEffect, useCallback } from 'react';
import {
  auth,
  getGroupDocRef,
  getGroupsCollectionRef,
  getDoc,
  getDocs,
  onAuthStateChanged,
  onSnapshot,
  query,
  signInWithEmailAndPassword,
  signOut,
  updateDoc,
} from './lib/firebase';
import {
  AppViewType,
  GroupData,
  ToastMessage,
  ToastVariant,
} from './types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LandingView, SelectMemberView } from './components/LandingView';
import { MemberDashboard } from './components/MemberDashboard';
import { AdminDashboard } from './components/admin/AdminDashboard';
import { ToastContainer } from './components/Toast';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';

export const App: React.FC = () => {
  const [isReady, setIsReady] = useState(false);
  const [view, setView] = useState<AppViewType>('landing');
  const [currentGroup, setCurrentGroup] = useState<GroupData | null>(null);
  const [currentMemberId, setCurrentMemberId] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const [isSubmittingAdmin, setIsSubmittingAdmin] = useState(false);
  const [isSubmittingCode, setIsSubmittingCode] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback(
    (text: string, variant: ToastVariant = 'success') => {
      const id = crypto.randomUUID();
      setToasts((prev) => [...prev.slice(-2), { id, text, variant }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 2800);
    },
    []
  );

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (u) => {
      try {
        if (u && !u.isAnonymous) {
          const snap = await getDoc(getGroupDocRef(u.uid));
          if (snap.exists()) {
            setCurrentGroup({
              id: snap.id,
              ...(snap.data() as Omit<GroupData, 'id'>),
            });
            setView('admin');
          }
        }
      } catch (e) {
        console.error('Erro ao carregar grupo autenticado:', e);
      } finally {
        setIsReady(true);
      }
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!currentGroup?.id) return;
    const unsubscribe = onSnapshot(getGroupDocRef(currentGroup.id), (snap) => {
      if (snap.exists()) {
        setCurrentGroup({
          id: snap.id,
          ...(snap.data() as Omit<GroupData, 'id'>),
        });
      }
    });
    return () => unsubscribe();
  }, [currentGroup?.id]);

  const handleAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setIsSubmittingAdmin(true);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch {
      setErr('Credenciais inválidas.');
    } finally {
      setIsSubmittingAdmin(false);
    }
  };

  const handleFamilyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    const clean = code.toUpperCase().trim();
    if (!clean) return;
    setIsSubmittingCode(true);
    try {
      const q = query(getGroupsCollectionRef());
      const snap = await getDocs(q);
      let found: GroupData | null = null;
      snap.forEach((d) => {
        const data = d.data() as Omit<GroupData, 'id'>;
        if (d.id.startsWith(clean) || data.shortCode === clean) {
          found = { id: d.id, ...data };
        }
      });
      if (found) {
        setCurrentGroup(found);
        setView('select_member');
      } else {
        setErr('Código não encontrado.');
      }
    } catch {
      setErr('Erro de acesso.');
    } finally {
      setIsSubmittingCode(false);
    }
  };

  const updateGroupData = useCallback(
    async (up: Partial<GroupData>) => {
      if (!currentGroup?.id) return;
      await updateDoc(getGroupDocRef(currentGroup.id), up);
    },
    [currentGroup?.id]
  );

  if (!isReady) {
    return (
      <div className="h-screen flex items-center justify-center bg-slate-50">
        <div className="w-8 h-8 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-slate-50 font-sans w-full overflow-x-hidden">
        {view !== 'landing' && view !== 'select_member' && (
          <nav className="bg-white border-b sticky top-0 z-40 h-12 flex items-center px-4 justify-between shadow-sm">
            <div className="font-black text-xs text-indigo-950 flex items-center gap-2">
              <img
                src="/pwa-192x192.png"
                alt="FaturaFamília"
                referrerPolicy="no-referrer"
                className="w-6 h-6 rounded-md shadow-sm object-cover"
              />
              FaturaFamília
            </div>
            <div className="flex items-center gap-2">
              <PWAInstallButton compact />
              {view === 'admin' && (
                <button
                  type="button"
                  onClick={async () => {
                    await signOut(auth);
                    setCurrentGroup(null);
                    setView('landing');
                  }}
                  className="text-[10px] font-bold text-red-500 bg-red-50 hover:bg-red-100 px-2.5 py-1 rounded transition-colors"
                >
                  Sair
                </button>
              )}
            </div>
          </nav>
        )}

        <main className={view === 'landing' ? 'px-4 pt-4' : ''}>
          {view === 'landing' && (
            <LandingView
              email={email}
              setEmail={setEmail}
              password={password}
              setPassword={setPassword}
              code={code}
              setCode={setCode}
              err={err}
              isSubmittingAdmin={isSubmittingAdmin}
              isSubmittingCode={isSubmittingCode}
              onAdminSubmit={handleAdmin}
              onFamilyCodeSubmit={handleFamilyCode}
            />
          )}

          {view === 'select_member' && currentGroup && (
            <SelectMemberView
              group={currentGroup}
              onSelectMember={(memberId) => {
                setCurrentMemberId(memberId);
                setView('member');
              }}
              onBack={() => setView('landing')}
            />
          )}

          {view === 'admin' && currentGroup && (
            <AdminDashboard
              group={currentGroup}
              updateGroupData={updateGroupData}
              onNotify={notify}
            />
          )}

          {view === 'member' && currentGroup && currentMemberId && (
            <MemberDashboard
              group={currentGroup}
              memberId={currentMemberId}
              onLogout={() => setView('select_member')}
            />
          )}
        </main>
        <OfflineIndicator />
        <ToastContainer toasts={toasts} />
      </div>
    </ErrorBoundary>
  );
};

export default App;
