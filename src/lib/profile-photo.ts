import { supabase } from '@/lib/supabase';
import { createUuid } from '@/lib/uuid';

const profilePhotoTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
const profilePhotoExtensions: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};
const maxProfilePhotoSize = 5 * 1024 * 1024;

export function validateProfilePhoto(file: File) {
  if (!profilePhotoTypes.has(file.type)) return 'Choisissez une image JPG, PNG ou WebP.';
  if (file.size > maxProfilePhotoSize) return 'La photo de profil ne doit pas dépasser 5 Mo.';
  return '';
}

export function getProfilePhotoUrl(path: string | null) {
  if (!supabase || !path) return '';
  return supabase.storage.from('profile-photos').getPublicUrl(path).data.publicUrl;
}

export async function uploadProfilePhoto(userId: string, file: File, previousPath?: string | null) {
  if (!supabase) throw new Error('Supabase n’est pas configuré.');
  const validationError = validateProfilePhoto(file);
  if (validationError) throw new Error(validationError);

  const path = `${userId}/${createUuid()}.${profilePhotoExtensions[file.type]}`;
  const { error: uploadError } = await supabase.storage
    .from('profile-photos')
    .upload(path, file, { cacheControl: '3600', contentType: file.type, upsert: false });
  if (uploadError) throw uploadError;

  const { error: profileError } = await supabase
    .from('profiles')
    .update({ avatar_path: path })
    .eq('id', userId)
    .select('id')
    .single();
  if (profileError) {
    const { error: cleanupError } = await supabase.storage.from('profile-photos').remove([path]);
    throw new Error(
      cleanupError
        ? `La photo n’a pas pu être associée au compte (${profileError.message}). Le fichier temporaire n’a pas pu être supprimé (${cleanupError.message}).`
        : `La photo n’a pas pu être associée au compte (${profileError.message}).`,
    );
  }

  if (previousPath && previousPath !== path) {
    const { error: cleanupError } = await supabase.storage.from('profile-photos').remove([previousPath]);
    if (cleanupError) {
      throw new Error(`La nouvelle photo est enregistrée, mais l’ancienne n’a pas pu être supprimée (${cleanupError.message}).`);
    }
  }

  return path;
}
