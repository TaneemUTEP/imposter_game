import AsyncStorage from '@react-native-async-storage/async-storage';
import { ensureGuestSession } from './authApi';
import { callRpc } from './rpc';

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
  const data = await callRpc('create_room', { p_display_name: displayName.trim(), p_command_id: commandId });
  await AsyncStorage.removeItem(commandKey);
  return data;
}

/** Join by normalized room code; the RPC may return `waiting: true` for a queue seat. */
export async function joinRoom(code, displayName) {
  await ensureGuestSession();
  return callRpc('join_room', { p_code: code.trim().toUpperCase(), p_display_name: displayName.trim() });
}

/** Read the membership-authorized public snapshot; role secrets use privateRound(). */
export async function roomSnapshot(roomId) {
  return callRpc('get_room_snapshot', { p_room: roomId });
}

/** Set readiness for either a seated member or a waitlisted player. */
export async function setReady(roomId, ready) {
  await callRpc('set_ready', { p_room: roomId, p_ready: ready });
}

/** Change host-configurable scoring, imposter count, and word categories in lobby. */
export async function updateRoomSettings(roomId, mode, imposters, categories, packIds = []) {
  await callRpc('update_room_settings', { p_room: roomId, p_mode: mode, p_imposters: imposters, p_categories: categories, p_pack_ids: packIds });
}

/** Refresh the caller's room heartbeat and reconcile stale presence/host state. */
export async function maintainRoom(roomId) {
  await callRpc('heartbeat_room', { p_room: roomId });
  await callRpc('reconcile_room', { p_room: roomId });
}

/** Leave the room/queue; an unfinished round is aborted by the database policy. */
export async function leaveRoom(roomId) {
  await callRpc('leave_room', { p_room: roomId });
}
