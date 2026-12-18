import { useMemo, useRef, useState } from "react";
import { ImagePlus, LoaderCircle, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { getSupabase } from "@/integrations/external-supabase/client";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/integrations/external-supabase/config";
import {
  categoryInputSchema,
  categorySeoSlug,
  descendantIds,
  emptyCategory,
  saveCategory,
} from "@/lib/admin/categories";
import type { CategoryInput, CategoryRecord } from "@/lib/admin/categories";

function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string | undefined;
  children: React.ReactNode;
}) {
  return (
    <label className="grid gap-2 text-sm font-medium">
      <span>{label}</span>
      {children}
      {error && <span className="text-xs text-destructive">{error}</span>}
    </label>
  );
}

async function uploadImage(id: string, file: File, onProgress: (value: number) => void) {
  const supabase = getSupabase();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) throw new Error("Your session has expired. Sign in again before uploading.");
  const path = `categories/${id}/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "-")}`;
  const url = `${SUPABASE_URL}/storage/v1/object/product-images/${path}`;
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.setRequestHeader("Authorization", `Bearer ${session.access_token}`);
    xhr.setRequestHeader("apikey", SUPABASE_PUBLISHABLE_KEY);
    xhr.setRequestHeader("Content-Type", file.type);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
    };
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300
        ? resolve()
        : reject(new Error(xhr.responseText || "Image upload failed."));
    xhr.onerror = () => reject(new Error("Image upload failed."));
    xhr.send(file);
  });
  return { url: supabase.storage.from("product-images").getPublicUrl(path).data.publicUrl, path };
}

export function CategoryEditor({
  category,
  categories,
  defaultParentId,
  onCancel,
  onSaved,
}: {
  category?: CategoryRecord | null;
  categories: CategoryRecord[];
  defaultParentId?: string | null;
  onCancel: () => void;
  onSaved: (id: string) => void;
}) {
  const id = useMemo(() => category?.id ?? crypto.randomUUID(), [category]);
  const [form, setForm] = useState<CategoryInput>(() =>
    category
      ? {
          name: category.name,
          slug: category.slug,
          description: category.description ?? "",
          parent_id: category.parent_id,
          image_url: category.image_url,
          image_storage_path: category.image_storage_path,
          is_active: category.is_active,
          is_featured: category.is_featured,
          sort_order: category.sort_order,
          seo_title: category.seo_title ?? "",
          seo_description: category.seo_description ?? "",
        }
      : emptyCategory(defaultParentId ?? null),
  );
  const [slugTouched, setSlugTouched] = useState(Boolean(category));
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();

  const blocked = useMemo(
    () => (category ? descendantIds(categories, category.id).add(category.id) : new Set<string>()),
    [categories, category],
  );
  const parents = categories.filter((item) => !item.archived_at && !blocked.has(item.id));
  const set = <K extends keyof CategoryInput>(key: K, value: CategoryInput[K]) =>
    setForm((current) => ({ ...current, [key]: value }));
  const validation = categoryInputSchema.safeParse(form);
  const errors = validation.success ? {} : validation.error.flatten().fieldErrors;

  async function chooseFile(file?: File) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Choose an image file.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Category images must be smaller than 5 MB.");
      return;
    }
    try {
      setProgress(0);
      const uploaded = await uploadImage(id, file, setProgress);
      if (form.image_storage_path)
        await getSupabase().storage.from("product-images").remove([form.image_storage_path]);
      setForm((current) => ({
        ...current,
        image_url: uploaded.url,
        image_storage_path: uploaded.path,
      }));
      toast.success("Category image uploaded.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Image upload failed.");
    } finally {
      setProgress(null);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function removeImage() {
    if (form.image_storage_path) {
      const { error } = await getSupabase()
        .storage.from("product-images")
        .remove([form.image_storage_path]);
      if (error) {
        toast.error(error.message);
        return;
      }
    }
    setForm((current) => ({ ...current, image_url: null, image_storage_path: null }));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const parsed = categoryInputSchema.safeParse(form);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Check the category details.");
      return;
    }
    setSaving(true);
    try {
      await saveCategory(id, parsed.data);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["admin-categories"] }),
        queryClient.invalidateQueries({ queryKey: ["admin-category-stats"] }),
        queryClient.invalidateQueries({ queryKey: ["admin-category-products"] }),
        queryClient.invalidateQueries({ queryKey: ["admin", "category-options"] }),
      ]);
      toast.success(category ? "Category updated." : "Category created.");
      onSaved(id);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save category.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary">
          Catalog structure
        </p>
        <h2 className="mt-1 font-heading text-2xl">
          {category ? "Edit category" : defaultParentId ? "Add subcategory" : "Add category"}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Organize the catalog without changing any assigned products.
        </p>
      </header>
      <form onSubmit={submit} className="grid gap-5 lg:grid-cols-2">
        <section className="panel grid content-start gap-4 rounded-lg p-5 sm:p-6">
          <h3 className="font-heading text-lg">Basic information</h3>
          <Field label="Category name" error={errors.name?.[0]}>
            <Input
              value={form.name}
              onChange={(e) => {
                set("name", e.target.value);
                if (!slugTouched) set("slug", categorySeoSlug(e.target.value));
              }}
              placeholder="Winter jackets"
            />
          </Field>
          <Field label="URL slug" error={errors.slug?.[0]}>
            <Input
              value={form.slug}
              onChange={(e) => {
                setSlugTouched(true);
                set("slug", categorySeoSlug(e.target.value));
              }}
            />
          </Field>
          <Field label="Description">
            <textarea
              className="min-h-24 rounded-md border border-input bg-background px-3 py-2 text-sm font-normal outline-none focus:ring-2 focus:ring-ring"
              value={form.description}
              onChange={(e) => set("description", e.target.value)}
            />
          </Field>
          <Field label="Parent category">
            <Select
              value={form.parent_id ?? "none"}
              onValueChange={(value) => set("parent_id", value === "none" ? null : value)}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">No parent — top-level category</SelectItem>
                {parents.map((item) => (
                  <SelectItem key={item.id} value={item.id}>
                    {item.parent_name ? `${item.parent_name} / ` : ""}
                    {item.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </section>
        <section className="panel grid content-start gap-4 rounded-lg p-5 sm:p-6">
          <h3 className="font-heading text-lg">Category image</h3>
          {form.image_url ? (
            <div className="relative aspect-[16/8] overflow-hidden rounded-md border bg-muted">
              <img
                src={form.image_url}
                alt="Category preview"
                className="h-full w-full object-cover"
              />
              <Button
                type="button"
                size="icon"
                variant="secondary"
                className="absolute right-3 top-3"
                onClick={removeImage}
                aria-label="Remove category image"
              >
                <Trash2 />
              </Button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="grid aspect-[16/8] place-items-center rounded-md border border-dashed bg-muted/30 text-muted-foreground"
            >
              <span className="grid justify-items-center gap-2">
                <ImagePlus />
                <span className="text-sm">Upload JPG, PNG or WebP · up to 5 MB</span>
              </span>
            </button>
          )}
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => chooseFile(e.target.files?.[0])}
          />
          {form.image_url && (
            <Button
              type="button"
              variant="outline"
              onClick={() => fileRef.current?.click()}
              disabled={progress !== null}
            >
              <Upload /> Replace image
            </Button>
          )}
          {progress !== null && (
            <div className="grid gap-2">
              <div className="h-2 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full bg-primary transition-all"
                  style={{ width: `${progress}%` }}
                />
              </div>
              <p className="text-xs text-muted-foreground">Uploading {progress}%</p>
            </div>
          )}
        </section>
        <section className="panel grid content-start gap-4 rounded-lg p-5 sm:p-6">
          <h3 className="font-heading text-lg">Storefront settings</h3>
          <div className="flex items-center justify-between gap-4 rounded-lg border p-4">
            <div>
              <Label htmlFor="category-visible">Visible</Label>
              <p className="text-xs text-muted-foreground">
                Show this category to storefront visitors.
              </p>
            </div>
            <Switch
              id="category-visible"
              checked={form.is_active}
              onCheckedChange={(value) => set("is_active", value)}
            />
          </div>
          <div className="flex items-center justify-between gap-4 rounded-lg border p-4">
            <div>
              <Label htmlFor="category-featured">Featured</Label>
              <p className="text-xs text-muted-foreground">
                Mark this category for featured placements.
              </p>
            </div>
            <Switch
              id="category-featured"
              checked={form.is_featured}
              onCheckedChange={(value) => set("is_featured", value)}
            />
          </div>
          <Field label="Display order" error={errors.sort_order?.[0]}>
            <Input
              type="number"
              min="0"
              value={form.sort_order}
              onChange={(e) => set("sort_order", Number(e.target.value))}
            />
          </Field>
        </section>
        <section className="panel grid content-start gap-4 rounded-lg p-5 sm:p-6">
          <h3 className="font-heading text-lg">Search appearance</h3>
          <Field label="SEO title" error={errors.seo_title?.[0]}>
            <Input
              maxLength={60}
              value={form.seo_title}
              onChange={(e) => set("seo_title", e.target.value)}
            />
            <span className="text-right text-xs font-normal text-muted-foreground">
              {form.seo_title.length}/60
            </span>
          </Field>
          <Field label="Meta description" error={errors.seo_description?.[0]}>
            <textarea
              maxLength={160}
              className="min-h-24 rounded-md border border-input bg-background px-3 py-2 text-sm font-normal outline-none focus:ring-2 focus:ring-ring"
              value={form.seo_description}
              onChange={(e) => set("seo_description", e.target.value)}
            />
            <span className="text-right text-xs font-normal text-muted-foreground">
              {form.seo_description.length}/160
            </span>
          </Field>
        </section>
        <div className="flex justify-end gap-2 border-t pt-5 lg:col-span-2">
          <Button
            type="button"
            variant="outline"
            disabled={saving || progress !== null}
            onClick={onCancel}
          >
            Cancel
          </Button>
          <Button type="submit" disabled={saving || progress !== null}>
            {saving && <LoaderCircle className="animate-spin" />}
            {category ? "Save category" : "Create category"}
          </Button>
        </div>
      </form>
    </div>
  );
}
