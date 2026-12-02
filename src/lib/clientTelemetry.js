const SAFE_VALUE = /^[A-Za-z0-9_-]{1,64}$/;
const PHASES = new Set([
  'roles',
  'clues',
  'voting',
  'continue_vote',
  'reveal',
  'results',
  'aborted',
]);

/** @param {unknown} error */
function getSafeErrorMetadata(error) {
  const details = error && typeof error === 'object' ? error : {};
  const code = 'code' in details && typeof details.code === 'string' && SAFE_VALUE.test(details.code)
    ? details.code
    : null;
  const status = 'status' in details && typeof details.status === 'number'
      && Number.isInteger(details.status) && details.status >= 100 && details.status <= 599
    ? details.status
    : null;
  return { code, status };
}

/** Build allowlisted telemetry so backend details and user data never enter logs. */
/** @param {string} operation @param {unknown} error */
function createRpcFailureEvent(operation, error) {
  const metadata = getSafeErrorMetadata(error);
  return {
    event: 'rpc_failed',
    operation: typeof operation === 'string' && SAFE_VALUE.test(operation) ? operation : 'unknown',
    ...metadata,
  };
}

/** Build a phase transition event without room, round, or player identifiers. */
/** @param {string} from @param {string} to */
function createPhaseTransitionEvent(from, to) {
  return {
    event: 'room_phase_transition',
    from: PHASES.has(from) ? from : 'unknown',
    to: PHASES.has(to) ? to : 'unknown',
  };
}

/** Build an allowlisted non-RPC operation failure event, such as avatar upload. */
/** @param {string} operation @param {unknown} error */
function createClientFailureEvent(operation, error) {
  const metadata = getSafeErrorMetadata(error);
  return {
    event: 'client_operation_failed',
    operation: typeof operation === 'string' && SAFE_VALUE.test(operation) ? operation : 'unknown',
    ...metadata,
  };
}

module.exports = {
  createRpcFailureEvent,
  createPhaseTransitionEvent,
  createClientFailureEvent,
};
