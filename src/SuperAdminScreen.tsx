import { useCallback, useEffect, useState } from 'react';
import {
  Shield,
  RefreshCw,
  UserCheck,
  UserX,
  KeyRound,
  Search,
  Users,
  PlayCircle,
  ToggleRight,
  ToggleLeft,
  Trash2,
  Lock,
  Delete,
  Eye,
  EyeOff,
  Settings,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { ScreenHeader } from '@/components/ScreenHeader';
import { EmptyState } from '@/components/EmptyState';
import { formatDate, formatPhoneDisplay, daysUntil } from '@/lib/format';
import type { AdminUser } from '@/lib/types';

interface SuperAdminScreenProps {
  onExit: () => void;
}

type Gate = 'loading' | 'create' | 'locked' | 'open';

export function SuperAdminScreen({ onExit }: SuperAdminScreenProps) {
  const [gate, setGate] = useState<Gate>('loading');
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [actingId, setActingId] = useState<string | null>(null);
  const [maintenance, setMaintenance] = useState(false);
  const [resetResult, setResetResult] = useState<{ name: string; password: string } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminUser | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  // Étapes du verrou
  const [pin, setPin] = useState('');
  const [pinError, setPinError] = useState(false);
  const [pinConfirm, setPinConfirm] = useState('');
  const [newPin, setNewPin] = useState('');
  const [oldPin, setOldPin] = useState('');
  const [settingsError, setSettingsError] = useState('');
  const [pinSaved, setPinSaved] = useState(false);

  const checkGate = useCallback(async () => {
    setGate('loading');
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData.session) {
        setGate('locked');
        return;
      }
      const { data: exists } = await supabase.rpc('superadmin_pin_exists');
      setGate(exists ? 'locked' : 'create');
    } catch {
      setGate('locked');
    }
  }, []);

  useEffect(() => {
    checkGate();
  }, [checkGate]);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data, error: rpcError } = await supabase.rpc('admin_list_users');
      if (rpcError) throw rpcError;
      setUsers((data as AdminUser[]) ?? []);
    } catch {
      setError('Impossible de charger la liste des gérants.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadMaintenance = useCallback(async () => {
    try {
      const { data } = await supabase
        .from('app_config')
        .select('value')
        .eq('key', 'maintenance_mode')
        .maybeSingle();
      setMaintenance(data?.value === 'true');
    } catch {
      // leave default
    }
  }, []);

  const refreshAll = useCallback(() => {
    loadUsers();
    loadMaintenance();
  }, [loadUsers, loadMaintenance]);

  // ---------- Écran de création du PIN (première ouverture) ----------
  if (gate === 'loading') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950">
        <RefreshCw size={26} className="text-slate-500 animate-spin" />
      </div>
    );
  }

  if (gate === 'create' || gate === 'locked') {
    const isCreate = gate === 'create';
    const canSubmit = isCreate
      ? newPin.length === 4 && pinConfirm.length === 4
      : pin.length === 4;

    async function submitGate() {
      setPinError(false);
      setError('');
      try {
        if (isCreate) {
          if (newPin !== pinConfirm) {
            setPinError(true);
            return;
          }
          const { error: fnErr } = await supabase.rpc('set_superadmin_pin', { p_pin: newPin });
          if (fnErr) throw fnErr;
          setNewPin('');
          setPinConfirm('');
          setGate('open');
        } else {
          const { data: ok, error: fnErr } = await supabase.rpc('verify_superadmin_pin', { p_pin: pin });
          if (fnErr) throw fnErr;
          if (!ok) {
            setPinError(true);
            setTimeout(() => setPin(''), 600);
            return;
          }
          setPin('');
          setGate('open');
        }
      } catch {
        setPinError(true);
        setError('Opération impossible. Veuillez réessayer.');
      }
    }

    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-950 px-6">
        <div className="w-16 h-16 rounded-3xl bg-slate-800 text-slate-300 flex items-center justify-center mb-4 ring-1 ring-slate-700">
          <Shield size={28} />
        </div>
        <h1 className="text-white font-bold text-lg">
          {isCreate ? 'Première configuration' : 'Accès protégé'}
        </h1>
        <p className="text-slate-500 text-sm mt-1 mb-8 text-center max-w-xs">
          {isCreate
            ? 'Créez votre code PIN Super-Admin à 4 chiffres. Il sera uniquement utilisé sur cette page.'
            : 'Entrez votre code PIN Super-Admin.'}
        </p>

        {isCreate ? (
          <div className="w-full max-w-xs space-y-4">
            <div>
              <p className="text-slate-400 text-xs mb-1.5 text-center">Nouveau code PIN</p>
              <input
                type="tel"
                inputMode="numeric"
                maxLength={4}
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-center text-2xl font-mono font-bold tracking-[0.5em] text-white outline-none focus:border-slate-500"
                placeholder="••••"
              />
            </div>
            <div>
              <p className="text-slate-400 text-xs mb-1.5 text-center">Confirmer le code</p>
              <input
                type="tel"
                inputMode="numeric"
                maxLength={4}
                value={pinConfirm}
                onChange={(e) => setPinConfirm(e.target.value.replace(/\D/g, '').slice(0, 4))}
                className={`w-full rounded-xl border bg-slate-900 px-4 py-3 text-center text-2xl font-mono font-bold tracking-[0.5em] outline-none ${
                  pinError ? 'border-red-500 text-red-400' : 'border-slate-700 text-white focus:border-slate-500'
                }`}
                placeholder="••••"
              />
              {pinError && <p className="text-xs text-red-400 text-center mt-1.5">Les codes ne correspondent pas</p>}
            </div>
            <button
              onClick={submitGate}
              disabled={!canSubmit}
              className="w-full rounded-xl bg-emerald-600 text-white py-3 text-sm font-bold active:scale-[0.98] transition disabled:opacity-40"
            >
              Créer mon code PIN
            </button>
          </div>
        ) : (
          <div className="w-full max-w-xs">
            <div className="flex gap-3 justify-center mb-6">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className={`w-14 h-14 rounded-2xl border-2 flex items-center justify-center text-2xl font-bold transition ${
                    pinError
                      ? 'border-red-500 bg-red-950 text-red-400'
                      : pin[i]
                        ? 'border-slate-500 bg-slate-800 text-white'
                        : 'border-slate-700 bg-slate-900 text-slate-600'
                  }`}
                >
                  {pin[i] ? '•' : ''}
                </div>
              ))}
            </div>
            {pinError && <p className="text-xs text-red-400 text-center mb-3">Code incorrect</p>}
            <div className="grid grid-cols-3 gap-3">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                <button
                  key={d}
                  onClick={() => { if (pin.length < 4) setPin(pin + d); }}
                  className="w-16 h-16 rounded-2xl bg-slate-800 border border-slate-700 text-xl font-bold text-white active:scale-90 active:bg-slate-700 transition"
                >
                  {d}
                </button>
              ))}
              <div />
              <button
                onClick={() => { if (pin.length < 4) setPin(pin + '0'); }}
                className="w-16 h-16 rounded-2xl bg-slate-800 border border-slate-700 text-xl font-bold text-white active:scale-90 active:bg-slate-700 transition"
              >
                0
              </button>
              <button
                onClick={() => setPin(pin.slice(0, -1))}
                className="w-16 h-16 rounded-2xl flex items-center justify-center text-slate-500 active:scale-90 transition"
                aria-label="Effacer"
              >
                <Delete size={22} />
              </button>
            </div>
            <button
              onClick={submitGate}
              disabled={pin.length !== 4}
              className="w-full mt-6 rounded-xl bg-emerald-600 text-white py-3 text-sm font-bold active:scale-[0.98] transition disabled:opacity-40"
            >
              Déverrouiller
            </button>
          </div>
        )}

        {error && <p className="text-xs text-red-400 mt-4">{error}</p>}
      </div>
    );
  }

  // ---------- Tableau de bord Super-Admin ----------
  return (
    <div className="min-h-screen bg-slate-950 pb-10">
      <header className="sticky top-0 z-20 bg-slate-950/90 backdrop-blur border-b border-slate-800">
        <div className="max-w-md mx-auto flex items-center justify-between px-5 py-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-slate-800 text-slate-300 flex items-center justify-center">
              <Shield size={16} />
            </div>
            <span className="font-bold text-white tracking-tight">Super-Admin</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setShowSettings(!showSettings)}
              className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:bg-slate-800 active:scale-90 transition"
              aria-label="Paramètres"
            >
              <Settings size={18} />
            </button>
            <button
              onClick={onExit}
              className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:bg-slate-800 active:scale-90 transition"
              aria-label="Quitter"
            >
              <Delete size={18} />
            </button>
          </div>
        </div>
        {showSettings && (
          <div className="max-w-md mx-auto px-5 pb-4 animate-fade-in">
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
              <p className="text-sm font-semibold text-white mb-3 flex items-center gap-2">
                <KeyRound size={15} className="text-slate-400" /> Modifier mon code PIN
              </p>
              <input
                type="tel"
                inputMode="numeric"
                maxLength={4}
                value={oldPin}
                onChange={(e) => setOldPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-2.5 text-white text-center font-mono tracking-widest outline-none focus:border-slate-500 mb-2"
                placeholder="Ancien code"
              />
              <input
                type="tel"
                inputMode="numeric"
                maxLength={4}
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-2.5 text-white text-center font-mono tracking-widest outline-none focus:border-slate-500 mb-3"
                placeholder="Nouveau code"
              />
              {settingsError && <p className="text-xs text-red-400 mb-2">{settingsError}</p>}
              {pinSaved && <p className="text-xs text-emerald-400 mb-2">Code PIN mis à jour.</p>}
              <button
                onClick={async () => {
                  setSettingsError('');
                  setPinSaved(false);
                  if (oldPin.length !== 4 || newPin.length !== 4) {
                    setSettingsError('Renseignez les deux codes (4 chiffres).');
                    return;
                  }
                  try {
                    const { error: fnErr } = await supabase.rpc('change_superadmin_pin', {
                      p_old_pin: oldPin,
                      p_new_pin: newPin,
                    });
                    if (fnErr) throw fnErr;
                    setOldPin('');
                    setNewPin('');
                    setPinSaved(true);
                  } catch {
                    setSettingsError('Ancien code incorrect ou opération impossible.');
                  }
                }}
                className="w-full rounded-xl bg-slate-800 text-white py-2.5 text-sm font-semibold active:scale-[0.98] transition"
              >
                Enregistrer le nouveau code
              </button>
            </div>
          </div>
        )}
      </header>

      <main className="max-w-md mx-auto px-5 pt-5">
        {error && (
          <div className="rounded-xl bg-red-950 border border-red-900 px-4 py-3 text-sm text-red-300 mb-4">{error}</div>
        )}

        <div className="flex items-center justify-between rounded-2xl bg-slate-900 border border-slate-800 px-4 py-3.5 mb-4">
          <div>
            <p className="text-sm font-semibold text-white flex items-center gap-2">
              {maintenance ? <ToggleRight size={18} className="text-orange-400" /> : <ToggleLeft size={18} className="text-slate-500" />}
              Mode Maintenance
            </p>
            <p className="text-xs text-slate-500 mt-0.5">
              {maintenance ? 'Les clients voient "Mise à jour technique…"' : 'Application accessible normalement'}
            </p>
          </div>
          <button
            onClick={async () => {
              const next = !maintenance;
              setMaintenance(next);
              try {
                await supabase.rpc('admin_set_maintenance', { p_enabled: next });
              } catch {
                setMaintenance(!next);
              }
            }}
            className={`relative w-12 h-7 rounded-full transition shrink-0 ${maintenance ? 'bg-orange-500' : 'bg-slate-700'}`}
            aria-label="Mode maintenance"
          >
            <span className={`absolute top-1 w-5 h-5 rounded-full bg-white shadow transition-all ${maintenance ? 'left-6' : 'left-1'}`} />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-3 mb-4">
          <StatCard
            count={users.filter((u) => !u.user_is_admin && u.user_status === 'trial' && daysUntil(u.user_trial_ends) > 0).length}
            label="Essais"
          />
          <StatCard count={users.filter((u) => u.user_status === 'active' && !u.user_is_admin).length} label="Actifs" />
          <StatCard
            count={users.filter((u) => u.user_status === 'suspended' || (!u.user_is_admin && u.user_status === 'trial' && daysUntil(u.user_trial_ends) <= 0)).length}
            label="Expirés"
          />
        </div>

        <div className="relative mb-4">
          <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            placeholder="Rechercher un gérant…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-xl border border-slate-800 bg-slate-900 pl-11 pr-4 py-3 text-[15px] text-white placeholder:text-slate-500 outline-none focus:border-slate-600"
          />
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-16">
            <RefreshCw size={24} className="text-slate-500 animate-spin" />
          </div>
        ) : filteredUsers(users, search).length === 0 ? (
          <EmptyState
            icon={<Users size={28} />}
            title={search ? 'Aucun résultat' : 'Aucun gérant inscrit'}
            subtitle={search ? 'Essayez un autre terme.' : 'Les nouveaux gérants apparaîtront ici.'}
          />
        ) : (
          <div className="space-y-3">
            {filteredUsers(users, search).map((u) => {
              const identifier = u.user_phone ? formatPhoneDisplay(u.user_phone) : u.user_email;
              const busy = actingId === u.user_id;
              const st = statusInfo(u);
              return (
                <div key={u.user_id} className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                  <div className="flex items-start gap-3 mb-2">
                    <div className="w-10 h-10 rounded-xl bg-slate-800 text-slate-400 flex items-center justify-center font-bold text-sm">
                      {(u.user_phone || u.user_email || '?').charAt(0).toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-white truncate">{identifier}</p>
                      <p className="text-xs text-slate-500">Inscrit le {formatDate(u.user_created.split('T')[0])}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${st.color}`}>{st.label}</span>
                      {st.days && <p className="text-[11px] text-slate-500 mt-1">{st.days}</p>}
                    </div>
                  </div>

                  {u.user_is_admin ? (
                    <div className="flex items-center gap-1.5 text-xs text-slate-400 bg-slate-800 rounded-lg px-3 py-2">
                      <Shield size={14} /> Compte technique — non visible chez les clients
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2 mt-1">
                      <button
                        onClick={async () => {
                          setActingId(u.user_id);
                          try {
                            await supabase.rpc('admin_activate_user', { p_user_id: u.user_id });
                            await loadUsers();
                          } catch {
                            setError('Activation impossible.');
                          } finally {
                            setActingId(null);
                          }
                        }}
                        disabled={busy}
                        className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 text-white py-2.5 text-sm font-semibold active:scale-[0.98] transition disabled:opacity-50"
                      >
                        <UserCheck size={16} /> Activer +30 j
                      </button>
                      <button
                        onClick={async () => {
                          setActingId(u.user_id);
                          try {
                            await supabase.rpc('admin_suspend_user', { p_user_id: u.user_id });
                            await loadUsers();
                          } catch {
                            setError('Suspension impossible.');
                          } finally {
                            setActingId(null);
                          }
                        }}
                        disabled={busy}
                        className="flex items-center justify-center gap-1.5 rounded-xl bg-red-600 text-white py-2.5 text-sm font-semibold active:scale-[0.98] transition disabled:opacity-50"
                      >
                        <UserX size={16} /> Suspendre
                      </button>
                      <button
                        onClick={() => resetPassword(u)}
                        disabled={busy}
                        className="col-span-2 flex items-center justify-center gap-1.5 rounded-xl bg-slate-800 text-slate-200 py-2.5 text-sm font-semibold active:scale-[0.98] transition disabled:opacity-50"
                      >
                        <KeyRound size={16} /> Réinitialiser le mot de passe
                      </button>
                      <button
                        onClick={() => setDeleteTarget(u)}
                        disabled={busy}
                        className="col-span-2 flex items-center justify-center gap-1.5 rounded-xl border border-red-900 bg-red-950 text-red-400 py-2.5 text-sm font-semibold active:scale-[0.98] transition disabled:opacity-50"
                      >
                        <Trash2 size={16} /> Supprimer
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* Modale suppression */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-6">
          <div className="absolute inset-0 bg-black/70" onClick={() => !deleting && setDeleteTarget(null)} />
          <div className="relative w-full max-w-xs rounded-3xl bg-slate-900 border border-slate-800 p-6 animate-scale-in">
            <div className="w-12 h-12 rounded-2xl bg-red-950 text-red-400 flex items-center justify-center mx-auto mb-3">
              <Trash2 size={22} />
            </div>
            <h3 className="text-center font-bold text-white mb-1">Supprimer ce compte ?</h3>
            <p className="text-center text-xs text-slate-400 mb-5">
              {deleteTarget.user_phone ? formatPhoneDisplay(deleteTarget.user_phone) : deleteTarget.user_email}
              {' '}— toutes ses données seront effacées définitivement.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                className="rounded-xl bg-slate-800 text-slate-200 py-3 text-sm font-semibold active:scale-[0.98] transition"
              >
                Annuler
              </button>
              <button
                onClick={async () => {
                  setDeleting(true);
                  try {
                    await supabase.rpc('admin_delete_user', { p_user_id: deleteTarget.user_id });
                    setDeleteTarget(null);
                    await loadUsers();
                  } catch {
                    setError('Suppression impossible.');
                  } finally {
                    setDeleting(false);
                  }
                }}
                disabled={deleting}
                className="rounded-xl bg-red-600 text-white py-3 text-sm font-bold active:scale-[0.98] transition"
              >
                {deleting ? 'Suppression…' : 'Supprimer'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modale mot de passe temporaire */}
      {resetResult && (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-6">
          <div className="absolute inset-0 bg-black/70" onClick={() => setResetResult(null)} />
          <div className="relative w-full max-w-xs rounded-3xl bg-slate-900 border border-slate-800 p-6 animate-scale-in">
            <h3 className="text-center font-bold text-white mb-1">Mot de passe réinitialisé</h3>
            <p className="text-center text-xs text-slate-400 mb-4">
              Communiquez ce code temporaire à {resetResult.name} :
            </p>
            <div className="rounded-xl bg-slate-950 border border-slate-800 py-3 text-center text-lg font-mono font-bold tracking-widest text-white mb-4 select-all">
              {resetResult.password}
            </div>
            <button
              onClick={() => { navigator.clipboard?.writeText(resetResult.password); setResetResult(null); }}
              className="w-full rounded-xl bg-slate-800 text-white py-3 text-sm font-bold active:scale-[0.98] transition"
            >
              Copier et fermer
            </button>
          </div>
        </div>
      )}
    </div>
  );

  function statusInfo(u: AdminUser): { label: string; color: string; days?: string } {
    if (u.user_is_admin) return { label: 'Technique', color: 'text-slate-300 bg-slate-800' };
    if (u.user_status === 'suspended') return { label: 'Suspendu', color: 'text-red-400 bg-red-950' };
    if (u.user_status === 'active') {
      const days = u.user_sub_ends ? daysUntil(u.user_sub_ends) : 0;
      return { label: 'Actif', color: 'text-emerald-400 bg-emerald-950', days: u.user_sub_ends ? `${days}j restants` : undefined };
    }
    const days = daysUntil(u.user_trial_ends);
    if (days <= 0) return { label: 'Expiré', color: 'text-red-400 bg-red-950', days: 'Essai terminé' };
    return { label: 'Essai', color: 'text-amber-400 bg-amber-950', days: `${days}j restants` };
  }

  async function resetPassword(u: AdminUser) {
    const name = u.user_phone ? formatPhoneDisplay(u.user_phone) : u.user_email;
    setActingId(u.user_id);
    setError('');
    try {
      const apiUrl = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/admin-reset-password`;
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) throw new Error('no session');
      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_user_id: u.user_id }),
      });
      if (!response.ok) throw new Error('failed');
      const body = await response.json();
      if (!body.temp_password) throw new Error('missing');
      setResetResult({ name, password: body.temp_password });
    } catch {
      setError('Réinitialisation impossible pour ce compte.');
    } finally {
      setActingId(null);
    }
  }
}

function filteredUsers(users: AdminUser[], search: string): AdminUser[] {
  if (!search.trim()) return users;
  const q = search.toLowerCase();
  return users.filter(
    (u) => u.user_email?.toLowerCase().includes(q) || u.user_phone?.toLowerCase().includes(q),
  );
}

function StatCard({ count, label }: { count: number; label: string }) {
  return (
    <div className="rounded-2xl bg-slate-900 border border-slate-800 p-3.5 text-center">
      <p className="text-xl font-bold text-white leading-none">{count}</p>
      <p className="text-[11px] text-slate-500 mt-1">{label}</p>
    </div>
  );
}
