// Connection details for the owner's own Supabase project (never Lovable Cloud).
// Both values are public by design: the publishable key is safe in browser code
// because access is enforced by Row Level Security. Never put a secret or
// service-role key in this file or in any VITE_ variable.
const env = import.meta.env;

export const SUPABASE_URL: string =
  (env["VITE_SUPABASE_URL"] as string | undefined) ?? "https://ssygikauohcfsokfwihd.supabase.co";

export const SUPABASE_PUBLISHABLE_KEY: string =
  (env["VITE_SUPABASE_PUBLISHABLE_KEY"] as string | undefined) ??
  "sb_publishable_eWl1u-YLQ9V1aD-WukFqog_F_sQQLsL";
