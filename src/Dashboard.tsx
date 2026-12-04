import { useMemo } from 'react';
import {
  LogIn,
  LogOut,
  Sparkles,
  Wallet,
  TrendingUp,
  Clock,
  CheckCircle2,
  MessageCircle,
} from 'lucide-react';
import { ScreenHeader } from '@/components/ScreenHeader';
import { EmptyState } from '@/components/EmptyState';
import { formatFCFA, formatDate, todayStr, monthStartStr, dateInRange } from '@/lib/format';
import { SUPPORT_WHATSAPP } from '@/lib/config';
import type { Villa, Reservation, CleaningTask } from '@/lib/types';
import { Home, Hourglass } from 'lucide-react';

interface DashboardProps {
  villas: Villa[];
  reservations: Reservation[];
  cleaningTasks: CleaningTask[];
}

export function Dashboard({ villas, reservations, cleaningTasks }: DashboardProps) {
  const today = todayStr();
  const mStart = monthStartStr();

  const arrivals = useMemo(
    () => reservations.filter((r) => r.arrival_date === today),
    [reservations, today],
  );
  const departures = useMemo(
    () => reservations.filter((r) => r.departure_date === today),
    [reservations, today],
  );
  const todaysCleaning = useMemo(
    () => cleaningTasks.filter((t) => t.status === 'todo'),
    [cleaningTasks],
  );

  // Passe-temps du jour par logement (contrôle anti-fraude)
  const passeTempsToday = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of reservations) {
      if (r.booking_type !== 'passe_temps') continue;
      if (r.arrival_date !== today) continue;
      counts.set(r.villa_id, (counts.get(r.villa_id) ?? 0) + 1);
    }
    return counts;
  }, [reservations, today]);

  // Bilan du jour (WhatsApp au Patron)
  const dailyStats = useMemo(() => {
    let nuit = 0;
    let passe = 0;
    let encaisse = 0;
    for (const r of reservations) {
      if (r.arrival_date !== today) continue;
      if (r.booking_type === 'passe_temps') passe += 1;
      else nuit += 1;
      encaisse += r.advance_paid;
    }
    return { nuit, passe, encaisse };
  }, [reservations, today]);

  function sendDailyReport() {
    const message =
      `📊 Bilan du jour — ${formatDate(today)}\n\n` +
      `🛏️ Nuitées : ${dailyStats.nuit}\n` +
      `⏱️ Passe-temps : ${dailyStats.passe}\n` +
      `💰 Total encaissé : ${formatFCFA(dailyStats.encaisse)}`;
    window.open(`https://wa.me/${SUPPORT_WHATSAPP}?text=${encodeURIComponent(message)}`, '_blank');
  }

  const { encaisseMois, resteMois } = useMemo(() => {
    let encaisse = 0;
    let reste = 0;
    const now = new Date();
    for (const r of reservations) {
      const arr = new Date(r.arrival_date + 'T00:00:00');
      if (arr.getFullYear() === now.getFullYear() && arr.getMonth() === now.getMonth()) {
        encaisse += r.advance_paid;
        reste += r.total_price - r.advance_paid;
      }
    }
    return { encaisseMois: encaisse, resteMois: reste };
  }, [reservations]);

  const villaName = (id: string) => villas.find((v) => v.id === id)?.name ?? 'Logement';

  return (
    <div className="animate-fade-in pb-4">
      <ScreenHeader
        title="Accueil"
        subtitle={formatDate(today)}
      />

      {/* No villas onboarding */}
      {villas.length === 0 ? (
        <EmptyState
          icon={<Home size={28} />}
          title="Bienvenue sur SunuVilla"
          subtitle="Ajoutez votre première villa ou studio pour commencer à gérer vos réservations."
        />
      ) : (
        <div className="px-5 space-y-5">
          {/* Finance summary card */}
          <div className="rounded-3xl bg-gradient-to-br from-brand-700 to-brand-800 p-5 text-white shadow-lg shadow-brand-700/20 animate-scale-in">
            <div className="flex items-center gap-2 text-brand-100 text-xs font-semibold uppercase tracking-wider mb-3">
              <Wallet size={14} /> Ce mois-ci
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <div className="flex items-center gap-1.5 text-brand-100 text-xs mb-1">
                  <TrendingUp size={13} /> Encaissé
                </div>
                <p className="text-xl font-bold leading-tight">{formatFCFA(encaisseMois)}</p>
              </div>
              <div>
                <div className="flex items-center gap-1.5 text-brand-100 text-xs mb-1">
                  <Clock size={13} /> Reste à encaisser
                </div>
                <p className="text-xl font-bold leading-tight text-brand-100">
                  {formatFCFA(resteMois)}
                </p>
              </div>
            </div>
          </div>

          {/* Bilan du jour */}
          <button
            onClick={sendDailyReport}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#25D366] text-white py-3 text-sm font-bold shadow-sm active:scale-[0.98] transition"
          >
            <MessageCircle size={18} /> Envoyer bilan du jour au Patron
          </button>

          {/* Today summary */}
          <div>
            <h2 className="text-sm font-bold text-slate-800 mb-3 px-1">Résumé du jour</h2>
            <div className="grid grid-cols-3 gap-3">
              <SummaryCard
                icon={<LogIn size={18} />}
                label="Arrivées"
                count={arrivals.length}
                color="emerald"
              />
              <SummaryCard
                icon={<LogOut size={18} />}
                label="Départs"
                count={departures.length}
                color="amber"
              />
              <SummaryCard
                icon={<Sparkles size={18} />}
                label="Ménages"
                count={todaysCleaning.length}
                color="sky"
              />
            </div>
          </div>

          {/* Passe-temps du jour */}
          {passeTempsToday.size > 0 && (
            <div>
              <h2 className="flex items-center gap-1.5 text-sm font-bold text-slate-800 mb-3 px-1">
                <Hourglass size={15} className="text-amber-600" /> Passe-temps d'aujourd'hui
              </h2>
              <div className="space-y-2">
                {[...passeTempsToday.entries()].map(([villaId, count]) => (
                  <div
                    key={villaId}
                    className="flex items-center justify-between rounded-2xl bg-white border border-slate-100 px-4 py-3.5 animate-fade-in"
                  >
                    <p className="text-sm font-semibold text-slate-900 truncate">{villaName(villaId)}</p>
                    <span className="text-xs font-bold text-amber-700 bg-amber-50 px-2.5 py-1 rounded-full shrink-0">
                      {count} passe-temps aujourd'hui
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Arrivals list */}
          <SectionList
            title="Arrivées du jour"
            icon={<LogIn size={16} className="text-emerald-600" />}
            emptyText="Aucune arrivée aujourd'hui."
            items={arrivals.map((r) => ({
              id: r.id,
              primary: r.client_name,
              secondary: villaName(r.villa_id),
              right: formatDate(r.arrival_date),
            }))}
          />

          {/* Departures list */}
          <SectionList
            title="Départs du jour"
            icon={<LogOut size={16} className="text-amber-600" />}
            emptyText="Aucun départ aujourd'hui."
            items={departures.map((r) => ({
              id: r.id,
              primary: r.client_name,
              secondary: villaName(r.villa_id),
              right: formatDate(r.departure_date),
            }))}
          />

          {/* Cleaning list */}
          <SectionList
            title="Ménages à faire"
            icon={<Sparkles size={16} className="text-sky-600" />}
            emptyText="Tous les ménages sont faits."
            items={todaysCleaning.map((t) => ({
              id: t.id,
              primary: t.title,
              secondary: t.villa_id ? villaName(t.villa_id) : undefined,
              right: undefined,
            }))}
          />
        </div>
      )}
    </div>
  );
}

function SummaryCard({
  icon,
  label,
  count,
  color,
}: {
  icon: React.ReactNode;
  label: string;
  count: number;
  color: 'emerald' | 'amber' | 'sky';
}) {
  const colors = {
    emerald: 'bg-emerald-50 text-emerald-600',
    amber: 'bg-amber-50 text-amber-600',
    sky: 'bg-sky-50 text-sky-600',
  };
  return (
    <div className="rounded-2xl bg-white p-3.5 border border-slate-100 shadow-sm">
      <div className={`w-9 h-9 rounded-xl flex items-center justify-center mb-2 ${colors[color]}`}>
        {icon}
      </div>
      <p className="text-2xl font-bold text-slate-900 leading-none">{count}</p>
      <p className="text-xs text-slate-500 mt-1">{label}</p>
    </div>
  );
}

function SectionList({
  title,
  icon,
  items,
  emptyText,
}: {
  title: string;
  icon: React.ReactNode;
  items: { id: string; primary: string; secondary?: string; right?: string }[];
  emptyText: string;
}) {
  return (
    <div>
      <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-800 mb-2 px-1">
        {icon} {title}
      </h3>
      {items.length === 0 ? (
        <div className="flex items-center gap-2 rounded-2xl bg-white border border-slate-100 px-4 py-3.5 text-sm text-slate-400">
          <CheckCircle2 size={16} className="text-slate-300" />
          {emptyText}
        </div>
      ) : (
        <div className="space-y-2">
          {items.map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between rounded-2xl bg-white border border-slate-100 px-4 py-3.5 animate-fade-in"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 truncate">{item.primary}</p>
                {item.secondary && (
                  <p className="text-xs text-slate-500 truncate">{item.secondary}</p>
                )}
              </div>
              {item.right && <span className="text-xs text-slate-400 ml-3 shrink-0">{item.right}</span>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
