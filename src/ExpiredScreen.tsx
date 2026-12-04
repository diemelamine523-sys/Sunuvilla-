import { useState } from 'react';
import {
  Lock,
  Copy,
  Check,
  MessageCircle,
  Wallet,
  Phone,
  CalendarClock,
} from 'lucide-react';
import { Button } from '@/components/ui';
import { formatFCFA, formatPhoneDisplay } from '@/lib/format';
import { WAVE_NUMBER, ORANGE_MONEY_NUMBER, SUBSCRIPTION_PRICE, ADMIN_PHONE } from '@/lib/config';
import type { Session } from '@supabase/supabase-js';
import type { Profile } from '@/lib/types';
import { supabase } from '@/lib/supabase';

interface ExpiredScreenProps {
  profile: Profile;
  session: Session;
  onReactivate: () => void;
}

export function ExpiredScreen({ profile, session, onReactivate }: ExpiredScreenProps) {
  const [copied, setCopied] = useState<'wave' | 'orange' | null>(null);
  const [checking, setChecking] = useState(false);

  const isExpired = profile.subscription_status === 'trial' &&
    new Date(profile.trial_ends_at).getTime() < Date.now();
  const isSuspended = profile.subscription_status === 'suspended';

  const title = isSuspended ? 'Compte suspendu' : 'Abonnement expiré';
  const subtitle = isSuspended
    ? 'Votre compte a été suspendu. Réglez votre abonnement pour reprendre accès.'
    : 'Votre essai gratuit de 14 jours est terminé. Réglez votre abonnement pour continuer.';

  const managerIdentifier = profile.phone || session.user.email || '';

  async function copyNumber(type: 'wave' | 'orange', number: string) {
    try {
      await navigator.clipboard.writeText(number);
      setCopied(type);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      // clipboard may be blocked; fallback select
    }
  }

  function sendProof() {
    const message =
      `Bonjour,\n\n` +
      `Je viens de régler mon abonnement SunuVilla (${formatFCFA(SUBSCRIPTION_PRICE)} / mois).\n\n` +
      `Mon compte : ${managerIdentifier}\n` +
      `Numéro utilisé pour le paiement : [indiquez votre numéro]\n\n` +
      `Merci de bien vouloir activer mon compte.`;
    const url = `https://wa.me/221${ADMIN_PHONE}?text=${encodeURIComponent(message)}`;
    window.open(url, '_blank');
  }

  async function checkActivation() {
    setChecking(true);
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('subscription_status, subscription_ends_at, trial_ends_at')
        .eq('id', session.user.id)
        .maybeSingle();

      if (error) throw error;

      if (data && (data.subscription_status === 'active')) {
        onReactivate();
      } else {
        // Still not active — show a gentle nudge
        alert('Votre compte n\'est pas encore activé. L\'administrateur activera votre compte dès réception de votre preuve de paiement.');
      }
    } catch {
      alert('Impossible de vérifier votre statut pour l\'instant. Veuillez réessayer plus tard.');
    } finally {
      setChecking(false);
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-900 to-slate-800 flex flex-col items-center justify-center px-6 py-10 animate-fade-in">
      <div className="w-full max-w-sm">
        {/* Lock icon */}
        <div className="flex flex-col items-center text-center mb-8">
          <div className="w-20 h-20 rounded-3xl bg-red-500/20 text-red-400 flex items-center justify-center mb-5 ring-1 ring-red-500/30">
            <Lock size={36} />
          </div>
          <h1 className="text-2xl font-bold text-white mb-2">{title}</h1>
          <p className="text-sm text-slate-400 leading-relaxed max-w-xs">{subtitle}</p>
        </div>

        {/* Price card */}
        <div className="rounded-3xl bg-white p-6 shadow-2xl animate-scale-in">
          <div className="text-center mb-6">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-700 bg-brand-50 px-3 py-1.5 rounded-full mb-3">
              <CalendarClock size={14} /> Abonnement mensuel
            </div>
            <p className="text-4xl font-bold text-slate-900">{formatFCFA(SUBSCRIPTION_PRICE)}</p>
            <p className="text-sm text-slate-400 mt-1">par mois, sans engagement</p>
          </div>

          {/* Payment numbers */}
          <div className="space-y-3 mb-5">
            <PaymentRow
              icon={<Wallet size={20} className="text-[#1BC1D7]" />}
              label="Wave"
              number={WAVE_NUMBER}
              copied={copied === 'wave'}
              onCopy={() => copyNumber('wave', WAVE_NUMBER)}
            />
            <PaymentRow
              icon={<Phone size={20} className="text-orange-500" />}
              label="Orange Money"
              number={ORANGE_MONEY_NUMBER}
              copied={copied === 'orange'}
              onCopy={() => copyNumber('orange', ORANGE_MONEY_NUMBER)}
            />
          </div>

          <div className="rounded-xl bg-slate-50 px-4 py-3 mb-5">
            <p className="text-xs text-slate-500 leading-relaxed text-center">
              Effectuez le paiement via Wave ou Orange Money, copiez le numéro ci-dessus,
              puis envoyez la preuve via WhatsApp pour activation.
            </p>
          </div>

          {/* WhatsApp proof button */}
          <button
            onClick={sendProof}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#25D366] text-white py-3.5 text-[15px] font-bold active:scale-[0.98] transition shadow-sm shadow-green-500/30 mb-3"
          >
            <MessageCircle size={20} /> J'ai payé — Envoyer la preuve sur WhatsApp
          </button>

          {/* Check activation */}
          <button
            onClick={checkActivation}
            disabled={checking}
            className="w-full rounded-xl border border-slate-200 text-slate-600 py-3 text-sm font-semibold hover:bg-slate-50 active:scale-[0.98] transition disabled:opacity-50"
          >
            {checking ? 'Vérification…' : 'Vérifier mon activation'}
          </button>
        </div>

        <p className="text-center text-xs text-slate-500 mt-6 leading-relaxed">
          SunuVilla — Gestion de villas & studios meublés au Sénégal
        </p>
      </div>
    </div>
  );
}

function PaymentRow({
  icon,
  label,
  number,
  copied,
  onCopy,
}: {
  icon: React.ReactNode;
  label: string;
  number: string;
  copied: boolean;
  onCopy: () => void;
}) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-slate-200 p-3.5">
      <div className="w-10 h-10 rounded-xl bg-slate-50 flex items-center justify-center shrink-0">
        {icon}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-xs text-slate-400 font-medium">{label}</p>
        <p className="text-sm font-bold text-slate-900 tracking-wide">{formatPhoneDisplay(number)}</p>
      </div>
      <button
        onClick={onCopy}
        className={`w-9 h-9 rounded-lg flex items-center justify-center transition active:scale-90 ${
          copied
            ? 'bg-emerald-500 text-white'
            : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
        }`}
      >
        {copied ? <Check size={16} /> : <Copy size={16} />}
      </button>
    </div>
  );
}
