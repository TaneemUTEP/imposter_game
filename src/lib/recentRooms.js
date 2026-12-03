import AsyncStorage from '@react-native-async-storage/async-storage';

const RECENT_ROOMS_KEY = 'imposter.recent-rooms';
const MAX_RECENT_ROOMS = 4;

/** Read valid, most-recently-used room codes saved on this device. */
export async function getRecentRooms() {
  try {
    const stored = await AsyncStorage.getItem(RECENT_ROOMS_KEY);
    const rooms = JSON.parse(stored || '[]');
    return Array.isArray(rooms) ? rooms.filter(code => /^[A-HJ-NP-Z2-9]{6}$/.test(code)).slice(0, MAX_RECENT_ROOMS) : [];
  } catch {
    return [];
  }
}

/** Put a joined or created room first in the local rejoin list. */
export async function rememberRoom(code) {
  const normalized = String(code || '').trim().toUpperCase();
  if (!/^[A-HJ-NP-Z2-9]{6}$/.test(normalized)) return getRecentRooms();
  const rooms = [normalized, ...(await getRecentRooms()).filter(item => item !== normalized)].slice(0, MAX_RECENT_ROOMS);
  try {
    await AsyncStorage.setItem(RECENT_ROOMS_KEY, JSON.stringify(rooms));
  } catch {
    // Rejoining by room code still works if local history cannot be saved.
  }
  return rooms;
}

/** Remove a stale or unwanted room code from this device's rejoin list. */
export async function forgetRoom(code) {
  const normalized = String(code || '').trim().toUpperCase();
  const rooms = (await getRecentRooms()).filter(item => item !== normalized);
  try {
    await AsyncStorage.setItem(RECENT_ROOMS_KEY, JSON.stringify(rooms));
  } catch {
    // The caller can still hide the row for this session if storage is unavailable.
  }
  return rooms;
}
