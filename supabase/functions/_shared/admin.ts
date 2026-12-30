import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

/** The key a function reaches the project with as the service role. */
function adminKey(): string {
  const keys = Deno.env.get('SUPABASE_SECRET_KEYS');
  if (keys) {
    const named = JSON.parse(keys) as Record<string, string>;
    if (named.default) return named.default;
  }
  const legacy = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!legacy) throw new Error('No service key is available to this function.');
  return legacy;
}

/** A client that acts as the service role: past row-level security, never on a person's behalf. */
export function adminClient(): SupabaseClient {
  return createClient(Deno.env.get('SUPABASE_URL')!, adminKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
