import { createClient } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';

/** @typedef {import('../types/database.types').Database} Database */

/**
 * Shared Supabase client. It stays null until the public project URL and anon
 * key are present, allowing screens to show a setup message instead of crashing.
 * Never place a service-role key in this client bundle.
 */
const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

export const supabase = url && anonKey
  ? /** @type {import('@supabase/supabase-js').SupabaseClient<Database>} */ (
    createClient(url, anonKey, {
      auth: { storage: AsyncStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: true },
    })
  )
  : null;
