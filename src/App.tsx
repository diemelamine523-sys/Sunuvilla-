import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { LogOut, RefreshCw, Shield } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type {
  Villa,
  Reservation,
  ElectricityReading,
  CleaningTask,
  Profile,
  Tab,
} from '@/lib/types';
import { AuthScreen } from '@/screens/AuthScreen';
import { ExpiredScreen } from '@/screens/ExpiredScreen';
import { PatronDashboard } from '@/screens/PatronDashboard';
import { BottomNav } from '@/components/BottomNav';
import { isPatronIdentifier } from '@/lib/config';
import { Dashboard } from '@/screens/Dashboard';
import { LogementsScreen } from '@/screens/LogementsScreen';
import { ReservationsScreen } from '@/screens/ReservationsScreen';
import { ActivityLog } from '@/lib/types';
import { todayStr } from '@/lib/format';
import { ServicesScreen } from '@/screens/ServicesScreen';

function computeAccessStatus(profile: Profile | null): 'active' | 'expired' | 'suspended' {
  if (!profile) return 'expired';
  if (profile.is_admin) return 'active';
  if (profile.subscription_status === 'suspended') return 'suspended';
  if (profile.subscription_status === 'active') {
    if (profile.subscription_ends_at && new Date(profile.subscription_ends_at).getTime() < Date.now()) {
      return 'expired';
    }
    return 'active';
  }
  // trial
  if (new Date(profile.trial_ends_at).getTime() < Date.now()) {
    return 'expired';
  }
  return 'active';
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>('accueil');

  const [villas, setVillas] = useState<Villa[]>([]);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [readings, setReadings] = useState<ElectricityReading[]>([]);
  const [cleaningTasks, setCleaningTasks] = useState<CleaningTask[]>([]);
  const [activityLog, setActivityLog] = useState<ActivityLog[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileError, setProfileError] = useState(false);
  const [accessStatus, setAccessStatus] = useState<'active' | 'expired' | 'suspended'>('active');
  const [demoMode, setDemoMode] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, sess) => {
      setSession(sess);
      setLoading(false);
      if (!sess) {
        setProfile(null);
        setAccessStatus('active');
      }
    });

    return () => sub.subscription.unsubscribe();
  }, []);

  const loadProfile = useCallback(async () => {
    if (!session) {
      setProfile(null);
      return;
    }
    const { data, error } = await supabase
      .from('profiles')
      .select('id, phone, subscription_status, trial_ends_at, subscription_ends_at, is_admin, passe_temps, created_at')
      .eq('id', session.user.id)
      .maybeSingle();

    if (error) {
      setProfileError(true);
      return;
    }
    let p = data as Profile | null;
    if (!p) {
      const { data: created, error: insertError } = await supabase
        .from('profiles')
        .insert({ id: session.user.id })
        .select('id, phone, subscription_status, trial_ends_at, subscription_ends_at, is_admin, passe_temps, created_at')
        .maybeSingle();
      if (insertError || !created) {
        setProfileError(true);
        return;
      }
      p = created as Profile;
    }
    setProfileError(false);
    setProfile(p);
    setAccessStatus(computeAccessStatus(p));
  }, [session]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const loadAll = useCallback(async () => {
    if (!session) return;
    setRefreshing(true);
    const [v, r, e, c, p, a] = await Promise.all([
      supabase.from('villas').select('*').order('created_at', { ascending: true }),
      supabase.from('reservations').select('*').order('created_at', { ascending: false }),
      supabase.from('electricity_readings').select('*').order('created_at', { ascending: false }),
      supabase.from('cleaning_tasks').select('*').order('created_at', { ascending: false }),
      supabase.from('profiles').select('id, phone, subscription_status, trial_ends_at, subscription_ends_at, is_admin, passe_temps, created_at').eq('id', session.user.id).maybeSingle(),
      supabase.from('activity_log').select('*').order('created_at', { ascending: false }),
    ]);
    if (v.data) setVillas(v.data as Villa[]);
    if (r.data) setReservations(r.data as Reservation[]);
    if (e.data) setReadings(e.data as ElectricityReading[]);
    if (c.data) setCleaningTasks(c.data as CleaningTask[]);
    if (a.data) setActivityLog(a.data as ActivityLog[]);
    if (p.data) {
      const pf = p.data as Profile;
      setProfile(pf);
      setAccessStatus(computeAccessStatus(pf));
    }
    setRefreshing(false);
  }, [session]);

  useEffect(() => {
    if (session && accessStatus === 'active') {
      loadAll();
    }
  }, [session, accessStatus, loadAll]);

  // Passe-temps d'aujourd'hui par logement (contrôle anti-fraude)
  const passeTempsCounts = useMemo(() => {
    const today = todayStr();
    const counts = new Map<string, number>();
    for (const r of reservations) {
      if (r.booking_type !== 'passe_temps' || r.arrival_date !== today) continue;
      counts.set(r.villa_id, (counts.get(r.villa_id) ?? 0) + 1);
    }
    return counts;
  }, [reservations]);

  async function handleSignOut() {
    await supabase.auth.signOut();
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-sand-50">
        <RefreshCw size={28} className="text-brand-600 animate-spin" />
      </div>
    );
  }

  if (!session) {
    return <AuthScreen />;
  }

  // Admin always has access; non-admins must have active subscription
  if (accessStatus !== 'active' && profile && !profile.is_admin) {
    return (
      <ExpiredScreen
        profile={profile}
        session={session}
        onReactivate={loadProfile}
      />
    );
  }

  if (profileError && !profile) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-sand-50 px-6 text-center">
        <RefreshCw size={28} className="text-brand-600" />
        <p className="text-sm text-slate-600">
          Impossible de charger votre profil. Vérifiez votre connexion puis réessayez.
        </p>
        <div className="flex items-center gap-2">
          <button
            onClick={loadProfile}
            className="rounded-xl bg-brand-700 px-4 py-2 text-sm font-bold text-white active:scale-[0.98] transition"
          >
            Réessayer
          </button>
          <button
            onClick={handleSignOut}
            className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-bold text-slate-600 active:scale-[0.98] transition"
          >
            Se déconnecter
          </button>
        </div>
      </div>
    );
  }

  // If profile hasn't loaded yet, show spinner
  if (!profile) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-sand-50">
        <RefreshCw size={28} className="text-brand-600 animate-spin" />
      </div>
    );
  }

  const isPatronAccount =
    profile.is_admin ||
    (session.user.email ? isPatronIdentifier(session.user.email) : false);

  const isAdmin = isPatronAccount;

  // ---- Écran Patron : pas de menus du bas, pas de bannière d'essai ----
  if (isAdmin && !demoMode) {
    return (
      <div className="min-h-screen bg-sand-50">
        <header className="sticky top-0 z-20 bg-sand-50/80 backdrop-blur-md border-b border-slate-100">
          <div className="max-w-md mx-auto flex items-center justify-between px-5 py-3">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-brand-700 text-white flex items-center justify-center text-sm font-bold">
                S
              </div>
              <span className="font-bold text-slate-900 tracking-tight">SunuVilla</span>
              <span className="text-[10px] font-bold text-white bg-brand-700 px-2 py-0.5 rounded-full ml-1">
                PATRON
              </span>
            </div>
            <button
              onClick={handleSignOut}
              className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:bg-red-50 hover:text-red-500 active:scale-90 transition"
              aria-label="Se déconnecter"
            >
              <LogOut size={18} />
            </button>
          </div>
        </header>
        <main className="max-w-md mx-auto pb-8">
          <PatronDashboard demoMode={demoMode} onDemoMode={() => setDemoMode(true)} />
        </main>
      </div>
    );
  }

  // ---- Mode Démo (patron explorant l'app comme un gérant) ----
  if (isAdmin && demoMode) {
    const effectiveTab: Tab = tab === 'admin' ? 'accueil' : tab;
    return (
      <div className="min-h-screen bg-sand-50">
        <header className="sticky top-0 z-20 bg-amber-50/90 backdrop-blur-md border-b border-amber-200">
          <div className="max-w-md mx-auto flex items-center justify-between px-5 py-3">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-amber-500 text-white flex items-center justify-center text-sm font-bold">
                D
              </div>
              <span className="font-bold text-slate-900 tracking-tight">Mode Démo</span>
            </div>
            <button
              onClick={() => { setDemoMode(false); setTab('accueil'); }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-700 text-white px-4 py-2 text-sm font-bold active:scale-[0.98] transition"
            >
              <Shield size={16} /> Retour Patron
            </button>
          </div>
        </header>
        <main className="max-w-md mx-auto pb-24">
          {effectiveTab === 'accueil' && (
            <Dashboard
              villas={villas}
              reservations={reservations}
              cleaningTasks={cleaningTasks}
            />
          )}
          {effectiveTab === 'villas' && (
            <LogementsScreen
              villas={villas}
              passeTempsCounts={passeTempsCounts}
              onChange={loadAll}
            />
          )}
          {effectiveTab === 'reservations' && (
            <ReservationsScreen
              villas={villas}
              reservations={reservations}
              profile={profile}
              activityLog={activityLog}
              onChange={loadAll}
            />
          )}
          {effectiveTab === 'services' && (
            <ServicesScreen
              villas={villas}
              readings={readings}
              cleaningTasks={cleaningTasks}
              onChange={loadAll}
            />
          )}
        </main>
        <BottomNav active={effectiveTab} onChange={setTab} isAdmin={false} />
      </div>
    );
  }

  // ---- Gérant classique ----
  const effectiveTab: Tab = tab === 'admin' ? 'accueil' : tab;

  return (
    <div className="min-h-screen bg-sand-50">
      <header className="sticky top-0 z-20 bg-sand-50/80 backdrop-blur-md border-b border-slate-100">
        <div className="max-w-md mx-auto flex items-center justify-between px-5 py-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-brand-700 text-white flex items-center justify-center text-sm font-bold">
              S
            </div>
            <span className="font-bold text-slate-900 tracking-tight">SunuVilla</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={loadAll}
              className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:bg-slate-100 active:scale-90 transition"
              aria-label="Rafraîchir"
            >
              <RefreshCw size={18} className={refreshing ? 'animate-spin' : ''} />
            </button>
            <button
              onClick={handleSignOut}
              className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:bg-red-50 hover:text-red-500 active:scale-90 transition"
              aria-label="Se déconnecter"
            >
              <LogOut size={18} />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-md mx-auto pb-24">
        <TrialBanner profile={profile} />
        {effectiveTab === 'accueil' && (
          <Dashboard
            villas={villas}
            reservations={reservations}
            cleaningTasks={cleaningTasks}
          />
        )}
        {effectiveTab === 'villas' && (
          <LogementsScreen villas={villas} passeTempsCounts={passeTempsCounts} onChange={loadAll} />
        )}
        {effectiveTab === 'reservations' && (
          <ReservationsScreen
            villas={villas}
            reservations={reservations}
            profile={profile}
            activityLog={activityLog}
            onChange={loadAll}
          />
        )}
        {effectiveTab === 'services' && (
          <ServicesScreen
            villas={villas}
            readings={readings}
            cleaningTasks={cleaningTasks}
            onChange={loadAll}
          />
        )}
      </main>

      <BottomNav active={effectiveTab} onChange={setTab} isAdmin={false} />
    </div>
  );
}

function TrialBanner({ profile }: { profile: Profile }) {
  if (profile.is_admin) return null;
  if (profile.subscription_status === 'active') return null;
  if (profile.subscription_status === 'suspended') return null;

  const daysLeft = Math.ceil(
    (new Date(profile.trial_ends_at).getTime() - Date.now()) / (1000 * 60 * 60 * 24),
  );
  if (daysLeft <= 0) return null;

  return (
    <div className="mx-5 mt-4 rounded-xl bg-amber-50 border border-amber-100 px-4 py-2.5 flex items-center gap-2 text-xs">
      <span className="text-amber-600 font-semibold">
        Essai gratuit — {daysLeft} jour{daysLeft > 1 ? 's' : ''} restant{daysLeft > 1 ? 's' : ''}
      </span>
    </div>
  );
}
