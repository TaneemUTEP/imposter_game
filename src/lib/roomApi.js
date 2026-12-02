import AsyncStorage from '@react-native-async-storage/async-storage';
import { ensureGuestSession } from './authApi';
import { callRpc } from './rpc';
import { supabase } from './supabaseClient';

/** @typedef {import('../types/database.types').Database} Database */

/**
 * Create a room through the database RPC. A persisted command UUID is reused
 * after a lost response so a retry can return the original room instead of
 * creating a duplicate.
 * @param {string} displayName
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
  const data = await callRpc('create_room', { p_display_name: displayName.trim(), p_command_id: commandId });
  await AsyncStorage.removeItem(commandKey);
  return data;
}

/** Join by normalized room code; the RPC may return `waiting: true` for a queue seat. */
/** @param {string} code @param {string} displayName */
export async function joinRoom(code, displayName) {
  await ensureGuestSession();
  return callRpc('join_room', { p_code: code.trim().toUpperCase(), p_display_name: displayName.trim() });
}

/** Read the membership-authorized public snapshot; role secrets use privateRound(). */
/** @param {string} roomId */
export async function roomSnapshot(roomId) {
  return callRpc('get_room_snapshot', { p_room: roomId });
}

/** Set readiness for either a seated member or a waitlisted player. */
/** @param {string} roomId @param {boolean} ready */
export async function setReady(roomId, ready) {
  await callRpc('set_ready', { p_room: roomId, p_ready: ready });
}

/** Change host-configurable scoring, imposter count, and word categories in lobby. */
/** @param {string} roomId @param {Database['public']['Enums']['scoring_mode']} mode @param {number} imposters @param {string[]} categories @param {string[]} [packIds] */
export async function updateRoomSettings(roomId, mode, imposters, categories, packIds = []) {
  await callRpc('update_room_settings', { p_room: roomId, p_mode: mode, p_imposters: imposters, p_categories: categories, p_pack_ids: packIds });
}

/** Refresh the caller's room heartbeat and reconcile stale presence/host state. */
/** @param {string} roomId */
export async function maintainRoom(roomId) {
  await callRpc('heartbeat_room', { p_room: roomId });
  await callRpc('reconcile_room', { p_room: roomId });
}

/** Leave the room/queue; an unfinished round is aborted by the database policy. */
/** @param {string} roomId */
export async function leaveRoom(roomId) {
  await callRpc('leave_room', { p_room: roomId });
}

/** Subscribe to room-state changes and return a cleanup callback. */
/** @param {string} roomId @param {() => void} onChange @returns {() => void} */
export function subscribeToRoom(roomId, onChange) {
  const client = supabase;
  if (!client) throw new Error('BACKEND_NOT_CONFIGURED');
  const channel = client.channel(`room:${roomId}`, { config: { private: true } })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'room_members', filter: `room_id=eq.${roomId}` }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'rooms', filter: `id=eq.${roomId}` }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'rounds', filter: `room_id=eq.${roomId}` }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'room_waitlist', filter: `room_id=eq.${roomId}` }, onChange)
    .subscribe();
  return () => { void client.removeChannel(channel); };
}
