import { callRpc } from './rpc';

/** Metadata-only public library and the signed-in user's private pack list. */
export async function listWordPacks(search = '') {
  const data = await callRpc('list_word_packs', { p_search: search || null });
  return data || [];
}

/** Owner-only pack content, delivered through a permission-checked RPC. */
export async function getWordPack(packId) {
  return callRpc('get_word_pack', { p_pack: packId });
}

/** Create or replace an owner-controlled word pack and its word/hint pairs. */
export async function saveWordPack(packId, name, entries) {
  return callRpc('save_word_pack', { p_pack: packId || null, p_name: name, p_entries: entries });
}

/** Delete an owner-controlled draft or private pack. */
export async function deleteWordPack(packId) {
  await callRpc('delete_word_pack', { p_pack: packId });
}

/** Submit an eligible owner pack for moderation. */
export async function submitWordPack(packId) {
  return callRpc('submit_word_pack', { p_pack: packId });
}

/** Create or revoke the token used by a shared-pack link. */
export async function setWordPackShare(packId, enabled) {
  return callRpc('set_word_pack_share', { p_pack: packId, p_enabled: enabled });
}

/** Read public/private shared-pack metadata without returning secret pairs. */
export async function getSharedWordPack(token) {
  return callRpc('get_shared_word_pack', { p_token: token });
}

/** Copy a shared pack into the current account's private library. */
export async function copySharedWordPack(token) {
  return callRpc('copy_shared_word_pack', { p_token: token });
}

/** Report another owner's public pack for moderation review. */
export async function reportWordPack(packId, reason) {
  await callRpc('report_word_pack', { p_pack: packId, p_reason: reason });
}

/** Read moderation items when the current account has the trusted moderator claim. */
export async function listWordPackModeration() {
  const data = await callRpc('list_word_pack_moderation');
  return data || [];
}

/** Apply an approve, reject, or unpublish moderation decision. */
export async function moderateWordPack(packId, action, note = '') {
  return callRpc('moderate_word_pack', { p_pack: packId, p_action: action, p_note: note });
}
