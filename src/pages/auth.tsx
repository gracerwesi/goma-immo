import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation } from 'wouter';
import type { AuthError } from '@supabase/supabase-js';
import { ArrowRight, House } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';

type AuthMode = 'sign-in' | 'sign-up';

function getErrorMessage(error: AuthError) {
  const message = error.message.toLowerCase();
  if (message.includes('invalid login credentials')) {
    return 'Adresse e-mail ou mot de passe incorrect.';
  }
  if (message.includes('user already registered')) {
    return 'Un compte utilise déjà cette adresse e-mail.';
  }
  return error.message;
}

export function AuthPage({ mode }: { mode: AuthMode }) {
  const isSignUp = mode === 'sign-up';
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (user) setLocation('/');
  }, [user, setLocation]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setMessage('');
    if (!supabase) {
      setError('Configurez Supabase dans le fichier .env.local avant de continuer.');
      return;
    }

    const form = new FormData(event.currentTarget);
    const email = String(form.get('email')).trim();
    const password = String(form.get('password'));
    const role = form.get('role') === 'commissioner' ? 'commissioner' : 'client';
    setPending(true);

    try {
      if (isSignUp) {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: window.location.origin,
            data: { role },
          },
        });
        if (signUpError) throw signUpError;
        if (data.session) {
          setLocation('/');
        } else {
          setMessage('Compte créé. Consultez votre boîte e-mail pour confirmer votre adresse.');
        }
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
        if (signInError) throw signInError;
        setLocation('/');
      }
    } catch (submitError) {
      setError(
        typeof submitError === 'object' && submitError !== null && 'message' in submitError
          ? getErrorMessage(submitError as AuthError)
          : 'Une erreur est survenue. Veuillez réessayer.',
      );
    } finally {
      setPending(false);
    }
  };

  return (
    <main className="container-wide auth-page">
      <section className="form-panel auth-panel">
        <Link href="/" className="auth-brand" aria-label="Retour à l’accueil">
          <span className="brand-mark"><House size={19} strokeWidth={1.8} /></span>
          <span className="font-display text-[18px] font-extrabold tracking-[-.055em] text-black">goma<span className="text-[#c96d4b]">.</span>immo</span>
        </Link>
        <div className="eyebrow text-black">{isSignUp ? 'Rejoindre Goma Immo' : 'Bon retour'}</div>
        <h1>{isSignUp ? 'Créer un compte' : 'Se connecter'}</h1>
        <p className="auth-description">
          {isSignUp
            ? 'Créez un compte avec votre adresse e-mail pour rejoindre la plateforme.'
            : 'Connectez-vous avec l’adresse e-mail et le mot de passe de votre compte.'}
        </p>

        {!isSupabaseConfigured && (
          <div className="notice auth-config-notice" role="status">
            Pour activer l’authentification, créez un fichier <code>.env.local</code> à partir de <code>.env.example</code>, puis renseignez l’URL Supabase et la clé publishable/anon de votre projet.
          </div>
        )}

        <form className="auth-form" onSubmit={submit}>
          {isSignUp && (
            <div className="field">
              <label htmlFor="auth-role">Type de compte</label>
              <select id="auth-role" className="field-select" name="role" defaultValue="client">
                <option value="client">Client</option>
                <option value="commissioner">Commissionnaire</option>
              </select>
            </div>
          )}
          <div className="field">
            <label htmlFor="auth-email">Adresse e-mail</label>
            <input id="auth-email" className="field-input" type="email" name="email" autoComplete="email" required />
          </div>
          <div className="field">
            <label htmlFor="auth-password">Mot de passe</label>
            <input
              id="auth-password"
              className="field-input"
              type="password"
              name="password"
              autoComplete={isSignUp ? 'new-password' : 'current-password'}
              minLength={8}
              required
            />
            {isSignUp && <small>8 caractères minimum.</small>}
          </div>
          {error && <p className="error-message" role="alert">{error}</p>}
          {message && <p className="success-box" role="status">{message}</p>}
          <button className="btn btn-primary auth-submit" type="submit" disabled={pending || !isSupabaseConfigured}>
            {pending ? 'Patientez…' : isSignUp ? 'Créer mon compte' : 'Connexion'}
            {!pending && <ArrowRight size={15} />}
          </button>
        </form>

        <p className="auth-switch">
          {isSignUp ? 'Vous avez déjà un compte ?' : 'Vous n’avez pas encore de compte ?'}{' '}
          <Link href={isSignUp ? '/connexion' : '/inscription'}>
            {isSignUp ? 'Se connecter' : 'Créer un compte'}
          </Link>
        </p>
      </section>
    </main>
  );
}
