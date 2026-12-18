import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  ArrowLeft,
  Building2,
  ExternalLink,
  ImagePlus,
  LoaderCircle,
  Trash2,
  Upload,
} from "lucide-react";
import { useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { getSupabase } from "@/integrations/external-supabase/client";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/integrations/external-supabase/config";
import {
  brandInputSchema,
  emptyBrand,
  saveBrand,
  type BrandInput,
  type BrandRecord,
} from "@/lib/admin/brands";
import { slugify } from "@/lib/admin/products";

const MAX_LOGO_BYTES = 5 * 1024 * 1024;
const LOGO_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/avif"]);

function Field({
  label,
  children,
  error,
  hint,
  className,
}: {
  label: string;
  children: ReactNode;
  error?: string | undefined;
  hint?: string;
  className?: string;
}) {
  return (
    <label className={`block ${className ?? ""}`}>
      <span className="mb-1.5 block text-xs font-semibold">{label}</span>
      {children}
      {error ? (
        <span className="mt-1 block text-xs text-destructive">{error}</span>
      ) : hint ? (
        <span className="mt-1 block text-xs text-muted-foreground">{hint}</span>
      ) : null}
    </label>
  );
}

function EditorSection({
  number,
  title,
  description,
  children,
}: {
  number: string;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section className="glass rounded-2xl p-5 sm:p-6">
      <div className="mb-5 flex items-start gap-3">
        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
          {number}
        </span>
        <div>
          <h3 className="font-display text-lg">{title}</h3>
          <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

async function uploadLogo(id: string, file: File, onProgress: (value: number) => void) {
  const supabase = getSupabase();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) throw new Error("Your session has expired. Sign in again before uploading.");
  const path = `brands/${id}/${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "-")}`;
  await new Promise<void>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", `${SUPABASE_URL}/storage/v1/object/product-images/${path}`);
    request.setRequestHeader("Authorization", `Bearer ${session.access_token}`);
    request.setRequestHeader("apikey", SUPABASE_PUBLISHABLE_KEY);
    request.setRequestHeader("Content-Type", file.type);
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
    };
    request.onload = () => {
      if (request.status >= 200 && request.status < 300) resolve();
      else reject(new Error("The logo upload was refused. Please try again."));
    };
    request.onerror = () => reject(new Error("The logo upload failed. Check your connection."));
    request.send(file);
  });
  return {
    url: supabase.storage.from("product-images").getPublicUrl(path).data.publicUrl,
    path,
  };
}

export function BrandEditor({
  brand,
  onSaved,
}: {
  brand?: BrandRecord | null;
  onSaved: (id: string) => void;
}) {
  const id = useMemo(() => brand?.id ?? crypto.randomUUID(), [brand]);
  const initialPath = brand?.logo_storage_path ?? null;
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const fileRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState<BrandInput>(() =>
    brand
      ? {
          name: brand.name,
          slug: brand.slug,
          description: brand.description ?? "",
          logo_url: brand.logo_url,
          logo_storage_path: brand.logo_storage_path,
          website_url: brand.website_url ?? "",
          contact_email: brand.contact_email ?? "",
          contact_phone: brand.contact_phone ?? "",
          is_active: brand.is_active,
          is_featured: brand.is_featured,
          sort_order: brand.sort_order,
          seo_title: brand.seo_title ?? "",
          seo_description: brand.seo_description ?? "",
        }
      : emptyBrand(),
  );
  const [slugTouched, setSlugTouched] = useState(Boolean(brand));
  const [showErrors, setShowErrors] = useState(false);
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [closing, setClosing] = useState(false);
  const validation = brandInputSchema.safeParse(form);
  const errors = showErrors && !validation.success ? validation.error.flatten().fieldErrors : {};

  const set = <K extends keyof BrandInput>(key: K, value: BrandInput[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  async function removeOrphan(path: string | null) {
    if (!path || path === initialPath) return;
    const { error } = await getSupabase().storage.from("product-images").remove([path]);
    if (error) toast.warning("The unused uploaded logo could not be removed.");
  }

  async function cancel() {
    if (saving || progress !== null || closing) return;
    setClosing(true);
    await removeOrphan(form.logo_storage_path);
    await navigate({ to: "/brands" });
  }

  async function chooseFile(file?: File) {
    if (!file) return;
    if (!LOGO_TYPES.has(file.type)) {
      toast.error("Use a JPEG, PNG, WebP or AVIF logo.");
      return;
    }
    if (file.size > MAX_LOGO_BYTES) {
      toast.error("Brand logos must be 5 MB or smaller.");
      return;
    }
    try {
      setProgress(0);
      const uploaded = await uploadLogo(id, file, setProgress);
      await removeOrphan(form.logo_storage_path);
      setForm((current) => ({
        ...current,
        logo_url: uploaded.url,
        logo_storage_path: uploaded.path,
      }));
      toast.success("Brand logo uploaded.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Logo upload failed.");
    } finally {
      setProgress(null);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setShowErrors(true);
    const parsed = brandInputSchema.safeParse(form);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Check the brand details.");
      return;
    }
    setSaving(true);
    try {
      const savedId = await saveBrand(id, parsed.data);
      if (initialPath && initialPath !== form.logo_storage_path) {
        const { error } = await getSupabase().storage.from("product-images").remove([initialPath]);
        if (error) toast.warning("Brand saved, but its previous logo file could not be removed.");
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["admin", "brands"] }),
        queryClient.invalidateQueries({ queryKey: ["admin", "brand-stats"] }),
        queryClient.invalidateQueries({ queryKey: ["admin", "brand-options"] }),
        queryClient.invalidateQueries({ queryKey: ["admin", "brand-products"] }),
      ]);
      toast.success(brand ? "Brand updated." : "Brand created.");
      onSaved(savedId);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save brand.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Button asChild variant="ghost" className="-ml-3 mb-2 text-muted-foreground">
            <Link to="/brands">
              <ArrowLeft className="size-4" /> All brands
            </Link>
          </Button>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary">
            Catalog identity
          </p>
          <h2 className="mt-1 font-display text-3xl">{brand ? "Edit brand" : "Add brand"}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage the brand identity and its connection to your product catalog.
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={saving || closing}
            onClick={() => void cancel()}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form="brand-editor-form"
            disabled={saving || progress !== null || closing}
          >
            {saving && <LoaderCircle className="size-4 animate-spin" />}
            {saving ? "Saving…" : brand ? "Save changes" : "Create brand"}
          </Button>
        </div>
      </div>

      <form
        id="brand-editor-form"
        onSubmit={(event) => void submit(event)}
        className="grid gap-5 lg:grid-cols-2"
      >
        <div className="space-y-5">
          <EditorSection
            number="01"
            title="Basic information"
            description="The name and story customers will recognise."
          >
            <div className="space-y-4">
              <Field label="Brand name" error={errors.name?.[0]}>
                <Input
                  value={form.name}
                  onChange={(event) => {
                    set("name", event.target.value);
                    if (!slugTouched) set("slug", slugify(event.target.value));
                  }}
                  placeholder="Your brand name"
                  aria-invalid={Boolean(errors.name)}
                />
              </Field>
              <Field
                label="URL slug"
                error={errors.slug?.[0]}
                hint="Lowercase letters, numbers and hyphens."
              >
                <Input
                  value={form.slug}
                  onChange={(event) => {
                    setSlugTouched(true);
                    set("slug", slugify(event.target.value));
                  }}
                  placeholder="your-brand-name"
                  aria-invalid={Boolean(errors.slug)}
                />
              </Field>
              <Field
                label="Description"
                error={errors.description?.[0]}
                hint={`${form.description.length}/3000 characters`}
              >
                <Textarea
                  rows={7}
                  value={form.description}
                  onChange={(event) => set("description", event.target.value)}
                  placeholder="What this brand makes, stands for and offers."
                />
              </Field>
            </div>
          </EditorSection>

          <EditorSection
            number="02"
            title="Brand logo"
            description="JPEG, PNG, WebP or AVIF · up to 5 MB."
          >
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif"
              className="hidden"
              onChange={(event) => void chooseFile(event.target.files?.[0])}
            />
            {form.logo_url ? (
              <div className="grid aspect-[16/8] place-items-center rounded-xl border bg-muted/30 p-8">
                <img
                  src={form.logo_url}
                  alt={`${form.name || "Brand"} logo preview`}
                  width={640}
                  height={320}
                  className="max-h-40 max-w-full object-contain"
                />
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="grid aspect-[16/8] w-full place-items-center rounded-xl border border-dashed bg-muted/20 text-muted-foreground"
              >
                <span className="grid justify-items-center gap-2">
                  <ImagePlus className="size-7" />
                  <span className="text-sm">Upload a brand logo</span>
                </span>
              </button>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={progress !== null}
                onClick={() => fileRef.current?.click()}
              >
                <Upload className="size-4" /> {form.logo_url ? "Replace logo" : "Choose logo"}
              </Button>
              {form.logo_url && (
                <Button
                  type="button"
                  variant="ghost"
                  className="text-destructive"
                  onClick={() =>
                    setForm((current) => ({ ...current, logo_url: null, logo_storage_path: null }))
                  }
                >
                  <Trash2 className="size-4" /> Remove logo
                </Button>
              )}
            </div>
            {progress !== null && (
              <div className="mt-4 space-y-2" aria-live="polite">
                <Progress value={progress} />
                <p className="text-xs text-muted-foreground">Uploading {progress}%</p>
              </div>
            )}
          </EditorSection>
        </div>

        <div className="space-y-5">
          <EditorSection
            number="03"
            title="Contact & website"
            description="Optional public brand details."
          >
            <div className="space-y-4">
              <Field
                label="Website"
                error={errors.website_url?.[0]}
                hint="Include https:// or http://."
              >
                <Input
                  type="url"
                  value={form.website_url}
                  onChange={(event) => set("website_url", event.target.value)}
                  placeholder="https://example.com"
                />
              </Field>
              <Field label="Contact email" error={errors.contact_email?.[0]}>
                <Input
                  type="email"
                  value={form.contact_email}
                  onChange={(event) => set("contact_email", event.target.value)}
                  placeholder="brand@example.com"
                />
              </Field>
              <Field label="Contact phone" error={errors.contact_phone?.[0]}>
                <Input
                  type="tel"
                  value={form.contact_phone}
                  onChange={(event) => set("contact_phone", event.target.value)}
                  placeholder="Optional phone number"
                />
              </Field>
            </div>
          </EditorSection>

          <EditorSection
            number="04"
            title="Placement & status"
            description="Control storefront visibility and ordering."
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-4 rounded-xl border p-4">
                <div>
                  <Label htmlFor="brand-visible">Visible</Label>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Allow visitors to read this active brand.
                  </p>
                </div>
                <Switch
                  id="brand-visible"
                  checked={form.is_active}
                  onCheckedChange={(value) => set("is_active", value)}
                />
              </div>
              <div className="flex items-center justify-between gap-4 rounded-xl border p-4">
                <div>
                  <Label htmlFor="brand-featured">Featured</Label>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Mark this brand for featured placements.
                  </p>
                </div>
                <Switch
                  id="brand-featured"
                  checked={form.is_featured}
                  onCheckedChange={(value) => set("is_featured", value)}
                />
              </div>
              <Field
                label="Display order"
                error={errors.sort_order?.[0]}
                hint="Lower numbers appear first."
              >
                <Input
                  type="number"
                  min="0"
                  step="1"
                  value={form.sort_order}
                  onChange={(event) => set("sort_order", Number(event.target.value))}
                />
              </Field>
            </div>
          </EditorSection>

          <EditorSection
            number="05"
            title="Search appearance"
            description="Optional metadata for the future storefront."
          >
            <div className="space-y-4">
              <Field
                label="SEO title"
                error={errors.seo_title?.[0]}
                hint={`${form.seo_title.length}/60 characters`}
              >
                <Input
                  maxLength={60}
                  value={form.seo_title}
                  onChange={(event) => set("seo_title", event.target.value)}
                  placeholder={form.name || "Brand name"}
                />
              </Field>
              <Field
                label="Meta description"
                error={errors.seo_description?.[0]}
                hint={`${form.seo_description.length}/160 characters`}
              >
                <Textarea
                  rows={4}
                  maxLength={160}
                  value={form.seo_description}
                  onChange={(event) => set("seo_description", event.target.value)}
                  placeholder="A concise description of this brand."
                />
              </Field>
            </div>
          </EditorSection>
        </div>

        <div className="flex items-center justify-between gap-3 border-t pt-5 lg:col-span-2">
          <p className="hidden items-center gap-2 text-xs text-muted-foreground sm:flex">
            <Building2 className="size-4" /> Product assignments remain unchanged until you choose
            this brand in a product.
          </p>
          <div className="flex flex-1 justify-end gap-2 sm:flex-none">
            <Button
              type="button"
              variant="outline"
              disabled={saving || closing}
              onClick={() => void cancel()}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={saving || progress !== null || closing}>
              {saving && <LoaderCircle className="size-4 animate-spin" />}
              {saving ? "Saving…" : brand ? "Save changes" : "Create brand"}
            </Button>
          </div>
        </div>
      </form>
      {brand?.website_url && (
        <a
          href={brand.website_url}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-primary"
        >
          Open current website <ExternalLink className="size-3" />
        </a>
      )}
    </div>
  );
}
