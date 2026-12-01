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

/** Build allowlisted telemetry so backend details and user data never enter logs. */
function createRpcFailureEvent(operation, error) {
  return {
    event: 'rpc_failed',
    operation: typeof operation === 'string' && SAFE_VALUE.test(operation) ? operation : 'unknown',
    code: typeof error?.code === 'string' && SAFE_VALUE.test(error.code) ? error.code : null,
    status: Number.isInteger(error?.status) && error.status >= 100 && error.status <= 599
      ? error.status
      : null,
  };
}

/** Build a phase transition event without room, round, or player identifiers. */
function createPhaseTransitionEvent(from, to) {
  return {
    event: 'room_phase_transition',
    from: PHASES.has(from) ? from : 'unknown',
    to: PHASES.has(to) ? to : 'unknown',
  };
}

/** Build an allowlisted non-RPC operation failure event, such as avatar upload. */
function createClientFailureEvent(operation, error) {
  return {
    event: 'client_operation_failed',
    operation: typeof operation === 'string' && SAFE_VALUE.test(operation) ? operation : 'unknown',
    code: typeof error?.code === 'string' && SAFE_VALUE.test(error.code) ? error.code : null,
    status: Number.isInteger(error?.status) && error.status >= 100 && error.status <= 599
      ? error.status
      : null,
  };
}

module.exports = {
  createRpcFailureEvent,
  createPhaseTransitionEvent,
  createClientFailureEvent,
};
