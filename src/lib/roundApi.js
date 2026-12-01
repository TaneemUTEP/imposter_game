import { callRpc } from './rpc';

/** Ask the server to create the next round, snapshot its roster, and assign roles. */
export async function startRound(roomId) {
  return callRpc('start_round', { p_room: roomId });
}

/** Retrieve only the current user's permitted role/word/hint fields. */
export async function privateRound(roundId) {
  return callRpc('get_private_round', { p_round: roundId });
}

/** Acknowledge viewing the private role card so the server can open clue entry. */
export async function acknowledgeRole(roundId) {
  return callRpc('acknowledge_role', { p_round: roundId });
}

/** Submit the caller's clue for the active seat and clue pass. */
export async function submitClue(roundId, clue, version) {
  return callRpc('submit_clue', { p_round: roundId, p_clue: clue, p_version: version });
}

/** Submit or replace the caller's suspect ballot until the server locks voting. */
export async function submitBallot(roundId, suspects, version) {
  return callRpc('submit_ballot', { p_round: roundId, p_suspects: suspects, p_version: version });
}

/** Save/edit a More clues or Reveal choice until the shared deadline. */
export async function chooseContinuation(roundId, choice, version) {
  return callRpc('choose_more_clues', { p_round: roundId, p_choice: choice, p_version: version });
}

/** Advance the roulette after its server-timed reveal duration. */
export async function advanceReveal(roundId) {
  await callRpc('advance_reveal', { p_round: roundId });
}

/** End the active match, persist eligible titles, and return them for display. */
export async function finishMatch(matchId) {
  return callRpc('finish_match', { p_match: matchId });
}

/** Resolve the shared continuation deadline; repeated calls are safe. */
export async function advanceContinuation(roundId) {
  return callRpc('advance_continuation', { p_round: roundId });
}
