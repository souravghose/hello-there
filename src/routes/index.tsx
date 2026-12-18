import { createFileRoute, redirect } from "@tanstack/react-router";

// The storefront is a separate project: this app is the admin, so the home
// address goes straight to it (the admin gate sends signed-out visitors to /auth).
export const Route = createFileRoute("/")({
  beforeLoad: () => {
    throw redirect({ to: "/admin" });
  },
});
