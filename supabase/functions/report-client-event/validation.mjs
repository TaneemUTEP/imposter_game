const safeValue = /^[A-Za-z0-9_-]{1,64}$/;
const phases = new Set(['roles', 'clues', 'voting', 'continue_vote', 'reveal', 'results', 'aborted']);

/** Validate and strip client telemetry to a fixed, non-PII event shape. */
export function sanitizeTelemetryEvent(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;

  if (value.event === 'rpc_failed' || value.event === 'client_operation_failed') {
    const keys = ['event', 'operation', 'code', 'status'];
    if (Object.keys(value).some((key) => !keys.includes(key))) return null;
    if (typeof value.operation !== 'string' || !safeValue.test(value.operation)) return null;
    if (value.code !== null && (typeof value.code !== 'string' || !safeValue.test(value.code))) return null;
    if (value.status !== null && (!Number.isInteger(value.status) || value.status < 100 || value.status > 599)) return null;
    return { event: value.event, operation: value.operation, code: value.code, status: value.status };
  }

  if (value.event === 'room_phase_transition') {
    const keys = ['event', 'from', 'to'];
    if (Object.keys(value).some((key) => !keys.includes(key))) return null;
    if (!phases.has(value.from) || !phases.has(value.to)) return null;
    return { event: value.event, from: value.from, to: value.to };
  }

  return null;
}
