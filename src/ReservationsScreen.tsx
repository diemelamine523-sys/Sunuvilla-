import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Plus,
  MessageCircle,
  Pencil,
  Trash2,
  BedDouble,
  Clock,
  AlertTriangle,
  Camera,
  CreditCard,
  X,
  Lock,
  History,
  Sparkles,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { ScreenHeader } from '@/components/ScreenHeader';
import { EmptyState } from '@/components/EmptyState';
import { BottomSheet } from '@/components/BottomSheet';
import { Button, Field, TextInput, Select } from '@/components/ui';
import { ActivityLog } from '@/lib/types';
import {
  formatFCFA,
  formatDate,
  nightsBetween,
  formatPhoneForWhatsApp,
  bookingStatus,
  slotsOverlap,
  todayStr,
} from '@/lib/format';
import type { Villa, Reservation, Profile } from '@/lib/types';

interface ReservationsScreenProps {
  villas: Villa[];
  reservations: Reservation[];
  profile: Profile | null;
  activityLog: ActivityLog[];
  onChange: () => void;
}

const WEEKDAYS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
const MONTHS = [
  'Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin',
  'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre',
];

const statusStyles: Record<string, string> = {
  a_venir: 'text-sky-700 bg-sky-50',
  en_cours: 'text-emerald-700 bg-emerald-50',
  fini: 'text-slate-500 bg-slate-100',
};
const statusLabels: Record<string, string> = {
  a_venir: 'À venir',
  en_cours: 'En cours',
  fini: 'FINI',
};

export function ReservationsScreen({ villas, reservations, profile, activityLog, onChange }: ReservationsScreenProps) {
  const [view, setView] = useState<'calendar' | 'list'>('calendar');
  const [calMonth, setCalMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [selectedVillaId, setSelectedVillaId] = useState<string>('all');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<Reservation | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [idFront, setIdFront] = useState<File | null>(null);
  const [idBack, setIdBack] = useState<File | null>(null);
  const [frontPreview, setFrontPreview] = useState<string | null>(null);
  const [backPreview, setBackPreview] = useState<string | null>(null);
  const [frontRemoved, setFrontRemoved] = useState(false);
  const [backRemoved, setBackRemoved] = useState(false);
  const [detailsOpenId, setDetailsOpenId] = useState<string | null>(null);
  const frontInputRef = useRef<HTMLInputElement>(null);
  const backInputRef = useRef<HTMLInputElement>(null);
  // Annulation protégée : tout删suppression de réservation exige le code PIN Patron,
  // vérifié côté serveur (jamais dans le navigateur)
  const [pinTarget, setPinTarget] = useState<Reservation | null>(null);
  const [pinCode, setPinCode] = useState('');
  const [pinError, setPinError] = useState(false);
  const [pinNeedsSetup, setPinNeedsSetup] = useState(false);
  const [pinBusy, setPinBusy] = useState(false);

  const [form, setForm] = useState({
    booking_type: 'nuit' as 'nuit' | 'passe_temps',
    villa_id: '',
    client_name: '',
    client_phone: '',
    arrival_date: todayStr(),
    departure_date: '',
    entry_time: '',
    exit_time: '',
    total_price: '',
    advance_paid: '',
    payment_method: 'Wave',
  });

  const passeTempsActif = profile?.passe_temps === true;
  const villaName = (id: string) => villas.find((v) => v.id === id)?.name ?? 'Logement';
  const villaPrice = (id: string) => villas.find((v) => v.id === id)?.price_per_night ?? 0;
  const villaPasseTempsPrice = (id: string) =>
    villas.find((v) => v.id === id)?.passe_temps_price ?? 0;
  const selectedVilla = villas.find((v) => v.id === form.villa_id) ?? null;
  const villaMode: Villa['booking_mode'] =
    selectedVilla?.booking_mode ?? (selectedVilla?.passe_temps_enabled ? 'both' : 'nuit');
  // Le sélecteur Nuitée / Passe-temps n'apparaît que pour un logement "Les deux"
  const canChooseType = villaMode === 'both' && passeTempsActif;
  const effectiveType: 'nuit' | 'passe_temps' =
    villaMode === 'passe_temps' ? 'passe_temps' : villaMode === 'nuit' ? 'nuit' : form.booking_type;

  const filteredReservations = useMemo(
    () =>
      selectedVillaId === 'all'
        ? reservations
        : reservations.filter((r) => r.villa_id === selectedVillaId),
    [reservations, selectedVillaId],
  );

  const occupiedDates = useMemo(() => {
    const map = new Set<string>();
    for (const r of filteredReservations) {
      if (r.booking_type === 'passe_temps') continue;
      const start = new Date(r.arrival_date + 'T00:00:00');
      const end = new Date(r.departure_date + 'T00:00:00');
      const cursor = new Date(start);
      while (cursor <= end) {
        map.add(cursor.toISOString().split('T')[0]);
        cursor.setDate(cursor.getDate() + 1);
      }
    }
    return map;
  }, [filteredReservations]);

  const calendarDays = useMemo(() => {
    const year = calMonth.getFullYear();
    const month = calMonth.getMonth();
    const first = new Date(year, month, 1);
    const last = new Date(year, month + 1, 0);
    const startOffset = (first.getDay() + 6) % 7;
    const days: (Date | null)[] = [];
    for (let i = 0; i < startOffset; i++) days.push(null);
    for (let d = 1; d <= last.getDate(); d++) days.push(new Date(year, month, d));
    return days;
  }, [calMonth]);

  function resetForm(): typeof form {
    return {
      booking_type: 'nuit',
      villa_id: villas[0]?.id ?? '',
      client_name: '',
      client_phone: '',
      arrival_date: todayStr(),
      departure_date: '',
      entry_time: '',
      exit_time: '',
      total_price: '',
      advance_paid: '',
      payment_method: 'Wave',
    };
  }

  function openAdd() {
    setEditing(null);
    setForm(resetForm());
    resetIdPhotos();
    setError('');
    setSheetOpen(true);
  }

  function openEdit(r: Reservation) {
    setEditing(r);
    setForm({
      booking_type: r.booking_type ?? 'nuit',
      villa_id: r.villa_id,
      client_name: r.client_name,
      client_phone: r.client_phone,
      arrival_date: r.arrival_date,
      departure_date: r.departure_date,
      entry_time: r.entry_time ?? '',
      exit_time: r.exit_time ?? '',
      total_price: String(r.total_price),
      advance_paid: String(r.advance_paid),
      payment_method: r.payment_method || 'Wave',
    });
    resetIdPhotos();
    setError('');
    setSheetOpen(true);
  }

  function resetIdPhotos() {
    if (frontPreview) URL.revokeObjectURL(frontPreview);
    if (backPreview) URL.revokeObjectURL(backPreview);
    setIdFront(null);
    setIdBack(null);
    setFrontPreview(null);
    setBackPreview(null);
    setFrontRemoved(false);
    setBackRemoved(false);
  }

  function pickFront(file: File | null) {
    if (frontPreview) URL.revokeObjectURL(frontPreview);
    setIdFront(file);
    setFrontPreview(file ? URL.createObjectURL(file) : null);
    setFrontRemoved(false);
  }

  function pickBack(file: File | null) {
    if (backPreview) URL.revokeObjectURL(backPreview);
    setIdBack(file);
    setBackPreview(file ? URL.createObjectURL(file) : null);
    setBackRemoved(false);
  }

  async function uploadIdPhoto(userId: string, resId: string, side: 'recto' | 'verso', file: File) {
    const blob = await compressImage(file);
    const path = `${userId}/${resId}/${side}.jpg`;
    const { error: upErr } = await supabase.storage
      .from('identity-docs')
      .upload(path, blob, { contentType: 'image/jpeg', upsert: true });
    if (upErr) throw upErr;
    return path;
  }

  const computedNights = nightsBetween(form.arrival_date, form.departure_date);
  const computedTotal =
    effectiveType === 'passe_temps'
      ? villaPasseTempsPrice(form.villa_id)
      : computedNights * villaPrice(form.villa_id);
  const resteAPayer =
    (form.total_price ? parseInt(form.total_price.replace(/\D/g, '') || '0', 10) : computedTotal) -
    (form.advance_paid ? parseInt(form.advance_paid.replace(/\D/g, '') || '0', 10) : 0);

  // Détection en direct d'un doublon sur le même logement / créneau
  const conflict = useMemo(() => {
    if (!form.villa_id) return false;
    return reservations.some((r) => {
      if (r.id === editing?.id) return false;
      if (r.villa_id !== form.villa_id) return false;
      if (effectiveType === 'passe_temps' && r.booking_type === 'passe_temps') {
        return slotsOverlap(
          form.arrival_date, form.arrival_date, form.entry_time, form.exit_time,
          r.arrival_date, r.arrival_date, r.entry_time, r.exit_time,
        );
      }
      if (effectiveType === 'passe_temps' && r.booking_type !== 'passe_temps') {
        return slotsOverlap(
          form.arrival_date, form.arrival_date, form.entry_time, form.exit_time,
          r.arrival_date, r.departure_date,
        );
      }
      if (effectiveType !== 'passe_temps' && r.booking_type === 'passe_temps') {
        return slotsOverlap(
          form.arrival_date, form.departure_date,
          undefined, undefined,
          r.arrival_date, r.arrival_date, r.entry_time, r.exit_time,
        );
      }
      return slotsOverlap(
        form.arrival_date, form.departure_date,
        undefined, undefined,
        r.arrival_date, r.departure_date,
      );
    });
  }, [form, reservations, editing, effectiveType]);

  async function handleSave() {
    if (!form.villa_id) { setError('Veuillez choisir un logement.'); return; }
    if (!form.client_name.trim()) { setError('Veuillez entrer le nom du client.'); return; }

    if (effectiveType === 'passe_temps') {
      if (!form.entry_time || !form.exit_time) {
        setError('Veuillez indiquer l\u2019heure d\u2019entrée et l\u2019heure de sortie.');
        return;
      }
      if (form.exit_time <= form.entry_time) {
        setError('L\u2019heure de sortie doit être après l\u2019heure d\u2019entrée.');
        return;
      }
    } else {
      if (!form.arrival_date || !form.departure_date) {
        setError('Veuillez choisir les dates.');
        return;
      }
      if (form.departure_date <= form.arrival_date) {
        setError('La date de départ doit être après l\u2019arrivée.');
        return;
      }
    }

    const total = form.total_price
      ? parseInt(form.total_price.replace(/\D/g, '') || '0', 10)
      : computedTotal;
    const advance = form.advance_paid
      ? parseInt(form.advance_paid.replace(/\D/g, '') || '0', 10)
      : 0;
    if (total <= 0) { setError('Le montant doit être supérieur à 0.'); return; }

    if (conflict) {
      setError('Attention : ce logement est déjà occupé sur ce créneau !');
      return;
    }

    setSaving(true);
    setError('');
    try {
      const { data: sess } = await supabase.auth.getSession();
      const userId = sess.session?.user.id;
      if (!userId) throw new Error('no session');

      const payload = {
        villa_id: form.villa_id,
        client_name: form.client_name.trim(),
        client_phone: form.client_phone.trim(),
        arrival_date: form.arrival_date,
        departure_date: effectiveType === 'passe_temps' ? form.arrival_date : form.departure_date,
        total_price: total,
        advance_paid: advance,
        payment_method: form.payment_method,
        booking_type: effectiveType,
        entry_time: effectiveType === 'passe_temps' ? form.entry_time : null,
        exit_time: effectiveType === 'passe_temps' ? form.exit_time : null,
      };
      let resId = editing?.id ?? null;
      if (editing) {
        const { error: upErr } = await supabase.from('reservations').update(payload).eq('id', editing.id);
        if (upErr) throw upErr;
      } else {
        const { data: inserted, error: insErr } = await supabase
          .from('reservations')
          .insert(payload)
          .select('id')
          .single();
        if (insErr) throw insErr;
        resId = inserted.id;
      }

      // Photos d'identité : facultatives — on ne touche à rien si aucune action
      const photoUpdates: { id_card_front?: string | null; id_card_back?: string | null } = {};
      if (resId && idFront) {
        photoUpdates.id_card_front = await uploadIdPhoto(userId, resId, 'recto', idFront);
      } else if (resId && frontRemoved) {
        photoUpdates.id_card_front = null;
      }
      if (resId && idBack) {
        photoUpdates.id_card_back = await uploadIdPhoto(userId, resId, 'verso', idBack);
      } else if (resId && backRemoved) {
        photoUpdates.id_card_back = null;
      }
      if (resId && Object.keys(photoUpdates).length > 0) {
        const { error: phErr } = await supabase.from('reservations').update(photoUpdates).eq('id', resId);
        if (phErr) throw phErr;
      }
      // Journal anti-fraude : trace toute modification de prix
      if (editing && total !== editing.total_price) {
        await logActivity(
          'modification_prix',
          `Prix modifié — ${form.client_name.trim()} · ${villaName(form.villa_id)}` +
            ` : ${formatFCFA(editing.total_price)} → ${formatFCFA(total)}`,
          editing.id,
        );
      } else if (!editing) {
        await logActivity(
          'creation',
          `Nouvelle réservation ${effectiveType === 'passe_temps' ? 'passe-temps' : 'nuitée'}` +
            ` — ${form.client_name.trim()} · ${villaName(form.villa_id)} · ${formatFCFA(total)}`,
          resId,
        );
      }
      setSheetOpen(false);
      onChange();
    } catch {
      setError('Enregistrement impossible. Veuillez réessayer.');
    } finally {
      setSaving(false);
    }
  }

  async function logActivity(action: string, details: string, reservationId: string | null) {
    await supabase.from('activity_log').insert({ action, details, reservation_id: reservationId });
  }

  function requestDelete(r: Reservation) {
    setPinTarget(r);
    setPinCode('');
    setPinError(false);
    setPinNeedsSetup(false);
  }

  async function confirmPinDelete() {
    if (!pinTarget) return;
    if (pinCode.length !== 4) {
      setPinError(true);
      setTimeout(() => { setPinCode(''); setPinError(false); }, 600);
      return;
    }
    setPinBusy(true);
    if (pinNeedsSetup) {
      const { error: setErr } = await supabase.rpc('set_owner_pin', { p_pin: pinCode });
      if (setErr) {
        setPinBusy(false);
        setPinError(true);
        setTimeout(() => { setPinCode(''); setPinError(false); }, 600);
        return;
      }
      setPinNeedsSetup(false);
    }
    const { error } = await supabase.rpc('delete_reservation_protected', {
      p_reservation_id: pinTarget.id,
      p_pin: pinCode,
    });
    setPinBusy(false);
    if (error) {
      if (error.message?.includes('PIN_NOT_CONFIGURED')) {
        setPinNeedsSetup(true);
        setPinCode('');
        setPinError(false);
        return;
      }
      setPinError(true);
      setTimeout(() => { setPinCode(''); setPinError(false); }, 600);
      return;
    }
    const target = pinTarget;
    setPinTarget(null);
    setPinCode('');
    await finalizeDelete(target);
  }

  async function finalizeDelete(r: Reservation) {
    try {
      const paths = [r.id_card_front, r.id_card_back].filter((p): p is string => !!p);
      if (paths.length > 0) {
        await supabase.storage.from('identity-docs').remove(paths);
      }
    } catch {
      // les photos sont facultatives ; on continue si leur nettoyage échoue
    }
    await logActivity(
      'annulation',
      `Annulation réservation ${r.booking_type === 'passe_temps' ? 'passe-temps' : 'nuitée'} — ${r.client_name}` +
        ` · ${villaName(r.villa_id)} · ${formatFCFA(r.total_price)}` +
        ' (autorisée avec code PIN Patron)',
      r.id,
    );
    onChange();
  }

  function sendWhatsApp(r: Reservation) {
    const phone = formatPhoneForWhatsApp(r.client_phone);
    const reste = r.total_price - r.advance_paid;
    const isPT = r.booking_type === 'passe_temps';
    const message =
      `Bonjour ${r.client_name},\n\n` +
      `Voici le récapitulatif de votre réservation :\n\n` +
      `🏠 Logement : ${villaName(r.villa_id)}\n` +
      (isPT
        ? `📅 Date : ${formatDate(r.arrival_date)}\n` +
          `🕐 Entrée : ${r.entry_time ?? '-'} · Sortie : ${r.exit_time ?? '-'}\n`
        : `📅 Arrivée : ${formatDate(r.arrival_date)}\n` +
          `📅 Départ : ${formatDate(r.departure_date)}\n`) +
      `💰 Montant : ${formatFCFA(r.total_price)}\n` +
      `✅ Payé : ${formatFCFA(r.advance_paid)} (${r.payment_method || 'Wave'})\n` +
      `⏳ Reste à payer : ${formatFCFA(reste)}\n\n` +
      `Merci pour votre confiance — SunuVilla`;
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(message)}`, '_blank');
  }

  // Départ client ou fin de passe-temps déjà passé → logement libéré
  function isReleased(r: Reservation): boolean {
    const st = bookingStatus(r);
    if (st !== 'fini') return false;
    return r.departure_date === todayStr() || r.arrival_date === todayStr();
  }

  function alertMenage(r: Reservation) {
    const message =
      `🧹 ${villaName(r.villa_id)} libérée, à nettoyer en priorité.` +
      (r.client_name ? ` (client : ${r.client_name})` : '');
    window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, '_blank');
  }

  function isOccupied(dateStr: string) {
    return occupiedDates.has(dateStr);
  }

  function prevMonth() {
    setCalMonth(new Date(calMonth.getFullYear(), calMonth.getMonth() - 1, 1));
  }
  function nextMonth() {
    setCalMonth(new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 1));
  }

  const hasVillas = villas.length > 0;

  return (
    <div className="animate-fade-in pb-4">
      <ScreenHeader
        title="Réservations"
        subtitle="Calendrier & réservations"
        action={
          hasVillas ? (
            <button
              onClick={openAdd}
              className="w-10 h-10 rounded-full bg-brand-700 text-white flex items-center justify-center shadow-sm shadow-brand-700/30 active:scale-90 transition"
            >
              <Plus size={22} />
            </button>
          ) : undefined
        }
      />

      {!hasVillas ? (
        <EmptyState
          icon={<CalendarPlus size={28} />}
          title="Aucun logement"
          subtitle="Ajoutez d'abord un logement dans l'onglet « Mes Logements » pour créer des réservations."
        />
      ) : (
        <div className="px-5">
          <Select
            value={selectedVillaId}
            onChange={(e) => setSelectedVillaId(e.target.value)}
            className="mb-4"
          >
            <option value="all">Tous les logements</option>
            {villas.map((v) => (
              <option key={v.id} value={v.id}>{v.name}</option>
            ))}
          </Select>

          <div className="flex bg-slate-100 rounded-xl p-1 mb-4">
            <button
              onClick={() => setView('calendar')}
              className={`flex-1 py-2 rounded-lg text-sm font-semibold transition ${
                view === 'calendar' ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-500'
              }`}
            >
              Calendrier
            </button>
            <button
              onClick={() => setView('list')}
              className={`flex-1 py-2 rounded-lg text-sm font-semibold transition ${
                view === 'list' ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-500'
              }`}
            >
              Liste ({filteredReservations.length})
            </button>
          </div>

          {view === 'calendar' ? (
            <div className="rounded-2xl bg-white border border-slate-100 p-4 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <button
                  onClick={prevMonth}
                  className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 active:scale-90 transition"
                >
                  <ChevronLeft size={20} />
                </button>
                <h3 className="text-sm font-bold text-slate-900 capitalize">
                  {MONTHS[calMonth.getMonth()]} {calMonth.getFullYear()}
                </h3>
                <button
                  onClick={nextMonth}
                  className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 active:scale-90 transition"
                >
                  <ChevronRight size={20} />
                </button>
              </div>

              <div className="grid grid-cols-7 gap-1 mb-1.5">
                {WEEKDAYS.map((d) => (
                  <div key={d} className="text-center text-[10px] font-semibold text-slate-400 py-1">
                    {d}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1">
                {calendarDays.map((date, i) => {
                  if (!date) return <div key={i} />;
                  const dateStr = date.toISOString().split('T')[0];
                  const occupied = isOccupied(dateStr);
                  const isToday = dateStr === todayStr();
                  return (
                    <div
                      key={i}
                      className={`aspect-square rounded-lg flex flex-col items-center justify-center text-xs font-medium transition relative ${
                        occupied ? 'bg-red-100 text-red-700' : 'bg-emerald-50 text-emerald-700'
                      } ${isToday ? 'ring-2 ring-brand-500 ring-offset-1' : ''}`}
                      title={occupied ? 'Occupé' : 'Libre'}
                    >
                      <span>{date.getDate()}</span>
                      {occupied && <span className="w-1 h-1 rounded-full bg-red-400 mt-0.5" />}
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center justify-center gap-5 mt-4 pt-3 border-t border-slate-100">
                <div className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded bg-emerald-50 border border-emerald-200" />
                  <span className="text-xs text-slate-500">Libre</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded bg-red-100 border border-red-200" />
                  <span className="text-xs text-slate-500">Occupé</span>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredReservations.length === 0 ? (
                <div className="rounded-2xl bg-white border border-slate-100 p-8 text-center">
                  <p className="text-sm text-slate-400">Aucune réservation pour le moment.</p>
                  <Button onClick={openAdd} variant="secondary" className="max-w-[220px] mt-4 mx-auto">
                    <span className="inline-flex items-center gap-2">
                      <Plus size={18} /> Nouvelle réservation
                    </span>
                  </Button>
                </div>
              ) : (
                [...filteredReservations]
                  .sort((a, b) => a.arrival_date.localeCompare(b.arrival_date))
                  .map((r) => {
                    const reste = r.total_price - r.advance_paid;
                    const st = bookingStatus(r);
                    const isPT = r.booking_type === 'passe_temps';
                    return (
                      <div key={r.id} className="rounded-2xl bg-white border border-slate-100 p-4 shadow-sm animate-fade-in">
                        <div className="flex items-start gap-3 mb-3">
                          <div className="w-11 h-11 rounded-xl bg-brand-50 text-brand-700 flex items-center justify-center shrink-0">
                            <BedDouble size={22} />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h3 className="font-bold text-slate-900 truncate">{r.client_name}</h3>
                              <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${statusStyles[st]}`}>
                                {statusLabels[st]}
                              </span>
                              {isPT && (
                                <span className="text-[10px] font-bold uppercase text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full">
                                  Passe-temps
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-500 truncate">{villaName(r.villa_id)}</p>
                            <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1">
                              {isPT ? (
                                <><Clock size={11} /> {formatDate(r.arrival_date)} · {r.entry_time} → {r.exit_time}</>
                              ) : (
                                <>{formatDate(r.arrival_date)} → {formatDate(r.departure_date)}</>
                              )}
                            </p>
                          </div>
                          <div className="flex gap-1">
                            <button
                              onClick={() => openEdit(r)}
                              className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:bg-slate-100 hover:text-brand-700 active:scale-90 transition"
                            >
                              <Pencil size={14} />
                            </button>
                            <button
                              onClick={() => requestDelete(r)}
                              className="w-8 h-8 rounded-lg flex items-center justify-center text-red-400 bg-red-50 active:scale-90 transition"
                              title="Annuler la réservation — code PIN Patron requis"
                            >
                              <Lock size={14} />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-2 text-center mb-3">
                          <div className="rounded-lg bg-slate-50 py-2">
                            <p className="text-[10px] text-slate-400 uppercase tracking-wide">Total</p>
                            <p className="text-xs font-bold text-slate-700">{formatFCFA(r.total_price)}</p>
                          </div>
                          <div className="rounded-lg bg-emerald-50 py-2">
                            <p className="text-[10px] text-emerald-500 uppercase tracking-wide">Payé</p>
                            <p className="text-xs font-bold text-emerald-700">{formatFCFA(r.advance_paid)}</p>
                          </div>
                          <div className="rounded-lg bg-amber-50 py-2">
                            <p className="text-[10px] text-amber-500 uppercase tracking-wide">Reste</p>
                            <p className="text-xs font-bold text-amber-700">{formatFCFA(reste)}</p>
                          </div>
                        </div>

                        {(r.id_card_front || r.id_card_back) && (
                          <button
                            onClick={() => setDetailsOpenId(detailsOpenId === r.id ? null : r.id)}
                            className="w-full flex items-center justify-center gap-2 rounded-xl bg-slate-50 text-slate-600 py-2.5 text-sm font-semibold active:scale-[0.98] transition mb-2"
                          >
                            <CreditCard size={16} />
                            {detailsOpenId === r.id ? 'Masquer la pièce d\u2019identité' : 'Voir la pièce d\u2019identité'}
                          </button>
                        )}
                        {detailsOpenId === r.id && (
                          <div className="grid grid-cols-2 gap-2 mb-3 animate-fade-in">
                            {r.id_card_front && <IdPhoto path={r.id_card_front} label="Recto" />}
                            {r.id_card_back && <IdPhoto path={r.id_card_back} label="Verso" />}
                          </div>
                        )}

                        <button
                          onClick={() => sendWhatsApp(r)}
                          className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#25D366] text-white py-2.5 text-sm font-semibold active:scale-[0.98] transition"
                        >
                          <MessageCircle size={18} /> Envoyer reçu WhatsApp
                        </button>

                        {isReleased(r) && (
                          <button
                            onClick={() => alertMenage(r)}
                            className="w-full mt-2 flex items-center justify-center gap-2 rounded-xl bg-sky-50 text-sky-700 border border-sky-100 py-2.5 text-sm font-semibold active:scale-[0.98] transition"
                          >
                            <Sparkles size={16} /> Alerter ménage (WhatsApp)
                          </button>
                        )}
                      </div>
                    );
                  })
              )}
            </div>
          )}

          {/* Historique des actions (anti-fraude) */}
          <div className="mt-6">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-800 mb-2 px-1">
              <History size={16} className="text-slate-500" /> Historique des actions
            </h3>
            {activityLog.length === 0 ? (
              <div className="rounded-2xl bg-white border border-slate-100 px-4 py-3.5 text-sm text-slate-400">
                Aucune action enregistrée pour le moment.
              </div>
            ) : (
              <div className="space-y-2">
                {activityLog.slice(0, 30).map((log) => (
                  <div
                    key={log.id}
                    className="rounded-2xl bg-white border border-slate-100 px-4 py-3 animate-fade-in"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-sm text-slate-800 min-w-0">{log.details}</p>
                      <span
                        className={`shrink-0 text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                          log.action === 'annulation'
                            ? 'text-red-600 bg-red-50'
                            : log.action === 'modification_prix'
                              ? 'text-amber-600 bg-amber-50'
                              : 'text-emerald-600 bg-emerald-50'
                        }`}
                      >
                        {log.action === 'annulation'
                          ? 'Annulation'
                          : log.action === 'modification_prix'
                            ? 'Prix modifié'
                            : 'Création'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1">
                      {new Date(log.created_at).toLocaleDateString('fr-FR', {
                        day: 'numeric', month: 'short',
                      })}{' '}
                      à{' '}
                      {new Date(log.created_at).toLocaleTimeString('fr-FR', {
                        hour: '2-digit', minute: '2-digit',
                      })}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <BottomSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title={editing ? 'Modifier la réservation' : 'Nouvelle réservation'}
      >
        <div className="pt-1">
          {/* Choix Nuitée / Passe-temps : uniquement pour un logement "Les deux" */}
          {canChooseType && (
            <Field label="Type de réservation">
              <div className="grid grid-cols-2 gap-2 mb-1">
                <button
                  type="button"
                  onClick={() => setForm({ ...form, booking_type: 'nuit' })}
                  className={`py-2.5 rounded-xl text-sm font-semibold transition active:scale-[0.98] ${
                    form.booking_type === 'nuit'
                      ? 'bg-brand-700 text-white'
                      : 'bg-white text-slate-600 border border-slate-200'
                  }`}
                >
                  Nuitée / Séjour
                </button>
                <button
                  type="button"
                  onClick={() => setForm({ ...form, booking_type: 'passe_temps' })}
                  className={`py-2.5 rounded-xl text-sm font-semibold transition active:scale-[0.98] ${
                    form.booking_type === 'passe_temps'
                      ? 'bg-amber-500 text-white'
                      : 'bg-white text-slate-600 border border-slate-200'
                  }`}
                >
                  Passe-temps
                </button>
              </div>
            </Field>
          )}

          <Field label="Logement">
            <Select value={form.villa_id} onChange={(e) => setForm({ ...form, villa_id: e.target.value, booking_type: 'nuit' })}>
              {villas.map((v) => {
                const m: Villa['booking_mode'] = v.booking_mode ?? (v.passe_temps_enabled ? 'both' : 'nuit');
                return (
                  <option key={v.id} value={v.id}>
                    {v.name}
                    {m === 'passe_temps'
                      ? ` — passe-temps ${formatFCFA(v.passe_temps_price ?? 0)}`
                      : m === 'both'
                        ? ` — ${formatFCFA(v.price_per_night)}/nuit · passe-temps ${formatFCFA(v.passe_temps_price ?? 0)}`
                        : ` — ${formatFCFA(v.price_per_night)}/nuit`}
                  </option>
                );
              })}
            </Select>
          </Field>

          <Field label="Nom du client">
            <TextInput
              placeholder="ex: Aminata Diop"
              value={form.client_name}
              onChange={(e) => setForm({ ...form, client_name: e.target.value })}
            />
          </Field>
          <Field label="Numéro WhatsApp du client" hint="ex: 77 123 45 67 ou +221 77 123 45 67">
            <TextInput
              type="tel"
              inputMode="tel"
              placeholder="77 123 45 67"
              value={form.client_phone}
              onChange={(e) => setForm({ ...form, client_phone: e.target.value })}
            />
          </Field>

          {effectiveType === 'passe_temps' ? (
            <>
              <Field label="Date du passe-temps">
                <TextInput
                  type="date"
                  value={form.arrival_date}
                  onChange={(e) => setForm({ ...form, arrival_date: e.target.value })}
                />
              </Field>
              <div className="grid grid-cols-2 gap-3 mb-4">
                <Field label="Heure d'entrée">
                  <TextInput
                    type="time"
                    value={form.entry_time}
                    onChange={(e) => setForm({ ...form, entry_time: e.target.value })}
                  />
                </Field>
                <Field label="Heure de sortie">
                  <TextInput
                    type="time"
                    value={form.exit_time}
                    onChange={(e) => setForm({ ...form, exit_time: e.target.value })}
                  />
                </Field>
              </div>
              <Field label="Montant payé (FCFA)" hint={villaPasseTempsPrice(form.villa_id) > 0 ? `Tarif : ${formatFCFA(villaPasseTempsPrice(form.villa_id))}` : undefined}>
                <TextInput
                  type="tel"
                  inputMode="numeric"
                  placeholder="ex: 5000"
                  value={form.total_price}
                  onChange={(e) => setForm({ ...form, total_price: e.target.value })}
                />
              </Field>
              <Field label="Moyen de paiement">
                <Select
                  value={form.payment_method}
                  onChange={(e) => setForm({ ...form, payment_method: e.target.value })}
                >
                  <option value="Wave">Wave</option>
                  <option value="Orange Money">Orange Money</option>
                  <option value="Espèces">Espèces</option>
                  <option value="Free Money">Free Money</option>
                </Select>
              </Field>
            </>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3 mb-4">
                <Field label="Arrivée">
                  <TextInput
                    type="date"
                    value={form.arrival_date}
                    onChange={(e) => setForm({ ...form, arrival_date: e.target.value })}
                  />
                </Field>
                <Field label="Départ">
                  <TextInput
                    type="date"
                    value={form.departure_date}
                    min={form.arrival_date}
                    onChange={(e) => setForm({ ...form, departure_date: e.target.value })}
                  />
                </Field>
              </div>

              {computedNights > 0 && (
                <div className="rounded-xl bg-slate-50 px-4 py-3 mb-4 text-sm text-slate-600">
                  <span className="font-semibold">{computedNuitsText(computedNights)}</span>
                  {computedTotal > 0 && (
                    <> · Prix auto : <span className="font-semibold text-brand-700">{formatFCFA(computedTotal)}</span></>
                  )}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 mb-4">
                <Field label="Prix total (FCFA)" hint="Laisser vide pour auto">
                  <TextInput
                    type="tel"
                    inputMode="numeric"
                    placeholder={computedTotal > 0 ? String(computedTotal) : '0'}
                    value={form.total_price}
                    onChange={(e) => setForm({ ...form, total_price: e.target.value })}
                  />
                </Field>
                <Field label="Avance payée (FCFA)">
                  <TextInput
                    type="tel"
                    inputMode="numeric"
                    placeholder="0"
                    value={form.advance_paid}
                    onChange={(e) => setForm({ ...form, advance_paid: e.target.value })}
                  />
                </Field>
              </div>

              <Field label="Moyen de paiement de l'avance">
                <Select
                  value={form.payment_method}
                  onChange={(e) => setForm({ ...form, payment_method: e.target.value })}
                >
                  <option value="Wave">Wave</option>
                  <option value="Orange Money">Orange Money</option>
                  <option value="Espèces">Espèces</option>
                  <option value="Free Money">Free Money</option>
                </Select>
              </Field>
            </>
          )}

          {/* Pièce d'identité — facultatif */}
          <div className="mb-4">
            <p className="block text-sm font-semibold text-slate-700 mb-1.5">Pièce d'identité (facultatif)</p>
            <p className="text-xs text-slate-400 mb-2">Photo CNI ou passeport du client — utile en cas de besoin.</p>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              ref={frontInputRef}
              onChange={(e) => pickFront(e.target.files?.[0] ?? null)}
            />
            <input
              type="file"
              accept="image/*"
              className="hidden"
              ref={backInputRef}
              onChange={(e) => pickBack(e.target.files?.[0] ?? null)}
            />
            <div className="grid grid-cols-2 gap-2">
              <div>
                <button
                  type="button"
                  onClick={() => frontInputRef.current?.click()}
                  className={`w-full rounded-xl border-2 border-dashed flex flex-col items-center justify-center gap-1.5 py-4 transition active:scale-[0.98] ${
                    frontPreview ? 'border-brand-300 bg-brand-50' : 'border-slate-200 bg-slate-50 text-slate-400'
                  }`}
                >
                  {frontPreview ? (
                    <img src={frontPreview} alt="Recto" className="w-full h-20 object-cover rounded-lg" />
                  ) : (
                    <>
                      <Camera size={20} />
                      <span className="text-xs font-semibold">Recto</span>
                      <span className="text-[10px]">Photo ou galerie</span>
                    </>
                  )}
                </button>
                {editing?.id_card_front && !frontPreview && !frontRemoved && (
                  <p className="text-[10px] text-emerald-600 font-semibold mt-1 text-center">✓ Photo enregistrée</p>
                )}
                {(frontPreview || (editing?.id_card_front && !frontRemoved)) && (
                  <button
                    type="button"
                    onClick={() => { pickFront(null); setFrontRemoved(true); }}
                    className="w-full mt-1 flex items-center justify-center gap-1 text-[11px] text-red-500 font-semibold"
                  >
                    <X size={12} /> Retirer le recto
                  </button>
                )}
              </div>
              <div>
                <button
                  type="button"
                  onClick={() => backInputRef.current?.click()}
                  className={`w-full rounded-xl border-2 border-dashed flex flex-col items-center justify-center gap-1.5 py-4 transition active:scale-[0.98] ${
                    backPreview ? 'border-brand-300 bg-brand-50' : 'border-slate-200 bg-slate-50 text-slate-400'
                  }`}
                >
                  {backPreview ? (
                    <img src={backPreview} alt="Verso" className="w-full h-20 object-cover rounded-lg" />
                  ) : (
                    <>
                      <Camera size={20} />
                      <span className="text-xs font-semibold">Verso</span>
                      <span className="text-[10px]">Photo ou galerie</span>
                    </>
                  )}
                </button>
                {editing?.id_card_back && !backPreview && !backRemoved && (
                  <p className="text-[10px] text-emerald-600 font-semibold mt-1 text-center">✓ Photo enregistrée</p>
                )}
                {(backPreview || (editing?.id_card_back && !backRemoved)) && (
                  <button
                    type="button"
                    onClick={() => { pickBack(null); setBackRemoved(true); }}
                    className="w-full mt-1 flex items-center justify-center gap-1 text-[11px] text-red-500 font-semibold"
                  >
                    <X size={12} /> Retirer le verso
                  </button>
                )}
              </div>
            </div>
          </div>

          {resteAPayer > 0 && effectiveType === 'nuit' && (
            <div className="rounded-xl bg-amber-50 border border-amber-100 px-4 py-3 mb-4 text-sm">
              <span className="text-amber-700">Reste à payer : </span>
              <span className="font-bold text-amber-800">{formatFCFA(resteAPayer)}</span>
            </div>
          )}

          {conflict && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 mb-4 text-sm font-semibold text-red-700 flex items-start gap-2 animate-fade-in">
              <AlertTriangle size={18} className="shrink-0 mt-0.5" />
              Attention : ce logement est déjà occupé sur ce créneau !
            </div>
          )}

          {error && !conflict && (
            <div className="rounded-xl bg-red-50 border border-red-100 px-4 py-3 text-sm text-red-600 mb-4">
              {error}
            </div>
          )}

          <Button onClick={handleSave} disabled={saving || conflict}>
            {saving ? 'Enregistrement…' : editing ? 'Enregistrer' : 'Créer la réservation'}
          </Button>
        </div>
      </BottomSheet>

      {/* PIN Patron pour annulation protégée */}
      {pinTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-6">
          <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={() => setPinTarget(null)} />
          <div className="relative w-full max-w-xs rounded-3xl bg-white p-6 shadow-2xl animate-scale-in">
            <div className="w-12 h-12 rounded-2xl bg-red-50 text-red-500 flex items-center justify-center mx-auto mb-3">
              <Lock size={22} />
            </div>
            <h3 className="text-center font-bold text-slate-900 mb-1">Annulation protégée</h3>
            {pinNeedsSetup ? (
              <>
                <p className="text-center text-xs text-slate-400 mb-4">
                  Aucun code PIN n'est encore configuré. Choisissez votre code à 4 chiffres :
                  il vous sera demandé pour chaque annulation de réservation.
                </p>
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={4}
                  autoFocus
                  value={pinCode}
                  onChange={(e) => setPinCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  className={`w-full rounded-xl border-2 px-4 py-3 text-center text-2xl font-mono font-bold tracking-[0.5em] outline-none transition mb-3 ${
                    pinError ? 'border-red-300 bg-red-50 text-red-400' : 'border-slate-200 bg-slate-50 text-slate-900'
                  }`}
                  placeholder="••••"
                />
                {pinError && <p className="text-xs text-red-500 text-center mb-2">Code invalide (4 chiffres requis)</p>}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => setPinTarget(null)}
                    className="rounded-xl bg-slate-100 text-slate-700 py-3 text-sm font-semibold active:scale-[0.98] transition"
                  >
                    Plus tard
                  </button>
                  <button
                    onClick={confirmPinDelete}
                    disabled={pinBusy}
                    className="rounded-xl bg-brand-700 text-white py-3 text-sm font-bold active:scale-[0.98] transition disabled:opacity-50"
                  >
                    {pinBusy ? '…' : 'Définir et annuler'}
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="text-center text-xs text-slate-400 mb-4">
                  Entrez votre code PIN Patron pour autoriser l'annulation de cette réservation
                  ({pinTarget.booking_type === 'passe_temps' ? 'passe-temps' : 'nuitée'}).
                </p>
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={4}
                  autoFocus
                  value={pinCode}
                  onChange={(e) => setPinCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  className={`w-full rounded-xl border-2 px-4 py-3 text-center text-2xl font-mono font-bold tracking-[0.5em] outline-none transition mb-3 ${
                    pinError ? 'border-red-300 bg-red-50 text-red-400' : 'border-slate-200 bg-slate-50 text-slate-900'
                  }`}
                  placeholder="••••"
                />
                {pinError && <p className="text-xs text-red-500 text-center mb-2">Code incorrect</p>}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => setPinTarget(null)}
                    className="rounded-xl bg-slate-100 text-slate-700 py-3 text-sm font-semibold active:scale-[0.98] transition"
                  >
                    Annuler
                  </button>
                  <button
                    onClick={confirmPinDelete}
                    disabled={pinBusy}
                    className="rounded-xl bg-red-500 text-white py-3 text-sm font-bold active:scale-[0.98] transition disabled:opacity-50"
                  >
                    {pinBusy ? '…' : 'Confirmer'}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function computedNuitsText(n: number) {
  return `${n} nuit${n > 1 ? 's' : ''}`;
}

// Redimensionne la photo côté téléphone avant l'envoi (max 1600px, JPEG)
async function compressImage(file: File): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file);
    const maxDim = 1600;
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size < 2_000_000) {
      bitmap.close();
      return file;
    }
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
    return blob ?? file;
  } catch {
    return file;
  }
}

function IdPhoto({ path, label }: { path: string; label: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    supabase.storage
      .from('identity-docs')
      .createSignedUrl(path, 3600)
      .then(({ data }) => {
        if (cancelled) return;
        if (data?.signedUrl) setUrl(data.signedUrl);
        else setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [path]);

  return (
    <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-50">
      {url ? (
        <img src={url} alt={`Pièce d'identité ${label}`} className="w-full h-32 object-cover" />
      ) : (
        <div className="w-full h-32 flex items-center justify-center text-xs text-slate-400">
          {failed ? 'Photo indisponible' : 'Chargement…'}
        </div>
      )}
      <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500 text-center py-1.5">{label}</p>
    </div>
  );
}
