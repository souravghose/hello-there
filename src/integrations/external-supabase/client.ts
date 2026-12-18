import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "./config";

let browserClient: SupabaseClient | undefined;

/**
 * Browser client for the owner's Supabase project. Call it from effects and
 * event handlers only: it keeps the signed-in session in the browser, so it
 * must not be created while a page renders on the server.
 */
export function getSupabase(): SupabaseClient {
  if (typeof window === "undefined") {
    throw new Error("getSupabase() is browser-only; use a server function for server work.");
  }
  browserClient ??= createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });
  return browserClient;
}
