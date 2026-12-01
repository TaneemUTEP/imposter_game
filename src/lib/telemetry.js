import { supabase } from './supabaseClient';
import {
  createClientFailureEvent,
  createPhaseTransitionEvent,
  createRpcFailureEvent,
} from './clientTelemetry';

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
export function reportRpcFailure(operation, error) {
  return sendTelemetry(createRpcFailureEvent(operation, error));
}

/** Report a room phase change without identifiers or player data. */
export function reportPhaseTransition(from, to) {
  return sendTelemetry(createPhaseTransitionEvent(from, to), 'info');
}

/** Report a sanitized storage or other client-side operation failure. */
export function reportClientFailure(operation, error) {
  return sendTelemetry(createClientFailureEvent(operation, error));
}
