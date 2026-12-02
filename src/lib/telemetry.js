import { supabase } from './supabaseClient';
import {
  createClientFailureEvent,
  createPhaseTransitionEvent,
  createRpcFailureEvent,
} from './clientTelemetry';

/** @typedef {{ event: string, [key: string]: string | number | null | undefined }} SafeTelemetryEvent */

/** @param {SafeTelemetryEvent} event @param {'error' | 'info'} [level] */
function sendTelemetry(event, level = 'error') {
  const write = level === 'info' ? console.info : console.error;
  write(JSON.stringify(event));
  if (!supabase) return event;

  // Telemetry delivery must never interrupt the game action that produced it.
  supabase.functions.invoke('report-client-event', { body: event })
    .then(({ error }) => {
      if (error) console.warn(JSON.stringify({ event: 'telemetry_delivery_failed' }));
    })
    .catch(() => console.warn(JSON.stringify({ event: 'telemetry_delivery_failed' })));
  return event;
}

/** Report only operation/code/status metadata for an RPC error. */
/** @param {string} operation @param {unknown} error */
export function reportRpcFailure(operation, error) {
  return sendTelemetry(createRpcFailureEvent(operation, error));
}

/** Report a room phase change without identifiers or player data. */
/** @param {string} from @param {string} to */
export function reportPhaseTransition(from, to) {
  return sendTelemetry(createPhaseTransitionEvent(from, to), 'info');
}

/** Report a sanitized storage or other client-side operation failure. */
/** @param {string} operation @param {unknown} error */
export function reportClientFailure(operation, error) {
  return sendTelemetry(createClientFailureEvent(operation, error));
}
