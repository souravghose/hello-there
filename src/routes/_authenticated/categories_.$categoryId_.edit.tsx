import { useSuspenseQuery } from "@tanstack/react-query";
import {
  createFileRoute,
  Link,
  notFound,
  useNavigate,
  type ErrorComponentProps,
} from "@tanstack/react-router";

import { CategoryEditor } from "@/components/admin/category-editor";
import { Button } from "@/components/ui/button";
import { categoryListQuery } from "@/lib/admin/categories";

export const Route = createFileRoute("/_authenticated/categories_/$categoryId_/edit")({
  loader: async ({ context, params }) => {
    const categories = await context.queryClient.ensureQueryData(categoryListQuery());
    if (!categories.some((category) => category.id === params.categoryId)) throw notFound();
  },
  head: () => ({
    meta: [
      { title: "Edit category — ANDRESSCO Admin" },
      {
        name: "description",
        content: "Edit an ANDRESSCO category, hierarchy, image and search metadata.",
      },
      { property: "og:title", content: "Edit category — ANDRESSCO Admin" },
      { property: "og:description", content: "Edit a catalog category." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: EditCategoryPage,
  errorComponent: EditCategoryError,
  notFoundComponent: () => (
    <div className="glass mx-auto max-w-lg rounded-2xl p-6 text-center">
      <h2 className="font-display text-xl">Category not found</h2>
      <Button asChild className="mt-4" variant="outline">
        <Link to="/categories">Back to categories</Link>
      </Button>
    </div>
  ),
});

function EditCategoryError({ error }: ErrorComponentProps) {
  return (
    <div className="glass mx-auto max-w-lg rounded-2xl p-6 text-center">
      <h2 className="font-display text-xl">The category could not be opened</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        {error instanceof Error ? error.message : "Please try again."}
      </p>
      <Button asChild className="mt-4" variant="outline">
        <Link to="/categories">Back to categories</Link>
      </Button>
    </div>
  );
}

function EditCategoryPage() {
  const { categoryId } = Route.useParams();
  const navigate = useNavigate();
  const { data: categories } = useSuspenseQuery(categoryListQuery());
  const category = categories.find((item) => item.id === categoryId);
  if (!category) return null;
  return (
    <CategoryEditor
      category={category}
      categories={categories}
      onCancel={() => void navigate({ to: "/categories/$categoryId", params: { categoryId } })}
      onSaved={(savedId) =>
        void navigate({ to: "/categories/$categoryId", params: { categoryId: savedId } })
      }
    />
  );
}
