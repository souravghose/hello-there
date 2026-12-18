import { useSuspenseQuery } from "@tanstack/react-query";
import {
  createFileRoute,
  Link,
  notFound,
  useNavigate,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { z } from "zod";

import { ProductEditor } from "@/components/admin/product-editor";
import { Button } from "@/components/ui/button";
import { brandOptionsQuery } from "@/lib/admin/brands";
import { categoryOptionsQuery, productDetailQuery } from "@/lib/admin/products";
import { storeBasicsQuery } from "@/lib/admin/queries";

export const Route = createFileRoute("/_authenticated/products_/$productId_/edit")({
  validateSearch: z.object({ duplicate: z.boolean().default(false).catch(false) }),
  loaderDeps: ({ search }) => ({ duplicate: search.duplicate }),
  loader: async ({ context, params }) => {
    if (!/^[0-9a-f-]{36}$/i.test(params.productId)) throw notFound();
    await Promise.all([
      context.queryClient.ensureQueryData(productDetailQuery(params.productId)),
      context.queryClient.ensureQueryData(categoryOptionsQuery),
      context.queryClient.ensureQueryData(brandOptionsQuery),
      context.queryClient.ensureQueryData(storeBasicsQuery),
    ]);
  },
  head: () => ({
    meta: [
      { title: "Edit product — ANDRESSCO Admin" },
      {
        name: "description",
        content: "Edit ANDRESSCO product details, pricing, media and inventory.",
      },
      { property: "og:title", content: "Edit product — ANDRESSCO Admin" },
      { property: "og:description", content: "Manage a complete catalog product." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: EditProductPage,
  errorComponent: EditProductError,
  notFoundComponent: () => (
    <div className="glass mx-auto max-w-lg rounded-2xl p-6 text-center">
      <h2 className="font-display text-xl">Product not found</h2>
      <Button asChild className="mt-4" variant="outline">
        <Link to="/products">Back to products</Link>
      </Button>
    </div>
  ),
});

function EditProductError({ error }: ErrorComponentProps) {
  return (
    <div className="glass mx-auto max-w-lg rounded-2xl p-6 text-center">
      <h2 className="font-display text-xl">The product could not be opened</h2>
      <p className="mt-2 break-words text-sm text-muted-foreground">
        {error instanceof Error ? error.message : "Please try again."}
      </p>
      <Button asChild className="mt-4" variant="outline">
        <Link to="/products">Back to products</Link>
      </Button>
    </div>
  );
}

function EditProductPage() {
  const { productId } = Route.useParams();
  const { duplicate } = Route.useSearch();
  const navigate = useNavigate();
  const { data: product } = useSuspenseQuery(productDetailQuery(productId));
  const { data: categories } = useSuspenseQuery(categoryOptionsQuery);
  const { data: brands } = useSuspenseQuery(brandOptionsQuery);
  const { data: store } = useSuspenseQuery(storeBasicsQuery);
  return (
    <ProductEditor
      product={product}
      duplicate={duplicate}
      categories={categories}
      brands={brands}
      defaultCurrency={store.currency}
      onCancel={() => void navigate({ to: "/products/$productId", params: { productId } })}
      onSaved={(savedId) =>
        void navigate({ to: "/products/$productId", params: { productId: savedId } })
      }
    />
  );
}
