import { createClient } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Shared Supabase client. It stays null until the public project URL and anon
 * key are present, allowing screens to show a setup message instead of crashing.
 * Never place a service-role key in this client bundle.
 */
const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

export const supabase = url && anonKey ? createClient(url, anonKey, {
  auth: { storage: AsyncStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: true },
}) : null;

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

/**
 * Create a room through the database RPC. A persisted command UUID is reused
 * after a lost response so a retry can return the original room instead of
 * creating a duplicate.
 */
export async function createRoom(displayName) {
  await ensureGuestSession();
  const commandKey = 'pending-room-create-command';
  let commandId = await AsyncStorage.getItem(commandKey);
  if (!commandId) {
    commandId = globalThis.crypto?.randomUUID?.() || 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
      const r = Math.random() * 16 | 0;
      return (c === 'x' ? r : (r & 3 | 8)).toString(16);
    });
    await AsyncStorage.setItem(commandKey, commandId);
  }
  const { data, error } = await supabase.rpc('create_room', { p_display_name: displayName.trim(), p_command_id: commandId });
  if (error) throw error;
  await AsyncStorage.removeItem(commandKey);
  return data;
}

/** Join by normalized room code; the RPC may return `waiting: true` for a queue seat. */
export async function joinRoom(code, displayName) {
  await ensureGuestSession();
  const { data, error } = await supabase.rpc('join_room', { p_code: code.trim().toUpperCase(), p_display_name: displayName.trim() });
  if (error) throw error;
  return data;
}

/** Read the membership-authorized public snapshot; role secrets use privateRound(). */
export async function roomSnapshot(roomId) {
  const { data, error } = await supabase.rpc('get_room_snapshot', { p_room: roomId });
  if (error) throw error;
  return data;
}

/** Set readiness for either a seated member or a waitlisted player. */
export async function setReady(roomId, ready) {
  const { error } = await supabase.rpc('set_ready', { p_room: roomId, p_ready: ready });
  if (error) throw error;
}

/** Change host-configurable scoring, imposter count, and word categories in lobby. */
export async function updateRoomSettings(roomId, mode, imposters, categories, packIds = []) {
  const { error } = await supabase.rpc('update_room_settings', { p_room: roomId, p_mode: mode, p_imposters: imposters, p_categories: categories, p_pack_ids: packIds });
  if (error) throw error;
}

/** Metadata-only public library and the signed-in user's private pack list. */
export async function listWordPacks(search = '') {
  const { data, error } = await supabase.rpc('list_word_packs', { p_search: search || null });
  if (error) throw error;
  return data || [];
}

/** Owner-only pack content, delivered through a permission-checked RPC. */
export async function getWordPack(packId) {
  const { data, error } = await supabase.rpc('get_word_pack', { p_pack: packId });
  if (error) throw error;
  return data;
}

/** Create or replace an owner-controlled word pack and its word/hint pairs. */
export async function saveWordPack(packId, name, entries) {
  const { data, error } = await supabase.rpc('save_word_pack', { p_pack: packId || null, p_name: name, p_entries: entries });
  if (error) throw error;
  return data;
}

/** Delete an owner-controlled draft or private pack. */
export async function deleteWordPack(packId) {
  const { error } = await supabase.rpc('delete_word_pack', { p_pack: packId });
  if (error) throw error;
}

/** Submit an eligible owner pack for moderation. */
export async function submitWordPack(packId) {
  const { data, error } = await supabase.rpc('submit_word_pack', { p_pack: packId });
  if (error) throw error;
  return data;
}

/** Create or revoke the token used by a shared-pack link. */
export async function setWordPackShare(packId, enabled) {
  const { data, error } = await supabase.rpc('set_word_pack_share', { p_pack: packId, p_enabled: enabled });
  if (error) throw error;
  return data;
}

/** Read public/private shared-pack metadata without returning secret pairs. */
export async function getSharedWordPack(token) {
  const { data, error } = await supabase.rpc('get_shared_word_pack', { p_token: token });
  if (error) throw error;
  return data;
}

/** Copy a shared pack into the current account's private library. */
export async function copySharedWordPack(token) {
  const { data, error } = await supabase.rpc('copy_shared_word_pack', { p_token: token });
  if (error) throw error;
  return data;
}

/** Report another owner's public pack for moderation review. */
export async function reportWordPack(packId, reason) {
  const { error } = await supabase.rpc('report_word_pack', { p_pack: packId, p_reason: reason });
  if (error) throw error;
}

/** Read moderation items when the current account has the trusted moderator claim. */
export async function listWordPackModeration() {
  const { data, error } = await supabase.rpc('list_word_pack_moderation');
  if (error) throw error;
  return data || [];
}

/** Apply an approve, reject, or unpublish moderation decision. */
export async function moderateWordPack(packId, action, note = '') {
  const { data, error } = await supabase.rpc('moderate_word_pack', { p_pack: packId, p_action: action, p_note: note });
  if (error) throw error;
  return data;
}

/** Ask the server to create the next round, snapshot its roster, and assign roles. */
export async function startRound(roomId) {
  const { data, error } = await supabase.rpc('start_round', { p_room: roomId });
  if (error) throw error;
  return data;
}

/** Retrieve only the current user's permitted role/word/hint fields. */
export async function privateRound(roundId) {
  const { data, error } = await supabase.rpc('get_private_round', { p_round: roundId });
  if (error) throw error;
  return data;
}

/** Acknowledge viewing the private role card so the server can open clue entry. */
export async function acknowledgeRole(roundId) {
  const { data, error } = await supabase.rpc('acknowledge_role', { p_round: roundId });
  if (error) throw error;
  return data;
}

/** Submit the caller's clue for the active seat and clue pass. */
export async function submitClue(roundId, clue, version) {
  const { data, error } = await supabase.rpc('submit_clue', { p_round: roundId, p_clue: clue, p_version: version });
  if (error) throw error;
  return data;
}

/** Submit or replace the caller's suspect ballot until the server locks voting. */
export async function submitBallot(roundId, suspects, version) {
  const { data, error } = await supabase.rpc('submit_ballot', { p_round: roundId, p_suspects: suspects, p_version: version });
  if (error) throw error;
  return data;
}

/** Save/edit a More clues or Reveal choice until the shared deadline. */
export async function chooseContinuation(roundId, choice, version) {
  const { data, error } = await supabase.rpc('choose_more_clues', { p_round: roundId, p_choice: choice, p_version: version });
  if (error) throw error;
  return data;
}

/** Advance the roulette after its server-timed reveal duration. */
export async function advanceReveal(roundId) {
  const { error } = await supabase.rpc('advance_reveal', { p_round: roundId });
  if (error) throw error;
}

/** End the active match, persist eligible titles, and return them for display. */
export async function finishMatch(matchId) {
  const { data, error } = await supabase.rpc('finish_match', { p_match: matchId });
  if (error) throw error;
  return data;
}

/** Refresh the caller's room heartbeat and reconcile stale presence/host state. */
export async function maintainRoom(roomId) {
  const { error } = await supabase.rpc('heartbeat_room', { p_room: roomId });
  if (error) throw error;
  const { error: reconcileError } = await supabase.rpc('reconcile_room', { p_room: roomId });
  if (reconcileError) throw reconcileError;
}

/** Leave the room/queue; an unfinished round is aborted by the database policy. */
export async function leaveRoom(roomId) {
  const { error } = await supabase.rpc('leave_room', { p_room: roomId });
  if (error) throw error;
}

/** Resolve the shared continuation deadline; repeated calls are safe. */
export async function advanceContinuation(roundId) {
  const { data, error } = await supabase.rpc('advance_continuation', { p_round: roundId });
  if (error) throw error;
  return data;
}
