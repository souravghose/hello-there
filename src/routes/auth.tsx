import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Loader2, Lock } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getSupabase } from "@/integrations/external-supabase/client";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in — ANDRESSCO Admin" },
      { name: "description", content: "Administrator sign-in for the ANDRESSCO store." },
      { name: "robots", content: "noindex, nofollow" },
      { property: "og:title", content: "Sign in — ANDRESSCO Admin" },
      { property: "og:description", content: "Administrator sign-in for the ANDRESSCO store." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SignIn,
});

const credentials = z.object({
  email: z.string().trim().email("Enter a valid email address.").max(255),
  password: z.string().min(1, "Enter your password.").max(200),
});

function SignIn() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Already signed in: go straight to the admin.
  useEffect(() => {
    let cancelled = false;
    void getSupabase()
      .auth.getSession()
      .then(({ data }) => {
        if (!cancelled && data.session) void navigate({ to: "/admin", replace: true });
      });
    return () => {
      cancelled = true;
    };
  }, [navigate]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = credentials.safeParse({ email, password });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check your email and password.");
      return;
    }
    setBusy(true);
    setError(null);
    const { error: signInError } = await getSupabase().auth.signInWithPassword(parsed.data);
    if (signInError) {
      setBusy(false);
      setError(
        signInError.status === 400
          ? "The email or password is incorrect."
          : "Sign-in is not available right now. Please try again.",
      );
      return;
    }
    await navigate({ to: "/admin", replace: true });
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="panel w-full max-w-md p-7 sm:p-10">
        <p className="font-display text-2xl font-medium tracking-[0.3em] text-brand-maroon">
          ANDRESSCO
        </p>
        <p className="eyebrow mt-2">Admin</p>
        <h1 className="mt-8 font-heading text-xl">Administrator sign-in</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Access is by invitation only. Accounts are created by the store owner.
        </p>

        <form className="mt-7 space-y-5" onSubmit={(event) => void onSubmit(event)} noValidate>
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="h-10"
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="h-10"
              required
            />
          </div>
          {error && (
            <p
              role="alert"
              className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              {error}
            </p>
          )}
          <Button type="submit" disabled={busy} className="h-10 w-full">
            {busy ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <Lock className="size-4" aria-hidden="true" />
            )}
            Sign in
          </Button>
        </form>
      </div>
    </main>
  );
}
