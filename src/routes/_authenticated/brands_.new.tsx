import { createFileRoute, useNavigate } from "@tanstack/react-router";

import { BrandEditor } from "@/components/admin/brand-editor";

export const Route = createFileRoute("/_authenticated/brands_/new")({
  head: () => ({
    meta: [
      { title: "Add brand — ANDRESSCO Admin" },
      {
        name: "description",
        content:
          "Create an ANDRESSCO brand with logo, contact details, visibility and search metadata.",
      },
      { property: "og:title", content: "Add brand — ANDRESSCO Admin" },
      { property: "og:description", content: "Create a catalog brand identity." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: NewBrandPage,
});

function NewBrandPage() {
  const navigate = useNavigate();
  return (
    <BrandEditor
      onSaved={(brandId) => void navigate({ to: "/brands/$brandId", params: { brandId } })}
    />
  );
}
