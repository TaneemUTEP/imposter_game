import { supabase } from './supabaseClient';
import { reportRpcFailure } from './telemetry';

/** Call a named Supabase RPC and log only its operation, safe code, and status on failure. */
export async function callRpc(operation, params) {
  if (!supabase) throw new Error('BACKEND_NOT_CONFIGURED');
  try {
    const { data, error } = await supabase.rpc(operation, params);
    if (error) throw error;
    return data;
  } catch (error) {
    reportRpcFailure(operation, error);
    throw error;
  }
}
