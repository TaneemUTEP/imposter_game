import { supabase } from './supabaseClient';

/** Register an email identity and attach its display name to Auth metadata. */
/** @param {string} email @param {string} password @param {string} displayName */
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

/** Authenticate an existing account with email and password. */
/** @param {string} email @param {string} password */
export async function signInWithEmail(email, password) {
  if (!supabase) throw new Error('BACKEND_NOT_CONFIGURED');
  const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw error;
  return data;
}

/** Send a password-reset link back to the current web origin. */
/** @param {string} email */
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

/** Read the authenticated user through the auth domain boundary. */
export async function getCurrentUser() {
  if (!supabase) throw new Error('BACKEND_NOT_CONFIGURED');
  const { data, error } = await supabase.auth.getUser();
  if (error) throw error;
  return data.user;
}

/** Subscribe to authentication events without exposing the Supabase client. */
/** @param {(event: string, session?: import('@supabase/supabase-js').Session | null) => void} onEvent @returns {() => void} */
export function subscribeToAuthChanges(onEvent) {
  if (!supabase) return () => {};
  const { data: { subscription } } = supabase.auth.onAuthStateChange(onEvent);
  return () => subscription.unsubscribe();
}

/** Save a recovery password and return the updated user. */
/** @param {string} password */
export async function updateAccountPassword(password) {
  if (!supabase) throw new Error('BACKEND_NOT_CONFIGURED');
  const { data, error } = await supabase.auth.updateUser({ password });
  if (error) throw error;
  return data.user;
}

/** Attach email/password credentials to the current guest identity. */
/** @param {string} email @param {string} password */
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
