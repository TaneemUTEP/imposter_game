import { supabase } from './supabaseClient';
import { callRpc } from './rpc';
import { reportClientFailure } from './telemetry';

/** Read the signed-in user's profile and aggregate game statistics. */
export async function getMyProfile() {
  return callRpc('get_my_profile');
}

/** Save the current user's display name through the owner-checked RPC. */
/** @param {string} displayName */
export async function updateMyProfile(displayName) {
  return callRpc('update_my_profile', { p_name: displayName.trim() });
}

/** Get a short-lived URL for an avatar stored in the private bucket. */
/** @param {string} path */
export async function getProfileAvatarUrl(path) {
  if (!supabase) throw new Error('BACKEND_NOT_CONFIGURED');
  const { data, error } = await supabase.storage.from('avatars').createSignedUrl(path, 3600);
  if (error) {
    reportClientFailure('avatar_sign_url', error);
    throw error;
  }
  return data.signedUrl;
}

/** Upload the current user's avatar and save its private storage path. */
/** @param {Blob} blob */
export async function uploadProfileAvatar(blob) {
  if (!supabase) throw new Error('BACKEND_NOT_CONFIGURED');
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError) throw userError;
  if (!user) throw new Error('AUTH_REQUIRED');
  const path = `${user.id}/avatar.jpg`;
  const { error: uploadError } = await supabase.storage
    .from('avatars')
    .upload(path, blob, { contentType: 'image/jpeg', upsert: true });
  if (uploadError) {
    reportClientFailure('avatar_upload', uploadError);
    throw uploadError;
  }
  const { error: profileError } = await supabase.from('profiles')
    .update({ avatar_path: path })
    .eq('id', user.id);
  if (profileError) {
    reportClientFailure('avatar_path_update', profileError);
    throw profileError;
  }
  return path;
}

/** Request account deletion through the database's existing account RPC. */
export async function deleteMyAccount() {
  return callRpc('delete_my_account');
}
