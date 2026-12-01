import { supabase } from './supabaseClient';

/** Create an email identity; Supabase may return without a session until email confirmation. */
/** Register an email identity and attach its display name to Auth metadata. */
export async function createEmailAccount(email, password, displayName) {
  if (!supabase) throw new Error('BACKEND_NOT_CONFIGURED');
  const emailRedirectTo = typeof window !== 'undefined' ? window.location.origin : undefined;
  const { data, error } = await supabase.auth.signUp({
    email: email.trim(), password,
    options: { data: { display_name: displayName.trim() }, emailRedirectTo },
  });
  if (error) throw error;
  return data;
}

/** Sign into an existing email account. */
/** Authenticate an existing account with email and password. */
export async function signInWithEmail(email, password) {
  if (!supabase) throw new Error('BACKEND_NOT_CONFIGURED');
  const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw error;
  return data;
}

/** Send a Supabase password recovery email back to this web app. */
/** Send a password-reset link back to the current web origin. */
export async function requestPasswordReset(email) {
  if (!supabase) throw new Error('BACKEND_NOT_CONFIGURED');
  const redirectTo = typeof window !== 'undefined' ? window.location.origin : undefined;
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo });
  if (error) throw error;
}

/** Return the current identity or create a Supabase anonymous guest identity. */
export async function ensureGuestSession() {
  if (!supabase) throw new Error('BACKEND_NOT_CONFIGURED');
  const { data: { session }, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) throw sessionError;
  if (session) return session.user;
  const { data, error } = await supabase.auth.signInAnonymously();
  if (error) throw error;
  return data.user;
}

/** Read the current auth session through the auth domain boundary. */
export async function getCurrentSession() {
  if (!supabase) throw new Error('BACKEND_NOT_CONFIGURED');
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  return data.session;
}

/** Save a recovery password and return the updated user. */
export async function updateAccountPassword(password) {
  if (!supabase) throw new Error('BACKEND_NOT_CONFIGURED');
  const { data, error } = await supabase.auth.updateUser({ password });
  if (error) throw error;
  return data.user;
}

/** Attach email/password credentials to the current guest identity. */
export async function upgradeGuestAccount(email, password) {
  if (!supabase) throw new Error('BACKEND_NOT_CONFIGURED');
  const { error } = await supabase.auth.updateUser({ email: email.trim(), password });
  if (error) throw error;
}

/** End the current auth session. */
export async function signOutAccount() {
  if (!supabase) throw new Error('BACKEND_NOT_CONFIGURED');
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}
