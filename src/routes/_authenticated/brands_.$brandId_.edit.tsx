import {
  createFileRoute,
  Link,
  notFound,
  useNavigate,
  type ErrorComponentProps,
} from "@tanstack/react-router";

import { BrandEditor } from "@/components/admin/brand-editor";
import { Button } from "@/components/ui/button";
import { brandListQuery } from "@/lib/admin/brands";

export const Route = createFileRoute("/_authenticated/brands_/$brandId_/edit")({
  loader: async ({ context, params }) => {
    const brands = await context.queryClient.fetchQuery(brandListQuery());
    const brand = brands.find((item) => item.id === params.brandId);
    if (!brand) throw notFound();
    return { brand };
  },
  head: () => ({
    meta: [
      { title: "Edit brand — ANDRESSCO Admin" },
      {
        name: "description",
        content: "Edit an ANDRESSCO brand identity, logo, contact details and visibility.",
      },
      { property: "og:title", content: "Edit brand — ANDRESSCO Admin" },
      { property: "og:description", content: "Edit a catalog brand identity." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: EditBrandPage,
  errorComponent: EditBrandError,
  notFoundComponent: () => (
    <div className="glass mx-auto max-w-lg rounded-2xl p-6 text-center">
      <h2 className="font-display text-xl">Brand not found</h2>
      <Button asChild className="mt-4" variant="outline">
        <Link to="/brands">Back to brands</Link>
      </Button>
    </div>
  ),
});

function EditBrandError({ error }: ErrorComponentProps) {
  return (
    <div className="glass mx-auto max-w-lg rounded-2xl p-6 text-center">
      <h2 className="font-display text-xl">The brand could not be opened</h2>
      <p className="mt-2 break-words text-sm text-muted-foreground">
        {error instanceof Error ? error.message : "Please try again."}
      </p>
      <Button asChild className="mt-4" variant="outline">
        <Link to="/brands">Back to brands</Link>
      </Button>
    </div>
  );
}

function EditBrandPage() {
  const { brand } = Route.useLoaderData();
  const navigate = useNavigate();
  return (
    <BrandEditor
      brand={brand}
      onSaved={(savedId) => void navigate({ to: "/brands/$brandId", params: { brandId: savedId } })}
    />
  );
}
