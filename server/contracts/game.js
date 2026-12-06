/**
 * TEST/REFERENCE ONLY contract helpers. The React Native app calls Supabase
 * RPCs directly and does not import this module; PostgreSQL remains the only
 * production game authority. Keep the overlapping rules aligned by tests.
 */
export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 10;
export const MAX_IMPOSTERS = 2;

/** Validate the planned room-size and imposter-count bounds. */
export function validateRoomSize(playerCount, imposterCount) {
  if (!Number.isInteger(playerCount) || playerCount < MIN_PLAYERS || playerCount > MAX_PLAYERS) {
    throw new Error('ROOM_SIZE_INVALID');
  }
  if (!Number.isInteger(imposterCount) || imposterCount < 1 || imposterCount > MAX_IMPOSTERS || imposterCount >= playerCount) {
    throw new Error('IMPOSTER_COUNT_INVALID');
  }
  return true;
}

/** Validate the contract's one-word clue shape and exact secret-word match. */
export function normalizeClue(value, secretWord) {
  const clue = String(value ?? '').trim();
  if (!clue || clue.length > 30 || /\s/.test(clue) || /https?:\/\//i.test(clue)) throw new Error('CLUE_INVALID');
  if (clue.normalize('NFKC').toLocaleLowerCase() === String(secretWord).normalize('NFKC').toLocaleLowerCase()) {
    throw new Error('CLUE_REVEALS_WORD');
  }
  return clue;
}

/** Compute reference points/catch counts; persisted production scores come from SQL. */
export function scoreRound({ players, imposters, ballots, mode }) {
  if (!Array.isArray(players) || players.length < MIN_PLAYERS || players.length > MAX_PLAYERS) throw new Error('ROOM_SIZE_INVALID');
  if (!Array.isArray(imposters) || imposters.length < 1 || imposters.length > MAX_IMPOSTERS || imposters.length >= players.length) {
    throw new Error('IMPOSTER_COUNT_INVALID');
  }
  if (!['team', 'partial', 'deception'].includes(mode)) throw new Error('SCORING_MODE_INVALID');
  const playersSet = new Set(players);
  const impostersSet = new Set(imposters);
  if (playersSet.size !== players.length || impostersSet.size !== imposters.length || imposters.some(id => !playersSet.has(id))) {
    throw new Error('ROUND_ROSTER_INVALID');
  }
  if (!ballots || typeof ballots !== 'object' || Array.isArray(ballots) || Object.keys(ballots).length !== players.length) {
    throw new Error('BALLOT_INVALID');
  }
  for (const voter of players) {
    const picks = ballots[voter];
    if (!Array.isArray(picks) || picks.length !== impostersSet.size || new Set(picks).size !== picks.length ||
        picks.some(id => id === voter || !playersSet.has(id))) throw new Error('BALLOT_INVALID');
  }
  const civilians = players.filter(id => !impostersSet.has(id));
  const hits = Object.fromEntries([...impostersSet].map(id => [id, 0]));
  for (const voter of civilians) {
    const picks = ballots[voter] ?? [];
    if (picks.length !== impostersSet.size || new Set(picks).size !== picks.length || picks.some(id => id === voter || !players.includes(id))) {
      throw new Error('BALLOT_INVALID');
    }
    for (const id of picks) if (impostersSet.has(id)) hits[id] += 1;
  }
  const caught = Object.fromEntries([...impostersSet].map(id => [id, hits[id] > civilians.length / 2]));
  const points = Object.fromEntries(players.map(id => [id, 0]));
  for (const id of impostersSet) {
    if (!caught[id]) points[id] = mode === 'deception' ? civilians.length - hits[id] : 1;
  }
  for (const id of civilians) {
    const correct = (ballots[id] ?? []).filter(pick => impostersSet.has(pick)).length;
    if (mode === 'team') points[id] = [...impostersSet].every(imposter => caught[imposter]) ? 1 : 0;
    else if (mode === 'partial' || mode === 'deception') points[id] = correct / impostersSet.size;
    else throw new Error('SCORING_MODE_INVALID');
  }
  return { points, caught, hits, fooled: Object.fromEntries([...impostersSet].map(id => [id, civilians.length - hits[id]])) };
}

/** Apply the strict-majority rule to continuation choices. */
export function shouldContinueClues(choices, playerCount) {
  return Object.values(choices).filter(choice => choice === 'more').length > playerCount / 2;
}
