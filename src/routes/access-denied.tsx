import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ShieldAlert } from "lucide-react";

import { Button } from "@/components/ui/button";
import { getSupabase } from "@/integrations/external-supabase/client";

type Reason = "no_role" | "not_set_up" | "error" | "forbidden";
const REASONS: readonly Reason[] = ["no_role", "not_set_up", "error", "forbidden"];

const COPY: Record<Reason, { title: string; body: string }> = {
  forbidden: {
    title: "Your role cannot access this section",
    body: "Your administrator account is active, but this section requires a different permission. Return to the overview to open the sections available to you.",
  },
  no_role: {
    title: "This account has no administrator access",
    body: "You are signed in, but this account is not an active ANDRESSCO administrator. Ask the store owner to give you access, or sign in with a different account.",
  },
  not_set_up: {
    title: "The store database is not set up yet",
    body: "Sign-in worked, but the ANDRESSCO tables and permissions have not been created in the Supabase project. The store owner needs to run the database setup file once in the Supabase SQL Editor.",
  },
  error: {
    title: "Your access could not be checked",
    body: "The store could not confirm your administrator access, so it has been refused. Please try again in a moment.",
  },
};

export const Route = createFileRoute("/access-denied")({
  validateSearch: (search: Record<string, unknown>): { reason?: Reason } => {
    const reason = REASONS.find((value) => value === search["reason"]);
    return reason ? { reason } : {};
  },
  head: () => ({
    meta: [
      { title: "Access refused — ANDRESSCO Admin" },
      { name: "description", content: "This account cannot open the ANDRESSCO administration." },
      { name: "robots", content: "noindex, nofollow" },
      { property: "og:title", content: "Access refused — ANDRESSCO Admin" },
      {
        property: "og:description",
        content: "This account cannot open the ANDRESSCO administration.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AccessDenied,
});

function AccessDenied() {
  const { reason } = Route.useSearch();
  const navigate = useNavigate();
  const copy = COPY[reason ?? "no_role"];

  async function signOut() {
    await getSupabase().auth.signOut();
    await navigate({ to: "/auth", replace: true });
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="glass w-full max-w-md rounded-3xl p-7 text-center sm:p-9">
        <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-primary/20">
          <ShieldAlert className="size-6" aria-hidden="true" />
        </span>
        <h1 className="mt-5 font-display text-2xl">{copy.title}</h1>
        <p className="mt-3 text-sm text-muted-foreground">{copy.body}</p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Button className="bg-brand-gradient" onClick={() => void navigate({ to: "/admin" })}>
            Try again
          </Button>
          <Button variant="outline" className="bg-transparent" onClick={() => void signOut()}>
            Sign out
          </Button>
        </div>
      </div>
    </main>
  );
}
