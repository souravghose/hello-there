import { QueryClient } from "@tanstack/react-query";
import { createRouter, rootRouteId } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";

import { routeTree } from "@/routeTree.gen";

// Match routes without running loaders or rendering: loaders may need a server or
// network the test run lacks, and jsdom never loads the stylesheets React waits on.
describe("App routing", () => {
  it("matches a page for / instead of falling back to not found", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });

    const matches = router.matchRoutes("/");

    expect(matches.at(-1)?.routeId).not.toBe(rootRouteId);
  });

  it.each([
    "/products/new",
    "/products/10000000-0000-0000-0000-000000000001/edit",
    "/categories/new",
    "/categories/10000000-0000-0000-0000-000000000001/edit",
    "/brands",
    "/brands/new",
    "/brands/10000000-0000-0000-0000-000000000001/edit",
    "/inventory",
    "/orders",
    "/orders/print",
    "/orders/10000000-0000-4000-8000-000000000001",
    "/orders/10000000-0000-4000-8000-000000000001/print",
  ])("provides a dedicated admin page for %s", (pathname) => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });
    const matches = router.matchRoutes(pathname);
    expect(matches.at(-1)?.routeId).not.toBe(rootRouteId);
    expect(matches.at(-1)?.status).not.toBe("notFound");
  });
});
