import { useMemo, useState } from 'react';
import {
  Zap,
  Plus,
  Calculator,
  Trash2,
  Sparkles,
  Check,
  Circle,
  Clock,
  Hourglass,
  Play,
  Square,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { ScreenHeader } from '@/components/ScreenHeader';
import { EmptyState } from '@/components/EmptyState';
import { BottomSheet } from '@/components/BottomSheet';
import { Button, Field, TextInput, Select } from '@/components/ui';
import { formatFCFA, formatDate } from '@/lib/format';
import { nowTimeHHMM } from '@/lib/device';
import type { Villa, ElectricityReading, CleaningTask } from '@/lib/types';

interface ServicesScreenProps {
  villas: Villa[];
  readings: ElectricityReading[];
  cleaningTasks: CleaningTask[];
  onChange: () => void;
}

export function ServicesScreen({ villas, readings, cleaningTasks, onChange }: ServicesScreenProps) {
  const [subTab, setSubTab] = useState<'electricity' | 'cleaning'>('electricity');

  const villaName = (id: string | null) =>
    id ? (villas.find((v) => v.id === id)?.name ?? 'Logement') : 'Général';

  return (
    <div className="animate-fade-in pb-4">
      <ScreenHeader title="Électricité & Ménage" subtitle="Senelec / Woyofal & tâches" />

      <div className="px-5">
        <div className="flex bg-slate-100 rounded-xl p-1 mb-5">
          <button
            onClick={() => setSubTab('electricity')}
            className={`flex-1 py-2.5 rounded-lg text-sm font-semibold transition flex items-center justify-center gap-2 ${
              subTab === 'electricity' ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-500'
            }`}
          >
            <Zap size={16} /> Électricité
          </button>
          <button
            onClick={() => setSubTab('cleaning')}
            className={`flex-1 py-2.5 rounded-lg text-sm font-semibold transition flex items-center justify-center gap-2 ${
              subTab === 'cleaning' ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-500'
            }`}
          >
            <Sparkles size={16} /> Ménage
          </button>
        </div>

        {subTab === 'electricity' ? (
          <ElectricityTab villas={villas} readings={readings} villaName={villaName} onChange={onChange} />
        ) : (
          <CleaningTab villas={villas} tasks={cleaningTasks} villaName={villaName} onChange={onChange} />
        )}
      </div>
    </div>
  );
}

/* ---------- Électricité : relevé en 2 temps ---------- */

function ElectricityTab({
  villas,
  readings,
  villaName,
  onChange,
}: {
  villas: Villa[];
  readings: ElectricityReading[];
  villaName: (id: string | null) => string;
  onChange: () => void;
}) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    villa_id: '',
    client_name: '',
    index_arrival: '',
    kwh_price: '182',
  });

  // Relevé en attente sur lequel ajouter l'index de départ
  const [finishing, setFinishing] = useState<ElectricityReading | null>(null);
  const [exitIndex, setExitIndex] = useState('');

  const pending = readings
    .filter((r) => r.status === 'en_attente')
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const finished = readings
    .filter((r) => r.status === 'termine')
    .sort((a, b) => b.created_at.localeCompare(a.created_at));

  const finishConsumption = finishing
    ? Math.max(0, (parseInt(exitIndex || '0', 10) || 0) - finishing.index_arrival)
    : 0;
  const finishAmount = finishing ? finishConsumption * finishing.kwh_price : 0;

  function openAdd() {
    setForm({ villa_id: villas[0]?.id ?? '', client_name: '', index_arrival: '', kwh_price: '182' });
    setError('');
    setSheetOpen(true);
  }

  function openFinish(r: ElectricityReading) {
    setFinishing(r);
    setExitIndex('');
    setError('');
    setSheetOpen(true);
  }

  async function handleSaveArrival() {
    if (!form.villa_id) { setError('Veuillez choisir un logement.'); return; }
    if (!form.index_arrival) { setError('Veuillez entrer l\u2019index d\u2019arrivée.'); return; }

    setSaving(true);
    setError('');
    try {
      const { error: insErr } = await supabase.from('electricity_readings').insert({
        villa_id: form.villa_id,
        client_name: form.client_name.trim() || null,
        index_arrival: parseInt(form.index_arrival, 10),
        index_departure: null,
        kwh_price: parseInt(form.kwh_price, 10) || 0,
        consumption: 0,
        amount: 0,
        status: 'en_attente',
      });
      if (insErr) throw insErr;
      setSheetOpen(false);
      onChange();
    } catch {
      setError('Enregistrement impossible. Veuillez réessayer.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveDeparture() {
    if (!finishing) return;
    const departure = parseInt(exitIndex, 10);
    if (isNaN(departure) || departure <= finishing.index_arrival) {
      setError('L\u2019index de départ doit être supérieur à l\u2019index d\u2019arrivée.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      const { error: upErr } = await supabase
        .from('electricity_readings')
        .update({
          index_departure: departure,
          consumption: finishConsumption,
          amount: finishAmount,
          status: 'termine',
        })
        .eq('id', finishing.id);
      if (upErr) throw upErr;
      setFinishing(null);
      setExitIndex('');
      setSheetOpen(false);
      onChange();
    } catch {
      setError('Enregistrement impossible. Veuillez réessayer.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    try {
      await supabase.from('electricity_readings').delete().eq('id', id);
      onChange();
    } catch {
      // ignore
    }
  }

  return (
    <>
      <div className="rounded-3xl bg-gradient-to-br from-amber-500 to-orange-600 p-5 text-white shadow-lg shadow-orange-500/20 mb-5 animate-scale-in">
        <div className="flex items-center gap-2 text-amber-100 text-xs font-semibold uppercase tracking-wider mb-2">
          <Calculator size={14} /> Calculateur Senelec / Woyofal
        </div>
        <p className="text-sm text-amber-50 leading-relaxed">
          À l'arrivée, enregistrez seulement l'index du compteur. Au départ, touchez le relevé
          en attente : la consommation et le montant se calculent automatiquement.
        </p>
        <button
          onClick={openAdd}
          disabled={villas.length === 0}
          className="mt-4 w-full bg-white text-orange-600 rounded-xl py-2.5 text-sm font-bold active:scale-[0.98] transition flex items-center justify-center gap-2 disabled:opacity-50"
        >
          <Plus size={18} /> Nouveau relevé d'arrivée
        </button>
      </div>

      {villas.length === 0 ? (
        <EmptyState
          icon={<Zap size={28} />}
          title="Aucun logement"
          subtitle="Ajoutez d'abord un logement pour enregistrer des relevés d'électricité."
        />
      ) : readings.length === 0 ? (
        <EmptyState
          icon={<Zap size={28} />}
          title="Aucun relevé"
          subtitle="Enregistrez l'index d'arrivée lors de l'entrée du client, puis l'index de départ à sa sortie."
        />
      ) : (
        <div className="space-y-4">
          {pending.length > 0 && (
            <div>
              <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-800 mb-2 px-1">
                <Hourglass size={15} className="text-orange-500" /> En attente de sortie
              </h3>
              <div className="space-y-3">
                {pending.map((r) => (
                  <button
                    key={r.id}
                    onClick={() => openFinish(r)}
                    className="w-full text-left rounded-2xl bg-white border border-orange-200 p-4 shadow-sm animate-fade-in active:scale-[0.99] transition"
                  >
                    <div className="flex items-start justify-between mb-2">
                      <div>
                        <h4 className="font-bold text-slate-900">{villaName(r.villa_id)}</h4>
                        {r.client_name && (
                          <p className="text-xs text-slate-500">Client : {r.client_name}</p>
                        )}
                        <p className="text-xs text-slate-400">{formatDate(r.created_at.split('T')[0])}</p>
                      </div>
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase text-orange-600 bg-orange-50 px-2.5 py-1 rounded-full">
                        <Hourglass size={11} /> En attente de sortie
                      </span>
                    </div>
                    <div className="flex items-center justify-between rounded-xl bg-orange-50 px-4 py-2.5">
                      <div>
                        <p className="text-[10px] text-orange-500 uppercase font-semibold">Index arrivée</p>
                        <p className="text-sm font-bold text-slate-800">{r.index_arrival}</p>
                      </div>
                      <span className="text-xs font-bold text-orange-600 inline-flex items-center gap-1">
                        <Plus size={13} /> Saisir l'index de départ
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {finished.length > 0 && (
            <div>
              <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-800 mb-2 px-1">
                <Check size={15} className="text-emerald-500" /> Terminés
              </h3>
              <div className="space-y-3">
                {finished.map((r) => (
                  <div key={r.id} className="rounded-2xl bg-white border border-slate-100 p-4 shadow-sm animate-fade-in">
                    <div className="flex items-start justify-between mb-3">
                      <div>
                        <h4 className="font-bold text-slate-900">{villaName(r.villa_id)}</h4>
                        {r.client_name && (
                          <p className="text-xs text-slate-500">Client : {r.client_name}</p>
                        )}
                        <p className="text-xs text-slate-400">{formatDate(r.created_at.split('T')[0])}</p>
                      </div>
                      <div className="flex items-center gap-1">
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-full">
                          <Check size={11} /> Terminé
                        </span>
                        <button
                          onClick={() => handleDelete(r.id)}
                          className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:bg-red-50 hover:text-red-500 active:scale-90 transition"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2 mb-3 text-xs">
                      <div className="rounded-lg bg-slate-50 px-3 py-2">
                        <p className="text-slate-400">Index arrivée</p>
                        <p className="font-bold text-slate-700">{r.index_arrival}</p>
                      </div>
                      <div className="rounded-lg bg-slate-50 px-3 py-2">
                        <p className="text-slate-400">Index départ</p>
                        <p className="font-bold text-slate-700">{r.index_departure ?? '-'}</p>
                      </div>
                      <div className="rounded-lg bg-slate-50 px-3 py-2">
                        <p className="text-slate-400">Consommation</p>
                        <p className="font-bold text-slate-700">{r.consumption} kWh</p>
                      </div>
                      <div className="rounded-lg bg-slate-50 px-3 py-2">
                        <p className="text-slate-400">Prix kWh</p>
                        <p className="font-bold text-slate-700">{formatFCFA(r.kwh_price)}</p>
                      </div>
                    </div>
                    <div className="rounded-xl bg-orange-50 px-4 py-3 text-center">
                      <p className="text-xs text-orange-500 uppercase tracking-wide font-semibold">Montant à payer</p>
                      <p className="text-lg font-bold text-orange-700">{formatFCFA(r.amount)}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Création : index d'arrivée uniquement */}
      <BottomSheet open={sheetOpen && !finishing} onClose={() => setSheetOpen(false)} title="Nouveau relevé d'arrivée">
        <div className="pt-1">
          <Field label="Logement">
            <Select value={form.villa_id} onChange={(e) => setForm({ ...form, villa_id: e.target.value })}>
              {villas.map((v) => (
                <option key={v.id} value={v.id}>{v.name}</option>
              ))}
            </Select>
          </Field>
          <Field label="Nom du client (optionnel)">
            <TextInput
              placeholder="ex: Aminata Diop"
              value={form.client_name}
              onChange={(e) => setForm({ ...form, client_name: e.target.value })}
            />
          </Field>
          <Field label="Index à l'arrivée" hint="Relevé du compteur à l'entrée du client.">
            <TextInput
              type="tel"
              inputMode="numeric"
              placeholder="ex: 12450"
              value={form.index_arrival}
              onChange={(e) => setForm({ ...form, index_arrival: e.target.value })}
            />
          </Field>
          <Field label="Prix du kWh (FCFA)" hint="Senelec environ 182 FCFA/kWh">
            <TextInput
              type="tel"
              inputMode="numeric"
              placeholder="182"
              value={form.kwh_price}
              onChange={(e) => setForm({ ...form, kwh_price: e.target.value })}
            />
          </Field>

          <div className="rounded-xl bg-orange-50 border border-orange-100 px-4 py-3 mb-4 text-xs text-orange-700">
            Le relevé sera enregistré avec le statut « En attente de sortie ». Vous ajouterez
            l'index de départ quand le client quittera le logement.
          </div>

          {error && (
            <div className="rounded-xl bg-red-50 border border-red-100 px-4 py-3 text-sm text-red-600 mb-4">
              {error}
            </div>
          )}

          <Button onClick={handleSaveArrival} disabled={saving}>
            {saving ? 'Enregistrement…' : 'Enregistrer l\u2019index d\u2019arrivée'}
          </Button>
        </div>
      </BottomSheet>

      {/* Finalisation : index de départ + calcul */}
      <BottomSheet open={sheetOpen && !!finishing} onClose={() => { setSheetOpen(false); setFinishing(null); }} title="Index de départ">
        {finishing && (
          <div className="pt-1">
            <div className="rounded-xl bg-slate-50 px-4 py-3 mb-4 text-sm">
              <p className="font-semibold text-slate-800">{villaName(finishing.villa_id)}</p>
              {finishing.client_name && <p className="text-xs text-slate-500">Client : {finishing.client_name}</p>}
              <p className="text-xs text-slate-400 mt-1">
                Index d'arrivée : <span className="font-bold text-slate-700">{finishing.index_arrival}</span>
                {' · '}Prix kWh : <span className="font-bold text-slate-700">{formatFCFA(finishing.kwh_price)}</span>
              </p>
            </div>

            <Field label="Index au départ">
              <TextInput
                type="tel"
                inputMode="numeric"
                placeholder="ex: 12680"
                value={exitIndex}
                onChange={(e) => setExitIndex(e.target.value)}
                autoFocus
              />
            </Field>

            {finishConsumption > 0 && (
              <div className="rounded-xl bg-orange-50 border border-orange-100 px-4 py-3 mb-4 text-center">
                <p className="text-xs text-orange-500 uppercase tracking-wide font-semibold">Résultat</p>
                <p className="text-sm text-slate-600 mt-1">
                  <span className="font-bold">{finishConsumption} kWh</span> consommés ·{' '}
                  <span className="font-bold text-orange-700">{formatFCFA(finishAmount)}</span> à payer
                </p>
              </div>
            )}

            {error && (
              <div className="rounded-xl bg-red-50 border border-red-100 px-4 py-3 text-sm text-red-600 mb-4">
                {error}
              </div>
            )}

            <Button onClick={handleSaveDeparture} disabled={saving}>
              {saving ? 'Calcul en cours…' : 'Calculer et terminer le relevé'}
            </Button>
          </div>
        )}
      </BottomSheet>
    </>
  );
}

/* ---------- Ménage : heures prévue / début / fin ---------- */

function CleaningTab({
  villas,
  tasks,
  villaName,
  onChange,
}: {
  villas: Villa[];
  tasks: CleaningTask[];
  villaName: (id: string | null) => string;
  onChange: () => void;
}) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ villa_id: '', title: '', scheduled_time: '' });

  const sorted = useMemo(
    () =>
      [...tasks].sort((a, b) => {
        if (a.status !== b.status) return a.status === 'todo' ? -1 : 1;
        return (a.scheduled_time ?? '').localeCompare(b.scheduled_time ?? '');
      }),
    [tasks],
  );

  function openAdd() {
    setForm({ villa_id: villas[0]?.id ?? '', title: '', scheduled_time: '' });
    setError('');
    setSheetOpen(true);
  }

  async function handleSave() {
    if (!form.title.trim()) { setError('Veuillez entrer une tâche.'); return; }
    setSaving(true);
    setError('');
    try {
      const { error: insErr } = await supabase.from('cleaning_tasks').insert({
        villa_id: form.villa_id || null,
        title: form.title.trim(),
        status: 'todo',
        scheduled_time: form.scheduled_time || null,
      });
      if (insErr) throw insErr;
      setSheetOpen(false);
      onChange();
    } catch {
      setError('Enregistrement impossible. Veuillez réessayer.');
    } finally {
      setSaving(false);
    }
  }

  async function toggle(task: CleaningTask) {
    try {
      if (task.status === 'todo') {
        // coche "Fait" et enregistre l'heure exacte de fin
        await supabase
          .from('cleaning_tasks')
          .update({
            status: 'done',
            start_time: task.start_time ?? null,
            end_time: nowTimeHHMM(),
            done_at: new Date().toISOString(),
          })
          .eq('id', task.id);
      } else {
        await supabase
          .from('cleaning_tasks')
          .update({ status: 'todo', end_time: null, done_at: null })
          .eq('id', task.id);
      }
      onChange();
    } catch {
      // ignore
    }
  }

  async function setStartTime(task: CleaningTask) {
    try {
      await supabase
        .from('cleaning_tasks')
        .update({ start_time: nowTimeHHMM() })
        .eq('id', task.id);
      onChange();
    } catch {
      // ignore
    }
  }

  async function handleDelete(id: string) {
    try {
      await supabase.from('cleaning_tasks').delete().eq('id', id);
      onChange();
    } catch {
      // ignore
    }
  }

  const doneCount = tasks.filter((t) => t.status === 'done').length;

  return (
    <>
      <div className="flex items-center justify-between mb-4">
        <p className="text-sm text-slate-500">
          {doneCount}/{tasks.length} tâche{tasks.length > 1 ? 's' : ''} terminée{tasks.length > 1 ? 's' : ''}
        </p>
        <button
          onClick={openAdd}
          disabled={villas.length === 0}
          className="inline-flex items-center gap-1.5 rounded-xl bg-brand-700 text-white px-4 py-2 text-sm font-semibold active:scale-[0.98] transition disabled:opacity-50"
        >
          <Plus size={18} /> Ajouter
        </button>
      </div>

      {villas.length === 0 ? (
        <EmptyState
          icon={<Sparkles size={28} />}
          title="Aucun logement"
          subtitle="Ajoutez d'abord un logement pour créer des tâches de ménage."
        />
      ) : sorted.length === 0 ? (
        <EmptyState
          icon={<Sparkles size={28} />}
          title="Aucune tâche"
          subtitle="Ajoutez des tâches de ménage et piscine avec l'heure prévue avant chaque arrivée."
        />
      ) : (
        <div className="space-y-2.5">
          {sorted.map((task) => (
            <div
              key={task.id}
              className={`rounded-2xl border p-4 shadow-sm animate-fade-in transition ${
                task.status === 'done'
                  ? 'bg-emerald-50/50 border-emerald-100'
                  : 'bg-white border-slate-100'
              }`}
            >
              <div className="flex items-start gap-3">
                <button
                  onClick={() => toggle(task)}
                  className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 transition active:scale-90 mt-0.5 ${
                    task.status === 'done'
                      ? 'bg-emerald-500 text-white'
                      : 'border-2 border-slate-300 text-transparent hover:border-brand-500'
                  }`}
                >
                  <Check size={16} />
                </button>
                <div className="flex-1 min-w-0">
                  <p
                    className={`text-sm font-semibold truncate ${
                      task.status === 'done' ? 'text-slate-400 line-through' : 'text-slate-900'
                    }`}
                  >
                    {task.title}
                  </p>
                  <p className="text-xs text-slate-400">{villaName(task.villa_id)}</p>
                </div>
                {task.status === 'todo' ? (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600 bg-amber-50 px-2.5 py-1 rounded-full shrink-0">
                    <Circle size={8} fill="currentColor" /> À faire
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-full shrink-0">
                    <Check size={12} /> Fait
                  </span>
                )}
                <button
                  onClick={() => handleDelete(task.id)}
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-300 hover:bg-red-50 hover:text-red-500 active:scale-90 transition shrink-0"
                >
                  <Trash2 size={14} />
                </button>
              </div>

              {/* Ligne des heures */}
              <div className="flex flex-wrap items-center gap-2 mt-3 pl-10">
                {task.scheduled_time && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 bg-slate-100 px-2 py-1 rounded-lg">
                    <Clock size={11} /> Prévu à {task.scheduled_time}
                  </span>
                )}
                {task.start_time && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-600 bg-sky-50 px-2 py-1 rounded-lg">
                    <Play size={11} /> Début {task.start_time}
                  </span>
                )}
                {task.status === 'done' && task.end_time && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 bg-emerald-50 px-2 py-1 rounded-lg">
                    <Square size={11} /> Fait à {task.end_time}
                  </span>
                )}
                {task.status === 'todo' && !task.start_time && (
                  <button
                    onClick={() => setStartTime(task)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-700 bg-brand-50 border border-brand-100 px-2 py-1 rounded-lg active:scale-95 transition"
                  >
                    <Play size={11} /> Démarrer maintenant
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <BottomSheet open={sheetOpen} onClose={() => setSheetOpen(false)} title="Nouvelle tâche de ménage">
        <div className="pt-1">
          <Field label="Logement (optionnel)">
            <Select value={form.villa_id} onChange={(e) => setForm({ ...form, villa_id: e.target.value })}>
              <option value="">Général</option>
              {villas.map((v) => (
                <option key={v.id} value={v.id}>{v.name}</option>
              ))}
            </Select>
          </Field>
          <Field label="Tâche" hint="ex: Ménage complet, Nettoyage piscine, Changement draps...">
            <TextInput
              placeholder="ex: Nettoyage de la piscine"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              autoFocus
            />
          </Field>
          <Field label="Heure prévue (optionnel)" hint="ex: 10h00 — l'heure de début et de fin se note sur la tâche.">
            <TextInput
              type="time"
              value={form.scheduled_time}
              onChange={(e) => setForm({ ...form, scheduled_time: e.target.value })}
            />
          </Field>
          {error && (
            <div className="rounded-xl bg-red-50 border border-red-100 px-4 py-3 text-sm text-red-600 mb-4">
              {error}
            </div>
          )}
          <Button onClick={handleSave} disabled={saving}>
            {saving ? 'Enregistrement…' : 'Ajouter la tâche'}
          </Button>
        </div>
      </BottomSheet>
    </>
  );
}
