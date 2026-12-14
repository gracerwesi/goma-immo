import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useLocation } from 'wouter';
import type { AuthError } from '@supabase/supabase-js';
import { ArrowRight, Eye, EyeOff, House, ImagePlus } from 'lucide-react';
import { SiApple, SiGoogle } from 'react-icons/si';
import { useAuth } from '@/lib/auth-context';
import { uploadProfilePhoto, validateProfilePhoto } from '@/lib/profile-photo';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';

type AuthMode = 'sign-in' | 'sign-up';

function getErrorMessage(error: Error) {
  const message = error.message.toLowerCase();
  if (message.includes('invalid login credentials')) {
    return 'Adresse e-mail ou mot de passe incorrect.';
  }
  if (message.includes('user already registered')) {
    return 'Un compte utilise déjà cette adresse e-mail.';
  }
  return error.message;
}

export function AuthPage({ mode, redirectTo = '/' }: { mode: AuthMode; redirectTo?: string }) {
  const isSignUp = mode === 'sign-up';
  const isAdminLogin = !isSignUp && redirectTo === '/admin';
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [keepRegistrationOpen, setKeepRegistrationOpen] = useState(false);
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [pendingProvider, setPendingProvider] = useState<'google' | 'apple' | null>(null);

  useEffect(() => {
    if (user && !pending && !keepRegistrationOpen) setLocation(redirectTo);
  }, [user, pending, keepRegistrationOpen, redirectTo, setLocation]);

  useEffect(() => {
    if (!photo) {
      setPhotoPreview('');
      return;
    }
    const preview = URL.createObjectURL(photo);
    setPhotoPreview(preview);
    return () => URL.revokeObjectURL(preview);
  }, [photo]);

  const selectPhoto = (event: ChangeEvent<HTMLInputElement>) => {
    const selected = event.currentTarget.files?.[0] ?? null;
    setError('');
    if (selected) {
      const validationError = validateProfilePhoto(selected);
      if (validationError) {
        setPhoto(null);
        setError(validationError);
        event.currentTarget.value = '';
        return;
      }
    }
    setPhoto(selected);
  };

  const signInWithProvider = async (provider: 'google' | 'apple') => {
    setError('');
    setMessage('');
    if (!supabase) {
      setError('Configurez Supabase dans le fichier .env.local avant de continuer.');
      return;
    }

    setPending(true);
    setPendingProvider(provider);
    try {
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider,
        options: { redirectTo: new URL(redirectTo, window.location.origin).toString() },
      });
      if (oauthError) throw oauthError;
    } catch (oauthError) {
      setError(oauthError instanceof Error
        ? getErrorMessage(oauthError)
        : 'La connexion avec ce fournisseur a échoué. Veuillez réessayer.');
      setPending(false);
      setPendingProvider(null);
    }
  };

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
    const lastName = String(form.get('last_name') ?? '').trim();
    const postName = String(form.get('post_name') ?? '').trim();
    const phone = String(form.get('phone') ?? '').trim();
    const address = String(form.get('address') ?? '').trim();
    setPending(true);
    let accountCreated = false;

    try {
      if (isSignUp) {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: window.location.origin,
            data: { role, last_name: lastName, post_name: postName, phone, address },
          },
        });
        if (signUpError) throw signUpError;
        accountCreated = true;
        if (data.session) {
          if (photo) {
            if (!data.user) throw new Error('Le compte a été créé, mais la photo n’a pas pu être associée.');
            await uploadProfilePhoto(data.user.id, photo);
          }
          setLocation('/');
        } else {
          setMessage(
            photo
              ? 'Compte créé. Confirmez votre adresse e-mail, puis connectez-vous pour ajouter votre photo depuis « Mon profil ».'
              : 'Compte créé. Consultez votre boîte e-mail pour confirmer votre adresse.',
          );
        }
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
        if (signInError) throw signInError;
        setLocation(redirectTo);
      }
    } catch (submitError) {
      const errorMessage =
        typeof submitError === 'object' && submitError !== null && 'message' in submitError
          ? getErrorMessage(submitError as AuthError)
          : 'Une erreur est survenue. Veuillez réessayer.';
      setError(accountCreated
        ? `Compte créé, mais la photo n’a pas pu être enregistrée. ${errorMessage} Vous pourrez réessayer depuis « Mon profil ».`
        : errorMessage);
      if (accountCreated) setKeepRegistrationOpen(true);
    } finally {
      setPending(false);
    }
  };

  return (
    <main className="container-wide auth-page">
      <section className="form-panel auth-panel">
        <Link href="/" className="auth-brand" aria-label="Retour à l’accueil">
          <img className="brand-mark" src="/logo-goma-immo-mark.svg" alt="" />
          <span className="font-display text-[18px] font-extrabold tracking-[-.055em] text-black">goma<span className="text-[#c96d4b]">.</span>immo</span>
        </Link>
        <div className="eyebrow text-black">{isSignUp ? 'Rejoindre Goma Immo' : isAdminLogin ? 'Espace sécurisé' : 'Bon retour'}</div>
        <h1>{isSignUp ? 'Créer un compte' : isAdminLogin ? 'Connexion administrateur' : 'Se connecter'}</h1>
        <p className="auth-description">
          {isAdminLogin
            ? 'Connectez-vous avec le compte auquel le rôle administrateur a été attribué dans Supabase.'
            : isSignUp
            ? 'Créez un compte avec votre adresse e-mail, Google ou Apple.'
            : 'Connectez-vous avec votre adresse e-mail, Google ou Apple.'}
        </p>

        {!isSupabaseConfigured && (
          <div className="notice auth-config-notice" role="status">
            Pour activer l’authentification, créez un fichier <code>.env.local</code> à partir de <code>.env.example</code>, puis renseignez l’URL Supabase et la clé publishable/anon de votre projet.
          </div>
        )}

        {!isAdminLogin && (
          <div className="auth-social">
            <button
              className="auth-provider-button"
              type="button"
              disabled={pending || !isSupabaseConfigured}
              onClick={() => void signInWithProvider('google')}
            >
              <SiGoogle aria-hidden="true" size={18} />
              {pendingProvider === 'google' ? 'Redirection…' : 'Continuer avec Google'}
            </button>
            <button
              className="auth-provider-button"
              type="button"
              disabled={pending || !isSupabaseConfigured}
              onClick={() => void signInWithProvider('apple')}
            >
              <SiApple aria-hidden="true" size={20} />
              {pendingProvider === 'apple' ? 'Redirection…' : 'Continuer avec Apple'}
            </button>
            <div className="auth-divider"><span>ou avec votre adresse e-mail</span></div>
          </div>
        )}

        <form className="auth-form" onSubmit={submit}>
          {isSignUp && (
            <>
              <div className="field">
                <label htmlFor="auth-role">Type de compte</label>
                <select id="auth-role" className="field-select" name="role" defaultValue="client">
                  <option value="client">Client</option>
                  <option value="commissioner">Commissionnaire</option>
                </select>
              </div>
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="auth-last-name">Nom</label>
                  <input id="auth-last-name" className="field-input" name="last_name" autoComplete="family-name" required maxLength={100} />
                </div>
                <div className="field">
                  <label htmlFor="auth-post-name">Post-nom</label>
                  <input id="auth-post-name" className="field-input" name="post_name" required maxLength={100} />
                </div>
                <div className="field">
                  <label htmlFor="auth-phone">Numéro de téléphone</label>
                  <input id="auth-phone" className="field-input" name="phone" type="tel" autoComplete="tel" required minLength={7} maxLength={30} placeholder="+243…" />
                </div>
                <div className="field">
                  <label htmlFor="auth-address">Adresse</label>
                  <input id="auth-address" className="field-input" name="address" autoComplete="street-address" required maxLength={250} />
                </div>
              </div>
              <div className="field">
                <label htmlFor="auth-photo">Photo de profil (facultative)</label>
                <label className="profile-photo-picker" htmlFor="auth-photo">
                  {photoPreview
                    ? <img className="profile-photo-preview" src={photoPreview} alt="Aperçu de la photo de profil" />
                    : <span className="profile-photo-placeholder"><ImagePlus size={20} /></span>}
                  <span>{photo ? photo.name : 'Choisir une photo'}</span>
                </label>
                <input id="auth-photo" className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" onChange={selectPhoto} />
                <small>JPG, PNG ou WebP · 5 Mo maximum.</small>
              </div>
            </>
          )}
          <div className="field">
            <label htmlFor="auth-email">Adresse e-mail</label>
            <input id="auth-email" className="field-input" type="email" name="email" autoComplete="email" required />
          </div>
          <div className="field">
            <label htmlFor="auth-password">Mot de passe</label>
            <div className="password-input-wrap">
              <input
                id="auth-password"
                className="field-input"
                type={showPassword ? 'text' : 'password'}
                name="password"
                autoComplete={isSignUp ? 'new-password' : 'current-password'}
                minLength={8}
                required
              />
              <button
                className="password-toggle"
                type="button"
                aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                aria-controls="auth-password"
                aria-pressed={showPassword}
                onClick={() => setShowPassword((visible) => !visible)}
              >
                {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
            {isSignUp && <small>8 caractères minimum.</small>}
          </div>
          {!isSignUp && <Link className="auth-forgot-link" href="/mot-de-passe-oublie">Mot de passe oublié ?</Link>}
          {error && <p className="error-message" role="alert">{error}</p>}
          {message && <p className="success-box" role="status">{message}</p>}
          <button className="btn btn-primary auth-submit" type="submit" disabled={pending || !isSupabaseConfigured}>
            {pending ? 'Patientez…' : isSignUp ? 'Créer mon compte' : 'Connexion'}
            {!pending && <ArrowRight size={15} />}
          </button>
        </form>

        {isAdminLogin ? (
          <p className="auth-switch">Le rôle administrateur doit être attribué depuis Supabase.</p>
        ) : (
          <p className="auth-switch">
            {isSignUp ? 'Vous avez déjà un compte ?' : 'Vous n’avez pas encore de compte ?'}{' '}
            <Link href={isSignUp ? '/connexion' : '/inscription'}>
              {isSignUp ? 'Se connecter' : 'Créer un compte'}
            </Link>
          </p>
        )}
      </section>
    </main>
  );
}

export function PasswordRecoveryPage() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setMessage('');
    if (!supabase) {
      setError('Configurez Supabase dans le fichier .env.local avant de continuer.');
      return;
    }

    const email = String(new FormData(event.currentTarget).get('email')).trim();
    setPending(true);
    try {
      const { error: recoveryError } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: new URL('/reinitialiser-mot-de-passe', window.location.origin).toString(),
      });
      if (recoveryError) throw recoveryError;
      setMessage('Si un compte est associé à cette adresse, un lien de réinitialisation va vous être envoyé. Vérifiez aussi vos courriers indésirables.');
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'La demande a échoué. Veuillez réessayer.');
    } finally {
      setPending(false);
    }
  };

  return (
    <main className="container-wide auth-page">
      <section className="form-panel auth-panel">
        <Link href="/" className="auth-brand" aria-label="Retour à l’accueil">
          <img className="brand-mark" src="/logo-goma-immo-mark.svg" alt="" />
          <span className="font-display text-[18px] font-extrabold tracking-[-.055em] text-black">goma<span className="text-[#c96d4b]">.</span>immo</span>
        </Link>
        <div className="eyebrow text-black">Récupération du compte</div>
        <h1>Mot de passe oublié ?</h1>
        <p className="auth-description">Saisissez l’adresse e-mail de votre compte. Nous vous enverrons un lien sécurisé pour choisir un nouveau mot de passe.</p>
        {!isSupabaseConfigured && (
          <div className="notice auth-config-notice" role="status">
            Pour activer la récupération, configurez l’URL Supabase et la clé publishable/anon dans le fichier <code>.env.local</code>.
          </div>
        )}
        <form className="auth-form" onSubmit={submit}>
          <div className="field">
            <label htmlFor="recovery-email">Adresse e-mail</label>
            <input id="recovery-email" className="field-input" type="email" name="email" autoComplete="email" required />
          </div>
          {error && <p className="error-message" role="alert">{error}</p>}
          {message && <p className="success-box" role="status">{message}</p>}
          <button className="btn btn-primary auth-submit" type="submit" disabled={pending || !isSupabaseConfigured}>
            {pending ? 'Envoi…' : 'Envoyer le lien de réinitialisation'}
            {!pending && <ArrowRight size={15} />}
          </button>
        </form>
        <p className="auth-switch"><Link href="/connexion">Retour à la connexion</Link></p>
      </section>
    </main>
  );
}

export function PasswordResetPage() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setMessage('');
    if (!supabase) {
      setError('Configurez Supabase dans le fichier .env.local avant de continuer.');
      return;
    }

    const form = new FormData(event.currentTarget);
    const password = String(form.get('password'));
    const confirmation = String(form.get('password_confirmation'));
    if (password !== confirmation) {
      setError('Les deux mots de passe ne correspondent pas.');
      return;
    }

    setPending(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      setMessage('Votre mot de passe a été modifié. Vous pouvez maintenant accéder à votre compte.');
    } catch (updateError) {
      setError(updateError instanceof Error
        ? updateError.message
        : 'Le lien est invalide ou expiré. Demandez un nouveau lien de réinitialisation.');
    } finally {
      setPending(false);
    }
  };

  return (
    <main className="container-wide auth-page">
      <section className="form-panel auth-panel">
        <Link href="/" className="auth-brand" aria-label="Retour à l’accueil">
          <img className="brand-mark" src="/logo-goma-immo-mark.svg" alt="" />
          <span className="font-display text-[18px] font-extrabold tracking-[-.055em] text-black">goma<span className="text-[#c96d4b]">.</span>immo</span>
        </Link>
        <div className="eyebrow text-black">Sécuriser votre compte</div>
        <h1>Créer un nouveau mot de passe</h1>
        <p className="auth-description">Choisissez un nouveau mot de passe d’au moins 8 caractères.</p>
        <form className="auth-form" onSubmit={submit}>
          <div className="field">
            <label htmlFor="new-password">Nouveau mot de passe</label>
            <input id="new-password" className="field-input" type="password" name="password" autoComplete="new-password" minLength={8} required />
          </div>
          <div className="field">
            <label htmlFor="new-password-confirmation">Confirmer le mot de passe</label>
            <input id="new-password-confirmation" className="field-input" type="password" name="password_confirmation" autoComplete="new-password" minLength={8} required />
          </div>
          {error && <p className="error-message" role="alert">{error}</p>}
          {message && <p className="success-box" role="status">{message}</p>}
          <button className="btn btn-primary auth-submit" type="submit" disabled={pending || !isSupabaseConfigured}>
            {pending ? 'Enregistrement…' : 'Enregistrer le nouveau mot de passe'}
            {!pending && <ArrowRight size={15} />}
          </button>
        </form>
        <p className="auth-switch"><Link href="/connexion">Retour à la connexion</Link></p>
      </section>
    </main>
  );
}
