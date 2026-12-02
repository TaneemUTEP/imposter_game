import { callRpc } from './rpc';

/** @typedef {{ word: string, hint: string }} WordPackEntry */

/** Metadata-only public library and the signed-in user's private pack list. */
export async function listWordPacks(search = '') {
  const data = await callRpc('list_word_packs', { p_search: search });
  return data || [];
}

/** Owner-only pack content, delivered through a permission-checked RPC. */
/** @param {string} packId */
export async function getWordPack(packId) {
  return callRpc('get_word_pack', { p_pack: packId });
}

/** Create or replace an owner-controlled word pack and its word/hint pairs. */
/** @param {string | null} packId @param {string} name @param {WordPackEntry[]} entries */
export async function saveWordPack(packId, name, entries) {
  return callRpc('save_word_pack', { p_pack: packId || null, p_name: name, p_entries: entries });
}

/** Delete an owner-controlled draft or private pack. */
/** @param {string} packId */
export async function deleteWordPack(packId) {
  await callRpc('delete_word_pack', { p_pack: packId });
}

/** Submit an eligible owner pack for moderation. */
/** @param {string} packId */
export async function submitWordPack(packId) {
  return callRpc('submit_word_pack', { p_pack: packId });
}

/** Create or revoke the token used by a shared-pack link. */
/** @param {string} packId @param {boolean} enabled */
export async function setWordPackShare(packId, enabled) {
  return callRpc('set_word_pack_share', { p_pack: packId, p_enabled: enabled });
}

/** Read public/private shared-pack metadata without returning secret pairs. */
/** @param {string} token */
export async function getSharedWordPack(token) {
  return callRpc('get_shared_word_pack', { p_token: token });
}

/** Copy a shared pack into the current account's private library. */
/** @param {string} token */
export async function copySharedWordPack(token) {
  return callRpc('copy_shared_word_pack', { p_token: token });
}

/** Report another owner's public pack for moderation review. */
/** @param {string} packId @param {string} reason */
export async function reportWordPack(packId, reason) {
  await callRpc('report_word_pack', { p_pack: packId, p_reason: reason });
}

/** Read moderation items when the current account has the trusted moderator claim. */
export async function listWordPackModeration() {
  const data = await callRpc('list_word_pack_moderation');
  return data || [];
}

/** Apply an approve, reject, or unpublish moderation decision. */
/** @param {string} packId @param {'approve' | 'reject' | 'unpublish'} action @param {string} [note] */
export async function moderateWordPack(packId, action, note = '') {
  return callRpc('moderate_word_pack', { p_pack: packId, p_action: action, p_note: note });
}
