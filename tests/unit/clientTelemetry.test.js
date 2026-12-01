const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createClientFailureEvent, createRpcFailureEvent, createPhaseTransitionEvent } = require('../../src/lib/clientTelemetry');


test('RPC telemetry includes only allowlisted metadata', () => {
  const event = createRpcFailureEvent('submit_ballot', {
    code: 'P0001',
    status: 400,
    message: 'private server detail for player@example.test',
    details: 'secret word is Tiger',
    hint: 'access token abc123',
  });

  assert.deepEqual(event, {
    event: 'rpc_failed',
    operation: 'submit_ballot',
    code: 'P0001',
    status: 400,
  });
  assert.doesNotMatch(JSON.stringify(event), /player@example|Tiger|abc123|private server detail/);
});

test('RPC telemetry rejects unexpected operation and error values', () => {
  assert.deepEqual(createRpcFailureEvent('secret@example.test', { code: 'bad code', status: '400' }), {
    event: 'rpc_failed',
    operation: 'unknown',
    code: null,
    status: null,
  });
});

test('phase transition telemetry contains phase names only', () => {
  assert.deepEqual(createPhaseTransitionEvent('voting', 'reveal'), {
    event: 'room_phase_transition',
    from: 'voting',
    to: 'reveal',
  });
});

test('profile and storage failure telemetry omits paths and backend messages', () => {
  const event = createClientFailureEvent('avatar_upload', {
    code: 'storage_error',
    status: 413,
    message: 'upload failed for user@example.test/avatar.jpg',
    details: 'private avatar path users/secret/avatar.jpg',
  });

  assert.deepEqual(event, {
    event: 'client_operation_failed',
    operation: 'avatar_upload',
    code: 'storage_error',
    status: 413,
  });
  assert.doesNotMatch(JSON.stringify(event), /user@example|secret|avatar\.jpg/);
});

test('server telemetry validator accepts safe events and rejects PII fields', async () => {
  const { sanitizeTelemetryEvent } = await import('../../supabase/functions/report-client-event/validation.mjs');
  assert.deepEqual(sanitizeTelemetryEvent({
    event: 'rpc_failed', operation: 'submit_ballot', code: 'P0001', status: 400,
  }), {
    event: 'rpc_failed', operation: 'submit_ballot', code: 'P0001', status: 400,
  });
  assert.equal(sanitizeTelemetryEvent({
    event: 'rpc_failed', operation: 'submit_ballot', code: 'P0001', status: 400,
    message: 'contains player@example.test',
  }), null);
  assert.deepEqual(sanitizeTelemetryEvent({
    event: 'room_phase_transition', from: 'voting', to: 'reveal',
  }), { event: 'room_phase_transition', from: 'voting', to: 'reveal' });
});
