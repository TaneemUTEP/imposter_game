import { supabase } from './supabaseClient';
import { reportRpcFailure } from './telemetry';

/** @typedef {import('../types/database.types').Database} Database */
/**
 * Supabase's generated RPC metadata models UUID arguments as strings even
 * where the SQL function intentionally accepts NULL for the create case.
 * @template {keyof Database['public']['Functions']} Name
 * @typedef {Name extends 'save_word_pack'
 *   ? { p_pack: string | null, p_name: string, p_entries: import('../types/database.types').Json }
 *   : Database['public']['Functions'][Name]['Args']} RpcArgs
 */

/** Call a named Supabase RPC and log only its operation, safe code, and status on failure. */
/**
 * @template {keyof Database['public']['Functions']} Name
 * @param {Name} operation
 * @param {RpcArgs<Name>} [params]
 * @returns {Promise<Database['public']['Functions'][Name]['Returns']>}
 */
export async function callRpc(operation, params) {
  if (!supabase) throw new Error('BACKEND_NOT_CONFIGURED');
  try {
    const args = params ?? {};
    const { data, error } = await supabase.rpc(
      operation,
      /** @type {Database['public']['Functions'][Name]['Args']} */ (args),
    );
    if (error) throw error;
    return data;
  } catch (error) {
    reportRpcFailure(operation, error);
    throw error;
  }
}
