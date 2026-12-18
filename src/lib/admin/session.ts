import { getSupabase } from "@/integrations/external-supabase/client";
import { parseAdminRole, type AdminRole } from "./access";

export type AdminSession = {
  userId: string;
  email: string;
  fullName: string | null;
  role: AdminRole;
};

export type AdminAccess =
  | { status: "ok"; session: AdminSession }
  | { status: "signed_out" }
  /** Signed in, but no active administrator record: access is refused. */
  | { status: "no_role" }
  /** The database setup file has not been run in the Supabase project yet. */
  | { status: "not_set_up" }
  | { status: "error" };

/**
 * Browser-only. Asks Supabase Auth who is signed in and asks the database
 * (never the browser) which administrator role that account has. Anything
 * other than a confirmed active role is refused.
 */
export async function loadAdminAccess(): Promise<AdminAccess> {
  const supabase = getSupabase();
  const { data: userData, error: userError } = await supabase.auth.getUser();
  const user = userData.user;
  if (userError || !user) return { status: "signed_out" };

  const { data: roleValue, error: roleError } = await supabase.rpc("current_admin_role");
  if (roleError) {
    // PGRST202: function missing from the API; 42883: function does not exist.
    if (roleError.code === "PGRST202" || roleError.code === "42883")
      return { status: "not_set_up" };
    return { status: "error" };
  }
  const role = parseAdminRole(roleValue);
  if (!role) return { status: "no_role" };

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name")
    .eq("id", user.id)
    .maybeSingle();
  const fullName =
    profile && typeof profile["full_name"] === "string" && profile["full_name"].trim() !== ""
      ? profile["full_name"]
      : null;

  return { status: "ok", session: { userId: user.id, email: user.email ?? "", fullName, role } };
}
