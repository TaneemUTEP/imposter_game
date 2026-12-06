const SCORING_MODES = new Set(['team', 'partial', 'deception']);
const MIN_PLAYERS = 3;
const MAX_PLAYERS = 10;

/**
 * Reference scorer for unit tests and presentation logic. PostgreSQL's
 * finalize_round() is the production authority; keep this aligned with the
 * scoring contract in notes/imposter-app-plan.md.
 *
 * @param {{ players: string[], imposters: string[], ballots: {voterId: string, suspects: string[]}[], mode: string }} input
 * @returns {Record<string, {isImposter: boolean, caught: boolean|null, hits: number, fooled: number, correct: number, pointsHalfUnits: number}>}
 * @throws {Error} Stable rule code when roster or ballot data is invalid.
 */
function calculateRoundResults({ players, imposters, ballots, mode }) {
  if (!Array.isArray(players) || players.length < MIN_PLAYERS || players.length > MAX_PLAYERS) throw new Error('ROOM_SIZE_INVALID');
  if (!Array.isArray(imposters) || imposters.length < 1 || imposters.length > 2 || imposters.length >= players.length) {
    throw new Error('IMPOSTER_COUNT_INVALID');
  }
  if (!SCORING_MODES.has(mode)) throw new Error('SCORING_MODE_INVALID');

  const playerIds = new Set(players);
  const imposterIds = new Set(imposters);
  if (playerIds.size !== players.length || imposterIds.size !== imposters.length ||
      imposters.some(id => !playerIds.has(id))) throw new Error('ROUND_ROSTER_INVALID');
  if (!Array.isArray(ballots) || ballots.length !== players.length) throw new Error('BALLOT_INVALID');

  const ballotsByVoter = new Map();
  const hits = new Map(imposters.map(id => [id, 0]));
  for (const ballot of ballots) {
    if (!playerIds.has(ballot.voterId) || ballotsByVoter.has(ballot.voterId) ||
        !Array.isArray(ballot.suspects) || ballot.suspects.length !== imposters.length ||
        new Set(ballot.suspects).size !== imposters.length || ballot.suspects.includes(ballot.voterId) ||
        ballot.suspects.some(id => !playerIds.has(id))) throw new Error('BALLOT_INVALID');
    ballotsByVoter.set(ballot.voterId, ballot.suspects);
    if (!imposterIds.has(ballot.voterId)) {
      for (const suspectId of ballot.suspects) {
        if (imposterIds.has(suspectId)) hits.set(suspectId, hits.get(suspectId) + 1);
      }
    }
  }

  const civilians = players.length - imposters.length;
  const caught = new Map(imposters.map(id => [id, hits.get(id) > civilians / 2]));
  const everyImposterCaught = imposters.every(id => caught.get(id));
  const results = {};

  for (const playerId of players) {
    const isImposter = imposterIds.has(playerId);
    const playerHits = isImposter ? hits.get(playerId) : 0;
    const fooled = isImposter ? civilians - playerHits : 0;
    const correct = isImposter ? 0 : ballotsByVoter.get(playerId).filter(id => imposterIds.has(id)).length;
    let points = 0;

    if (isImposter) {
      if (!caught.get(playerId)) points = mode === 'deception' ? fooled : 1;
    } else if (mode === 'team') {
      points = everyImposterCaught ? 1 : 0;
    } else {
      points = correct / imposters.length;
    }

    results[playerId] = {
      isImposter,
      caught: isImposter ? caught.get(playerId) : null,
      hits: playerHits,
      fooled,
      correct,
      pointsHalfUnits: Math.round(points * 2),
    };
  }
  return results;
}

module.exports = { calculateRoundResults };
