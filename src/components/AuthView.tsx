import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Eye, EyeOff, Loader2, Mail, ShieldCheck } from 'lucide-react';
import { useLifeTrader } from '../context/LifeTraderContext';
import { PWAInstallButton } from './PWAInstallButton';
import { BrandLogo } from './BrandLogo';

type Mode = 'signin' | 'signup' | 'reset';

const inputCls =
  'w-full h-12 px-4 rounded-xl bg-black/40 border border-white/10 text-sm text-white placeholder-[#878787] focus:outline-none focus:border-white/40';

const GoogleIcon = () => (
  <svg viewBox="0 0 24 24" className="w-4 h-4" aria-hidden="true">
    <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5a5.5 5.5 0 0 1-2.4 3.6v3h3.9c2.2-2.1 3.5-5.1 3.5-8.7z" />
    <path fill="#34A853" d="M12 24c3.2 0 6-1.1 7.9-2.9l-3.9-3c-1.1.7-2.4 1.2-4 1.2-3.1 0-5.7-2.1-6.6-4.9h-4v3.1A12 12 0 0 0 12 24z" />
    <path fill="#FBBC05" d="M5.4 14.4a7.2 7.2 0 0 1 0-4.7V6.6h-4a12 12 0 0 0 0 10.9l4-3.1z" />
    <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.4 6.6l4 3.1C6.3 6.9 8.9 4.8 12 4.8z" />
  </svg>
);

/** Écran affiché après la création d'un compte e-mail, tant que l'adresse n'est pas confirmée. */
const VerifyEmailScreen: React.FC = () => {
  const { pendingVerificationEmail, resendVerificationEmail, checkEmailVerified, signOut, authError } = useLifeTrader();
  const [busy, setBusy] = useState<'check' | 'resend' | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const check = async () => {
    setBusy('check');
    setInfo(null);
    try {
      const ok = await checkEmailVerified();
      if (!ok) setInfo('Pas encore confirmé. Clique sur le lien reçu par e-mail, puis réessaie.');
    } finally {
      setBusy(null);
    }
  };

  const resend = async () => {
    setBusy('resend');
    setInfo(null);
    try {
      await resendVerificationEmail();
      setInfo('E-mail renvoyé. Pense à regarder dans les spams.');
    } catch {
      // message affiché via authError
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="w-12 h-12 rounded-2xl glass flex items-center justify-center">
        <Mail className="w-5 h-5 text-white" />
      </div>
      <div className="space-y-2">
        <h1 className="font-display text-3xl font-bold tracking-tight text-white">Confirme ton e-mail</h1>
        <p className="text-sm text-[#a1a1a1] leading-relaxed">
          On a envoyé un lien de confirmation à <span className="text-white font-medium">{pendingVerificationEmail}</span>.
          Clique dessus (regarde aussi dans les spams), puis reviens ici.
        </p>
      </div>
      {(authError || info) && (
        <div className="rounded-xl bg-white/[0.06] border border-white/15 px-4 py-3 text-sm text-white">
          {authError || info}
        </div>
      )}
      <div className="space-y-2.5">
        <button
          type="button"
          onClick={check}
          disabled={busy !== null}
          className="w-full min-h-[52px] rounded-xl bg-white text-black font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-60"
        >
          {busy === 'check' ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
          J’ai confirmé mon e-mail
        </button>
        <button
          type="button"
          onClick={resend}
          disabled={busy !== null}
          className="w-full min-h-[48px] rounded-xl glass text-sm font-semibold text-white disabled:opacity-60"
        >
          {busy === 'resend' ? 'Envoi…' : 'Renvoyer l’e-mail'}
        </button>
        <button
          type="button"
          onClick={() => signOut()}
          className="w-full min-h-[40px] text-xs text-[#878787] hover:text-white"
        >
          Utiliser un autre compte
        </button>
      </div>
    </div>
  );
};

export const AuthView: React.FC = () => {
  const {
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    resetPassword,
    authError,
    clearAuthError,
    pendingVerificationEmail,
  } = useLifeTrader();

  const [mode, setMode] = useState<Mode>('signup');
  const [firstName, setFirstName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const switchMode = (next: Mode) => {
    setMode(next);
    setLocalError(null);
    setInfo(null);
    clearAuthError();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setLocalError(null);
    setInfo(null);
    if (mode !== 'reset' && password.length < 8) {
      setLocalError('Le mot de passe doit faire au moins 8 caractères.');
      return;
    }
    setBusy(true);
    try {
      if (mode === 'signup') await signUpWithEmail(firstName, email, password);
      else if (mode === 'signin') await signInWithEmail(email, password);
      else {
        await resetPassword(email);
        setInfo('Si un compte existe avec cet e-mail, tu vas recevoir un lien pour choisir un nouveau mot de passe.');
      }
    } catch {
      // message affiché via authError
    } finally {
      setBusy(false);
    }
  };

  const error = localError || authError;

  return (
    <div className="min-h-[100dvh] text-white pt-safe pb-safe">
      <div className="min-h-[100dvh] flex flex-col justify-between px-6 py-8 max-w-md mx-auto">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <BrandLogo size={26} />
            <span className="font-display text-xl font-bold tracking-tight text-white">Sport Tracker</span>
          </div>
          <PWAInstallButton compact />
        </div>

        <main className="my-auto py-10">
          {pendingVerificationEmail ? (
            <VerifyEmailScreen />
          ) : (
            <div className="space-y-7">
              <div className="space-y-3">
                <h1 className="font-display text-4xl font-bold tracking-tight text-white leading-[1.08] text-balance">
                  {mode === 'reset' ? 'Mot de passe oublié' : 'Discipline mesurée. Chaque jour.'}
                </h1>
                <p className="text-sm text-[#a1a1a1] leading-relaxed">
                  {mode === 'reset'
                    ? 'Saisis ton e-mail : on t’envoie un lien pour choisir un nouveau mot de passe.'
                    : 'Coach IA multi-sport, séances adaptables, nutrition et progression. Gratuit, ton compte en 30 secondes.'}
                </p>
              </div>

              {mode !== 'reset' && (
                <>
                  <button
                    type="button"
                    onClick={signInWithGoogle}
                    className="w-full min-h-[52px] rounded-xl bg-white text-black font-semibold text-sm flex items-center justify-center gap-2.5 active:scale-[0.98] transition-transform"
                  >
                    <GoogleIcon />
                    <span>Continuer avec Google</span>
                  </button>

                  <div className="flex items-center gap-3 text-[11px] text-[#878787]">
                    <div className="h-px flex-1 bg-white/10" />
                    ou avec ton e-mail
                    <div className="h-px flex-1 bg-white/10" />
                  </div>

                  <div className="grid grid-cols-2 p-1 rounded-xl glass">
                    {(
                      [
                        { id: 'signup', label: 'Créer un compte' },
                        { id: 'signin', label: 'Se connecter' },
                      ] as const
                    ).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => switchMode(t.id)}
                        className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors ${
                          mode === t.id ? 'bg-[#2e2e2e] text-white' : 'text-[#878787] hover:text-white'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </>
              )}

              <form onSubmit={handleSubmit} className="space-y-3">
                {mode === 'signup' && (
                  <input
                    type="text"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="Prénom"
                    autoComplete="given-name"
                    maxLength={60}
                    className={inputCls}
                  />
                )}
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="E-mail"
                  autoComplete="email"
                  required
                  className={inputCls}
                />
                {mode !== 'reset' && (
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={mode === 'signup' ? 'Mot de passe (8 caractères min.)' : 'Mot de passe'}
                      autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                      required
                      minLength={8}
                      className={`${inputCls} pr-12`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                      className="absolute right-1 top-1 h-10 w-10 flex items-center justify-center text-[#878787] hover:text-white"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                )}

                {(error || info) && (
                  <div className="rounded-xl bg-white/[0.06] border border-white/15 px-4 py-3 text-sm text-white">
                    {error || info}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full min-h-[52px] rounded-xl glass-strong text-white font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-60 border border-white/15"
                >
                  {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                  {mode === 'signup' ? 'Créer mon compte' : mode === 'signin' ? 'Se connecter' : 'Envoyer le lien'}
                  {!busy && <ArrowRight className="w-4 h-4" />}
                </button>
              </form>

              <div className="flex items-center justify-between text-xs">
                {mode === 'reset' ? (
                  <button
                    type="button"
                    onClick={() => switchMode('signin')}
                    className="flex items-center gap-1.5 text-[#a1a1a1] hover:text-white"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" /> Retour à la connexion
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => switchMode('reset')}
                    className="text-[#a1a1a1] hover:text-white underline underline-offset-4"
                  >
                    Mot de passe oublié ?
                  </button>
                )}
                <span className="flex items-center gap-1.5 text-[#878787]">
                  <ShieldCheck className="w-3.5 h-3.5" /> Données privées
                </span>
              </div>
            </div>
          )}
        </main>

        <footer className="text-xs text-[#878787] flex items-center justify-between">
          <span>Sport Tracker</span>
          <span>Gratuit · PWA</span>
        </footer>
      </div>
    </div>
  );
};
