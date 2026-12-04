import { createClient } from '@supabase/supabase-js';

const projectUrl = import.meta.env?.VITE_SUPABASE_URL || 'https://cnesjnpithkndalevtew.supabase.co';
const publicAnonKey = import.meta.env?.VITE_SUPABASE_ANON_KEY || '';

export const supabase = publicAnonKey
  ? createClient(projectUrl, publicAnonKey, {
      auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: true, flowType: 'pkce' },
    })
  : null;

export function requireSupabase() {
  if (!supabase) throw new Error('Supabase Auth não está configurado. Defina VITE_SUPABASE_ANON_KEY no ambiente do frontend.');
  return supabase;
}
