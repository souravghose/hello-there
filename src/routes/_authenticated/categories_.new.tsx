import { useSuspenseQuery } from "@tanstack/react-query";
import {
  createFileRoute,
  Link,
  useNavigate,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { z } from "zod";

import { CategoryEditor } from "@/components/admin/category-editor";
import { Button } from "@/components/ui/button";
import { categoryListQuery } from "@/lib/admin/categories";

export const Route = createFileRoute("/_authenticated/categories_/new")({
  validateSearch: z.object({ parent: z.string().uuid().optional().catch(undefined) }),
  loaderDeps: ({ search }) => ({ parent: search.parent }),
  loader: ({ context }) => context.queryClient.ensureQueryData(categoryListQuery()),
  head: () => ({
    meta: [
      { title: "Add category — ANDRESSCO Admin" },
      { name: "description", content: "Create an ANDRESSCO catalog category or subcategory." },
      { property: "og:title", content: "Add category — ANDRESSCO Admin" },
      { property: "og:description", content: "Create a catalog category." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: NewCategoryPage,
  errorComponent: CategoryEditorError,
  notFoundComponent: () => <CategoryUnavailable />,
});

function CategoryEditorError({ error }: ErrorComponentProps) {
  return (
    <div className="glass mx-auto max-w-lg rounded-2xl p-6 text-center">
      <h2 className="font-display text-xl">The category editor could not be loaded</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        {error instanceof Error ? error.message : "Please try again."}
      </p>
      <Button asChild className="mt-4" variant="outline">
        <Link to="/categories">Back to categories</Link>
      </Button>
    </div>
  );
}

function CategoryUnavailable() {
  return (
    <div className="glass mx-auto max-w-lg rounded-2xl p-6 text-center">
      <h2 className="font-display text-xl">Category unavailable</h2>
      <Button asChild className="mt-4" variant="outline">
        <Link to="/categories">Back to categories</Link>
      </Button>
    </div>
  );
}

function NewCategoryPage() {
  const { parent } = Route.useSearch();
  const navigate = useNavigate();
  const { data: categories } = useSuspenseQuery(categoryListQuery());
  return (
    <CategoryEditor
      categories={categories}
      defaultParentId={parent ?? null}
      onCancel={() => void navigate({ to: "/categories" })}
      onSaved={(categoryId) =>
        void navigate({ to: "/categories/$categoryId", params: { categoryId } })
      }
    />
  );
}
