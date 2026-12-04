import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link } from 'wouter';
import { ArrowRight, ImagePlus } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { getProfilePhotoUrl, uploadProfilePhoto, validateProfilePhoto } from '@/lib/profile-photo';
import { supabase } from '@/lib/supabase';

interface Profile {
  last_name: string;
  post_name: string;
  phone: string;
  address: string;
  avatar_path: string | null;
}

export function ProfilePage() {
  const { user, loading } = useAuth();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState('');

  useEffect(() => {
    if (!user || !supabase) {
      setLoadingProfile(false);
      return;
    }

    let active = true;
    setLoadingProfile(true);
    void supabase
      .from('profiles')
      .select('last_name, post_name, phone, address, avatar_path')
      .eq('id', user.id)
      .single()
      .then(({ data, error: profileError }) => {
        if (!active) return;
        if (profileError) setError(`Impossible de charger votre profil. ${profileError.message}`);
        else setProfile(data);
        setLoadingProfile(false);
      });

    return () => { active = false; };
  }, [user]);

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
    setMessage('');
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

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user || !supabase) return;

    setError('');
    setMessage('');
    setSaving(true);
    const form = new FormData(event.currentTarget);
    const updatedProfile = {
      last_name: String(form.get('last_name')).trim(),
      post_name: String(form.get('post_name')).trim(),
      phone: String(form.get('phone')).trim(),
      address: String(form.get('address')).trim(),
    };

    try {
      const { error: updateError } = await supabase
        .from('profiles')
        .update(updatedProfile)
        .eq('id', user.id)
        .select('id')
        .single();
      if (updateError) throw updateError;

      let avatarPath = profile?.avatar_path ?? null;
      if (photo) avatarPath = await uploadProfilePhoto(user.id, photo, avatarPath);
      setProfile({ ...updatedProfile, avatar_path: avatarPath });
      setPhoto(null);
      setMessage('Votre profil a été mis à jour.');
    } catch (saveError) {
      console.error('La mise à jour du profil a échoué.', saveError);
      setError(`La mise à jour du profil a échoué. ${saveError instanceof Error ? saveError.message : 'Veuillez réessayer.'}`);
    } finally {
      setSaving(false);
    }
  };

  if (loading || loadingProfile) {
    return <main className="container-wide auth-page"><p className="loading-row">Chargement du profil…</p></main>;
  }

  if (!user || !supabase) {
    return (
      <main className="container-wide auth-page">
        <section className="form-panel auth-panel">
          <h1>Connectez-vous</h1>
          <p className="auth-description">Connectez-vous pour consulter et modifier votre profil.</p>
          <Link href="/connexion" className="btn btn-primary">Se connecter <ArrowRight size={15} /></Link>
        </section>
      </main>
    );
  }

  if (!profile) {
    return (
      <main className="container-wide auth-page">
        <section className="form-panel auth-panel">
          <h1>Profil indisponible</h1>
          <p className="error-message" role="alert">{error || 'Les informations du profil n’ont pas pu être chargées.'}</p>
        </section>
      </main>
    );
  }

  return (
    <main className="container-wide auth-page">
      <section className="form-panel auth-panel">
        <div className="eyebrow">Espace membre</div>
        <h1>Mon profil</h1>
        <p className="auth-description">Gérez vos coordonnées et votre photo de profil.</p>
        <form className="auth-form" onSubmit={submit}>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="profile-last-name">Nom</label>
              <input id="profile-last-name" className="field-input" name="last_name" required maxLength={100} defaultValue={profile.last_name} />
            </div>
            <div className="field">
              <label htmlFor="profile-post-name">Post-nom</label>
              <input id="profile-post-name" className="field-input" name="post_name" required maxLength={100} defaultValue={profile.post_name} />
            </div>
            <div className="field">
              <label htmlFor="profile-phone">Numéro de téléphone</label>
              <input id="profile-phone" className="field-input" name="phone" type="tel" required minLength={7} maxLength={30} defaultValue={profile.phone} />
            </div>
            <div className="field">
              <label htmlFor="profile-address">Adresse</label>
              <input id="profile-address" className="field-input" name="address" required maxLength={250} defaultValue={profile.address} />
            </div>
          </div>
          <div className="field">
            <label htmlFor="profile-photo">Photo de profil</label>
            <label className="profile-photo-picker" htmlFor="profile-photo">
              {photoPreview || profile.avatar_path
                ? <img className="profile-photo-preview" src={photoPreview || getProfilePhotoUrl(profile.avatar_path)} alt="Aperçu de la photo de profil" />
                : <span className="profile-photo-placeholder"><ImagePlus size={20} /></span>}
              <span>{photo ? photo.name : profile.avatar_path ? 'Remplacer la photo' : 'Choisir une photo'}</span>
            </label>
            <input id="profile-photo" className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" onChange={selectPhoto} />
            <small>JPG, PNG ou WebP · 5 Mo maximum.</small>
          </div>
          {error && <p className="error-message" role="alert">{error}</p>}
          {message && <p className="success-box" role="status">{message}</p>}
          <button className="btn btn-primary auth-submit" type="submit" disabled={saving}>
            {saving ? 'Enregistrement…' : 'Enregistrer mon profil'} {!saving && <ArrowRight size={15} />}
          </button>
        </form>
      </section>
    </main>
  );
}
