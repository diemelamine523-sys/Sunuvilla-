import { useState } from 'react';
import { Home, Lock, Mail, Phone, Eye, EyeOff } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { Button, TextInput } from '@/components/ui';
import { getDeviceId, getDeviceName } from '@/lib/device';
import { ADMIN_PHONE } from '@/lib/config';

export function AuthScreen({ onAuthed }: { onAuthed?: () => void }) {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [passeTemps, setPasseTemps] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const isPhone = /^\+?\d[\d\s\-().]{4,}$/.test(identifier.trim());

  async function registerDevice(userId: string) {
    try {
      await supabase.from('authorized_devices').insert({
        user_id: userId,
        device_id: getDeviceId(),
        device_name: getDeviceName(),
        is_primary: true,
      });
    } catch {
      // Policy blocks insert if another device exists — handled by device screen
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (mode === 'signup' && passeTemps === null) {
      setError('Veuillez répondre à la question sur les passe-temps.');
      return;
    }
    setError('');
    setLoading(true);

    const email = isPhone
      ? `${identifier.replace(/\D/g, '')}@sunuvilla.sn`
      : identifier.trim();

    try {
      if (mode === 'signup') {
        const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
          email,
          password,
        });
        if (signUpError) throw signUpError;

        if (signUpData.user) {
          await supabase.from('profiles').update({ passe_temps: passeTemps === true }).eq('id', signUpData.user.id);
          await registerDevice(signUpData.user.id);
        }

        const { error: signInError } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (signInError) throw signInError;
      } else {
        const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (signInError) {
          throw new Error(
            signInError.message.includes('Invalid login')
              ? 'Email/téléphone ou mot de passe incorrect.'
              : 'Connexion impossible. Vérifiez vos informations.',
          );
        }
        if (signInData.user) {
          await registerDevice(signInData.user.id);
        }
      }
      onAuthed?.();
    } catch (err) {
      setError(
        err instanceof Error && err.message.length < 120
          ? err.message
          : 'Une erreur est survenue. Veuillez réessayer.',
      );
    } finally {
      setLoading(false);
    }
  }

  const isPatronPhone = isPhone && identifier.replace(/\D/g, '') === ADMIN_PHONE;

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-b from-brand-800 via-brand-700 to-brand-900">
      <div className="relative px-6 pt-14 pb-8 text-center text-white">
        <div className="absolute top-6 left-1/2 -translate-x-1/2 w-40 h-40 bg-brand-500/20 rounded-full blur-3xl" />
        <div className="relative">
          <div className="inline-flex w-16 h-16 rounded-2xl bg-white/15 backdrop-blur items-center justify-center mb-4 ring-1 ring-white/20">
            <Home size={32} className="text-white" />
          </div>
          <h1 className="text-3xl font-bold tracking-tight">SunuVilla</h1>
          <p className="text-brand-100 text-sm mt-2 max-w-xs mx-auto">
            Gérez vos villas, studios et auberges au Sénégal, simplement.
          </p>
        </div>
      </div>

      <div className="flex-1 bg-sand-50 rounded-t-[2rem] px-6 pt-7 pb-8 animate-slide-up">
        <div className="max-w-sm mx-auto">
          <div className="flex bg-slate-100 rounded-xl p-1 mb-6">
            <button
              type="button"
              onClick={() => { setMode('login'); setError(''); }}
              className={`flex-1 py-2.5 rounded-lg text-sm font-semibold transition ${
                mode === 'login' ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-500'
              }`}
            >
              Connexion
            </button>
            <button
              type="button"
              onClick={() => { setMode('signup'); setError(''); }}
              className={`flex-1 py-2.5 rounded-lg text-sm font-semibold transition ${
                mode === 'signup' ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-500'
              }`}
            >
              Créer un compte
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <span className="block text-sm font-semibold text-slate-700 mb-1.5">
                Email ou numéro de téléphone
              </span>
              <TextInput
                type="text"
                inputMode={isPhone ? 'tel' : 'email'}
                placeholder="ex: 77 123 45 67 ou vous@email.com"
                icon={isPhone ? <Phone size={18} /> : <Mail size={18} />}
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                required
                autoComplete="username"
              />
            </div>

            <div>
              <span className="block text-sm font-semibold text-slate-700 mb-1.5">
                Mot de passe
              </span>
              <div className="relative">
                <TextInput
                  type={showPassword ? 'text' : 'password'}
                  placeholder="••••••••"
                  icon={<Lock size={18} />}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={6}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  className="pr-11"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            {mode === 'signup' && (
              <div className="rounded-xl bg-brand-50 border border-brand-100 px-4 py-3.5 animate-fade-in">
                <p className="text-sm font-semibold text-slate-700 mb-2.5">
                  Faites-vous aussi des passe-temps dans votre établissement ?
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setPasseTemps(true)}
                    className={`flex-1 py-2.5 rounded-lg text-sm font-bold transition active:scale-[0.98] ${
                      passeTemps === true
                        ? 'bg-brand-700 text-white'
                        : 'bg-white text-slate-600 border border-slate-200'
                    }`}
                  >
                    Oui
                  </button>
                  <button
                    type="button"
                    onClick={() => setPasseTemps(false)}
                    className={`flex-1 py-2.5 rounded-lg text-sm font-bold transition active:scale-[0.98] ${
                      passeTemps === false
                        ? 'bg-brand-700 text-white'
                        : 'bg-white text-slate-600 border border-slate-200'
                    }`}
                  >
                    Non
                  </button>
                </div>
              </div>
            )}

            {error && (
              <div className="rounded-xl bg-red-50 border border-red-100 px-4 py-3 text-sm text-red-600 animate-fade-in">
                {error}
              </div>
            )}

            <Button type="submit" disabled={loading} className="mt-2">
              {loading
                ? 'Veuillez patienter…'
                : mode === 'login'
                  ? 'Se connecter'
                  : 'Créer mon compte'}
            </Button>
          </form>

          <p className="text-center text-xs text-slate-400 mt-6 leading-relaxed">
            {mode === 'signup'
              ? 'Essai gratuit de 14 jours — sans engagement.'
              : 'Pas encore de compte ? Sélectionnez « Créer un compte » ci-dessus.'}
          </p>
        </div>
      </div>
    </div>
  );
}
