import { useSuspenseQuery } from "@tanstack/react-query";
import {
  createFileRoute,
  Link,
  useNavigate,
  type ErrorComponentProps,
} from "@tanstack/react-router";

import { ProductEditor } from "@/components/admin/product-editor";
import { Button } from "@/components/ui/button";
import { brandOptionsQuery } from "@/lib/admin/brands";
import { categoryOptionsQuery } from "@/lib/admin/products";
import { storeBasicsQuery } from "@/lib/admin/queries";

export const Route = createFileRoute("/_authenticated/products_/new")({
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(categoryOptionsQuery),
      context.queryClient.ensureQueryData(brandOptionsQuery),
      context.queryClient.ensureQueryData(storeBasicsQuery),
    ]);
  },
  head: () => ({
    meta: [
      { title: "Add product — ANDRESSCO Admin" },
      {
        name: "description",
        content: "Create an ANDRESSCO product with pricing, media, variants and inventory.",
      },
      { property: "og:title", content: "Add product — ANDRESSCO Admin" },
      { property: "og:description", content: "Create a complete catalog product." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: NewProductPage,
  errorComponent: ProductEditorError,
  notFoundComponent: () => <ProductNotFound />,
});

function ProductEditorError({ error }: ErrorComponentProps) {
  return (
    <div className="glass mx-auto max-w-lg rounded-2xl p-6 text-center">
      <h2 className="font-display text-xl">The product editor could not be loaded</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        {error instanceof Error ? error.message : "Please try again."}
      </p>
      <Button asChild className="mt-4" variant="outline">
        <Link to="/products">Back to products</Link>
      </Button>
    </div>
  );
}

function ProductNotFound() {
  return (
    <div className="glass mx-auto max-w-lg rounded-2xl p-6 text-center">
      <h2 className="font-display text-xl">Product not found</h2>
      <Button asChild className="mt-4" variant="outline">
        <Link to="/products">Back to products</Link>
      </Button>
    </div>
  );
}

function NewProductPage() {
  const navigate = useNavigate();
  const { data: categories } = useSuspenseQuery(categoryOptionsQuery);
  const { data: brands } = useSuspenseQuery(brandOptionsQuery);
  const { data: store } = useSuspenseQuery(storeBasicsQuery);
  return (
    <ProductEditor
      categories={categories}
      brands={brands}
      defaultCurrency={store.currency}
      onCancel={() => void navigate({ to: "/products" })}
      onSaved={(productId) => void navigate({ to: "/products/$productId", params: { productId } })}
    />
  );
}
