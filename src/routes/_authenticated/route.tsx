import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";

import { AdminShell } from "@/components/admin/admin-shell";
import { loadAdminAccess } from "@/lib/admin/session";

// Client-only: the session lives in the browser, so the server cannot check it.
// This gate only decides what the interface shows; every read and write is
// checked again by Row Level Security in the database.
export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const access = await loadAdminAccess();
    if (access.status === "signed_out") throw redirect({ to: "/auth" });
    if (access.status !== "ok") {
      throw redirect({ to: "/access-denied", search: { reason: access.status } });
    }
    return { admin: access.session };
  },
  component: AuthenticatedLayout,
});

function AuthenticatedLayout() {
  const { admin } = Route.useRouteContext();
  return (
    <AdminShell admin={admin}>
      <Outlet />
    </AdminShell>
  );
}
