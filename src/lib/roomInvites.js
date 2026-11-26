import { Platform, Share } from 'react-native';
import * as Linking from 'expo-linking';

/** Build the browser fallback link, using the current app origin when available. */
export function createBrowserInviteUrl(code) {
  const roomCode = String(code || '').trim().toUpperCase();
  const origin = typeof window !== 'undefined' ? window.location.origin : (process.env.EXPO_PUBLIC_APP_URL || 'https://impostergame-eight-navy.vercel.app');
  const invite = new URL('/', origin);
  invite.searchParams.set('room', roomCode);
  return invite.toString();
}

/** Build a browser invite URL or a native deep link for a room code. */
export function createRoomInviteUrl(code) {
  if (Platform.OS === 'web') return createBrowserInviteUrl(code);
  const roomCode = String(code || '').trim().toUpperCase();
  return Linking.createURL('room', { queryParams: { room: roomCode } });
}

/** Share an invite natively, or use the browser share sheet/clipboard. */
export async function shareRoomInvite(code) {
  const roomCode = String(code || '').trim().toUpperCase();
  const url = createRoomInviteUrl(roomCode);
  const message = `Join my Imposter game. Room code: ${roomCode}`;

  if (Platform.OS === 'web') {
    if (typeof navigator !== 'undefined' && navigator.share) {
      await navigator.share({ title: 'Join my Imposter game', text: message, url });
      return 'shared';
    }
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(`${message}\n${url}`);
      return 'copied';
    }
    if (typeof window !== 'undefined') window.prompt('Copy this room invite', `${message}\n${url}`);
    return 'copied';
  }

  const browserUrl = createBrowserInviteUrl(roomCode);
  await Share.share({ message: `${message}\nBrowser invite: ${browserUrl}\nApp invite: ${url}`, url: browserUrl, title: 'Join my Imposter game' });
  return 'shared';
}

/** Extract a valid room code from an app or browser invite URL. */
export function roomCodeFromUrl(url) {
  if (!url) return '';
  const parsed = Linking.parse(url);
  const code = String(parsed.queryParams?.room || parsed.queryParams?.code || '').toUpperCase();
  return /^[A-HJ-NP-Z2-9]{6}$/.test(code) ? code : '';
}

/** Extract a shared word-pack token from web or native deep links. */
export function wordPackTokenFromUrl(url) {
  if (!url) return null;
  const token = String(Linking.parse(url).queryParams?.pack || '');
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(token) ? token : null;
}
