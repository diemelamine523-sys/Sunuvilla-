import { useState } from 'react';
import {
  BedDouble,
  Building2,
  Home as HomeIcon,
  Plus,
  Pencil,
  Trash2,
  Waves,
  Wind,
  Wifi,
  Sun,
  ShieldCheck,
  Users,
  MapPin,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { ScreenHeader } from '@/components/ScreenHeader';
import { EmptyState } from '@/components/EmptyState';
import { BottomSheet } from '@/components/BottomSheet';
import { Button, Field, TextInput } from '@/components/ui';
import { formatFCFA } from '@/lib/format';
import type { Villa } from '@/lib/types';

interface LogementsScreenProps {
  villas: Villa[];
  passeTempsCounts?: Map<string, number>;
  onChange: () => void;
}

const PROPERTY_TYPES = [
  { value: 'villa', label: 'Villa', icon: <HomeIcon size={18} /> },
  { value: 'studio', label: 'Studio', icon: <Building2 size={18} /> },
  { value: 'appartement', label: 'Appartement', icon: <Building2 size={18} /> },
  { value: 'chambre_auberge', label: 'Chambre d\u2019auberge', icon: <BedDouble size={18} /> },
] as const;

const AMENITIES = [
  { value: 'piscine', label: 'Piscine', icon: <Waves size={16} /> },
  { value: 'climatisation', label: 'Climatisation', icon: <Wind size={16} /> },
  { value: 'wifi', label: 'Wi-Fi', icon: <Wifi size={16} /> },
  { value: 'solaire', label: 'Solaire / Groupe', icon: <Sun size={16} /> },
  { value: 'gardien', label: 'Gardien', icon: <ShieldCheck size={16} /> },
] as const;

const typeLabels: Record<Villa['property_type'], string> = {
  villa: 'Villa',
  studio: 'Studio',
  appartement: 'Appartement',
  chambre_auberge: 'Chambre d\u2019auberge',
};

export function LogementsScreen({ villas, passeTempsCounts, onChange }: LogementsScreenProps) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<Villa | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [form, setForm] = useState({
    name: '',
    property_type: 'villa' as Villa['property_type'],
    district: '',
    bedrooms: '1',
    capacity: '2',
    amenities: [] as string[],
    booking_mode: 'nuit' as Villa['booking_mode'],
    price_per_night: '',
    passe_temps_price: '',
    notes: '',
  });

  function openAdd() {
    setEditing(null);
    setForm({
      name: '', property_type: 'villa', district: '', bedrooms: '1', capacity: '2',
      amenities: [], booking_mode: 'nuit', price_per_night: '', passe_temps_price: '', notes: '',
    });
    setError('');
    setSheetOpen(true);
  }

  function openEdit(v: Villa) {
    setEditing(v);
    setForm({
      name: v.name,
      property_type: v.property_type,
      district: v.district ?? '',
      bedrooms: String(v.bedrooms),
      capacity: String(v.capacity),
      amenities: v.amenities ?? [],
      booking_mode: v.booking_mode ?? (v.passe_temps_enabled ? 'both' : 'nuit'),
      price_per_night: String(v.price_per_night),
      passe_temps_price: v.passe_temps_price ? String(v.passe_temps_price) : '',
      notes: v.notes ?? '',
    });
    setError('');
    setSheetOpen(true);
  }

  function toggleAmenity(value: string) {
    setForm((f) => ({
      ...f,
      amenities: f.amenities.includes(value)
        ? f.amenities.filter((a) => a !== value)
        : [...f.amenities, value],
    }));
  }

  async function handleSave() {
    if (!form.name.trim()) { setError('Veuillez entrer le nom du logement.'); return; }
    const mode = form.booking_mode;
    let price = 0;
    if (mode !== 'passe_temps') {
      price = parseInt(form.price_per_night.replace(/\D/g, ''), 10);
      if (isNaN(price) || price <= 0) { setError('Veuillez indiquer un tarif nuitée valide.'); return; }
    }
    let ptPrice: number | null = null;
    if (mode === 'passe_temps' || mode === 'both') {
      ptPrice = parseInt(form.passe_temps_price.replace(/\D/g, ''), 10);
      if (isNaN(ptPrice) || ptPrice <= 0) {
        setError('Veuillez indiquer le tarif passe-temps en FCFA.');
        return;
      }
    }

    setSaving(true);
    setError('');
    try {
      const payload = {
        name: form.name.trim(),
        property_type: form.property_type,
        district: form.district.trim() || null,
        bedrooms: parseInt(form.bedrooms, 10) || 1,
        capacity: parseInt(form.capacity, 10) || 1,
        amenities: form.amenities,
        booking_mode: mode,
        price_per_night: price,
        passe_temps_enabled: mode === 'passe_temps' || mode === 'both',
        passe_temps_price: ptPrice,
        notes: form.notes.trim() || null,
      };
      const { error: dbError } = editing
        ? await supabase.from('villas').update(payload).eq('id', editing.id)
        : await supabase.from('villas').insert(payload);
      if (dbError) throw dbError;
      setSheetOpen(false);
      onChange();
    } catch {
      setError('Enregistrement impossible. Veuillez réessayer.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    setDeletingId(id);
    try {
      await supabase.from('villas').delete().eq('id', id);
      onChange();
    } catch {
      // retry silently
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="animate-fade-in pb-4">
      <ScreenHeader
        title="Mes Logements"
        subtitle={`${villas.length} logement${villas.length > 1 ? 's' : ''} — villas, studios, chambres`}
        action={
          <button
            onClick={openAdd}
            className="w-10 h-10 rounded-full bg-brand-700 text-white flex items-center justify-center shadow-sm shadow-brand-700/30 active:scale-90 transition"
          >
            <Plus size={22} />
          </button>
        }
      />

      {villas.length === 0 ? (
        <EmptyState
          icon={<HomeIcon size={28} />}
          title="Aucun logement"
          subtitle="Ajoutez votre villa, studio, appartement ou vos chambres d'auberge pour commencer."
          action={
            <Button onClick={openAdd} className="max-w-[220px]">
              <span className="inline-flex items-center gap-2"><Plus size={18} /> Ajouter un logement</span>
            </Button>
          }
        />
      ) : (
        <div className="px-5 space-y-3">
          {villas.map((v) => (
            <div key={v.id} className="rounded-2xl bg-white border border-slate-100 p-4 shadow-sm animate-fade-in">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-xl bg-brand-50 text-brand-700 flex items-center justify-center shrink-0">
                  <BedDouble size={22} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-bold text-slate-900 truncate">{v.name}</h3>
                    <span className="text-[10px] font-bold uppercase tracking-wide text-brand-700 bg-brand-50 px-2 py-0.5 rounded-full">
                      {typeLabels[v.property_type]}
                    </span>
                  </div>
                  {v.district && (
                    <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                      <MapPin size={11} /> {v.district}
                    </p>
                  )}
                  <p className="text-sm text-brand-700 font-semibold mt-1">
                    {v.booking_mode !== 'passe_temps' && (
                      <>{formatFCFA(v.price_per_night)}<span className="text-slate-400 font-normal"> / nuit</span></>
                    )}
                    {v.booking_mode === 'both' && v.passe_temps_price != null && (
                      <span className="text-amber-600 font-semibold"> · Passe-temps : {formatFCFA(v.passe_temps_price)}</span>
                    )}
                    {v.booking_mode === 'passe_temps' && v.passe_temps_price != null && (
                      <>{formatFCFA(v.passe_temps_price)}<span className="text-slate-400 font-normal"> / passe-temps</span></>
                    )}
                  </p>
                  {v.booking_mode === 'passe_temps' && (
                    <span className="text-[10px] font-bold uppercase tracking-wide text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full">
                      Passe-temps uniquement
                    </span>
                  )}
                  {passeTempsCounts && (passeTempsCounts.get(v.id) ?? 0) > 0 && (
                    <span className="text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-100 px-2 py-0.5 rounded-full">
                      {passeTempsCounts.get(v.id)} passe-temps aujourd'hui
                    </span>
                  )}
                  <div className="flex items-center gap-3 mt-1 text-xs text-slate-400">
                    <span className="inline-flex items-center gap-1"><BedDouble size={12} /> {v.bedrooms} ch.</span>
                    <span className="inline-flex items-center gap-1"><Users size={12} /> {v.capacity} pers. max</span>
                  </div>
                  {v.amenities.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {v.amenities.map((a) => {
                        const meta = AMENITIES.find((m) => m.value === a);
                        return (
                          <span key={a} className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-500 bg-slate-50 border border-slate-100 px-2 py-0.5 rounded-full">
                            {meta?.icon} {meta?.label ?? a}
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>
                <div className="flex gap-1">
                  <button
                    onClick={() => openEdit(v)}
                    className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:bg-slate-100 hover:text-brand-700 active:scale-90 transition"
                  >
                    <Pencil size={16} />
                  </button>
                  <button
                    onClick={() => handleDelete(v.id)}
                    disabled={deletingId === v.id}
                    className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:bg-red-50 hover:text-red-500 active:scale-90 transition disabled:opacity-40"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <BottomSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title={editing ? 'Modifier le logement' : 'Nouveau logement'}
      >
        <div className="pt-1">
          <Field label="Nom du logement" hint="ex: Villa Teranga, Chambre 1, Studio Fann…">
            <TextInput
              placeholder="ex: Villa Teranga"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              autoFocus
            />
          </Field>

          <Field label="Type de logement">
            <div className="grid grid-cols-2 gap-2">
              {PROPERTY_TYPES.map((t) => (
                <button
                  key={t.value}
                  type="button"
                  onClick={() => setForm({ ...form, property_type: t.value })}
                  className={`flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold transition active:scale-[0.98] ${
                    form.property_type === t.value
                      ? 'bg-brand-700 text-white'
                      : 'bg-white text-slate-600 border border-slate-200'
                  }`}
                >
                  {t.icon} {t.label}
                </button>
              ))}
            </div>
          </Field>

          <Field label="Quartier / Ville" hint="ex: Saly Niakh Niakhal, Ngaparou, Dakar…">
            <TextInput
              placeholder="ex: Saly Portudal"
              value={form.district}
              onChange={(e) => setForm({ ...form, district: e.target.value })}
            />
          </Field>

          <div className="grid grid-cols-2 gap-3 mb-4">
            <Field label="Nombre de chambres">
              <TextInput
                type="tel" inputMode="numeric" placeholder="1"
                value={form.bedrooms}
                onChange={(e) => setForm({ ...form, bedrooms: e.target.value })}
              />
            </Field>
            <Field label="Capacité max (personnes)">
              <TextInput
                type="tel" inputMode="numeric" placeholder="2"
                value={form.capacity}
                onChange={(e) => setForm({ ...form, capacity: e.target.value })}
              />
            </Field>
          </div>

          <Field label="Équipements">
            <div className="flex flex-wrap gap-2">
              {AMENITIES.map((a) => {
                const active = form.amenities.includes(a.value);
                return (
                  <button
                    key={a.value}
                    type="button"
                    onClick={() => toggleAmenity(a.value)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-semibold transition active:scale-95 ${
                      active
                        ? 'bg-brand-700 text-white'
                        : 'bg-white text-slate-600 border border-slate-200'
                    }`}
                  >
                    {a.icon} {a.label}
                  </button>
                );
              })}
            </div>
          </Field>

          <Field label="Type de séjour proposé">
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setForm({ ...form, booking_mode: 'nuit' })}
                className={`py-2.5 px-1 rounded-xl text-xs font-semibold transition active:scale-[0.98] ${
                  form.booking_mode === 'nuit'
                    ? 'bg-brand-700 text-white'
                    : 'bg-white text-slate-600 border border-slate-200'
                }`}
              >
                Nuitée uniquement
              </button>
              <button
                type="button"
                onClick={() => setForm({ ...form, booking_mode: 'passe_temps' })}
                className={`py-2.5 px-1 rounded-xl text-xs font-semibold transition active:scale-[0.98] ${
                  form.booking_mode === 'passe_temps'
                    ? 'bg-amber-500 text-white'
                    : 'bg-white text-slate-600 border border-slate-200'
                }`}
              >
                Passe-temps uniquement
              </button>
              <button
                type="button"
                onClick={() => setForm({ ...form, booking_mode: 'both' })}
                className={`py-2.5 px-1 rounded-xl text-xs font-semibold transition active:scale-[0.98] ${
                  form.booking_mode === 'both'
                    ? 'bg-brand-700 text-white ring-2 ring-amber-400'
                    : 'bg-white text-slate-600 border border-slate-200'
                }`}
              >
                Les deux
              </button>
            </div>
          </Field>

          {form.booking_mode !== 'passe_temps' && (
            <Field label="Tarif Nuitée (FCFA)">
              <TextInput
                type="tel" inputMode="numeric" placeholder="ex: 25000"
                value={form.price_per_night}
                onChange={(e) => setForm({ ...form, price_per_night: e.target.value })}
              />
            </Field>
          )}

          {(form.booking_mode === 'passe_temps' || form.booking_mode === 'both') && (
            <Field label="Tarif Passe-temps (FCFA)">
              <TextInput
                type="tel" inputMode="numeric" placeholder="ex: 5000"
                value={form.passe_temps_price}
                onChange={(e) => setForm({ ...form, passe_temps_price: e.target.value })}
              />
            </Field>
          )}

          <Field label="Notes / Détails" hint="Code Wi-Fi, distance de la plage, règles de la maison…">
            <textarea
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-[15px] text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-brand-500 focus:bg-white focus:ring-2 focus:ring-brand-100 min-h-[80px]"
              placeholder="ex: Wi-Fi : SunuFiber / mot de passe : salam2024. À 5 min de la plage."
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
          </Field>

          {error && (
            <div className="rounded-xl bg-red-50 border border-red-100 px-4 py-3 text-sm text-red-600 mb-4">
              {error}
            </div>
          )}
          <Button onClick={handleSave} disabled={saving}>
            {saving ? 'Enregistrement…' : editing ? 'Enregistrer les modifications' : 'Ajouter le logement'}
          </Button>
        </div>
      </BottomSheet>
    </div>
  );
}
