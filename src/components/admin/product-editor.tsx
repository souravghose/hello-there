import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowUp,
  Image as ImageIcon,
  LoaderCircle,
  Plus,
  Star,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useMemo, useRef, useState, type ChangeEvent, type ReactNode } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { getSupabase } from "@/integrations/external-supabase/client";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/integrations/external-supabase/config";
import type { BrandOption } from "@/lib/admin/brands";
import {
  PRODUCT_TYPES,
  productInputSchema,
  saveProduct,
  slugify,
  type CategoryOption,
  type ImageInput,
  type ProductDetail,
  type ProductInput,
  type ProductStatus,
  type VariantInput,
} from "@/lib/admin/products";
import { cn } from "@/lib/utils";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/avif"]);

function emptyVariant(): VariantInput {
  return {
    sku: "",
    color: "",
    size: "",
    barcode: "",
    price_override: "",
    stock_quantity: "0",
    low_stock_threshold: "5",
    is_active: true,
    track_inventory: true,
    allow_backorders: false,
  };
}

function blankProduct(currency = "BDT"): ProductInput {
  return {
    name: "",
    slug: "",
    short_description: "",
    description: "",
    product_type: "Hoodies",
    category_id: "none",
    brand_id: "none",
    regular_price: "",
    sale_price: "",
    cost_price: "",
    currency,
    status: "draft",
    seo_title: "",
    seo_description: "",
    variants: [emptyVariant()],
    images: [],
  };
}

function productToInput(product: ProductDetail, duplicate: boolean): ProductInput {
  const suffix = crypto.randomUUID().slice(0, 6).toUpperCase();
  return {
    name: duplicate ? `${product.name} — copy` : product.name,
    slug: duplicate ? slugify(`${product.slug}-copy-${suffix.toLowerCase()}`) : product.slug,
    short_description: product.short_description ?? "",
    description: product.description ?? "",
    product_type: product.product_type,
    category_id: product.category_id ?? "none",
    brand_id: product.brand_id ?? "none",
    regular_price: String(product.regular_price),
    sale_price: product.sale_price === null ? "" : String(product.sale_price),
    cost_price: product.cost_price === null ? "" : String(product.cost_price),
    currency: product.currency,
    status: duplicate ? "draft" : product.status,
    seo_title: product.seo_title ?? "",
    seo_description: product.seo_description ?? "",
    variants:
      product.variants.length > 0
        ? product.variants.map((variant) => ({
            ...(duplicate ? {} : { id: variant.id }),
            sku: duplicate ? `${variant.sku}-COPY-${suffix}` : variant.sku,
            color: variant.color ?? "",
            size: variant.size ?? "",
            barcode: variant.barcode ?? "",
            price_override: variant.price_override === null ? "" : String(variant.price_override),
            stock_quantity: duplicate ? "0" : String(variant.stock_quantity),
            low_stock_threshold: String(variant.low_stock_threshold),
            is_active: duplicate ? true : variant.is_active,
            track_inventory: variant.track_inventory,
            allow_backorders: variant.allow_backorders,
          }))
        : [emptyVariant()],
    images: product.images.map((image) => ({
      ...(duplicate ? {} : { id: image.id }),
      url: image.url,
      storage_path: image.storage_path,
      alt_text: image.alt_text ?? product.name,
      is_primary: image.is_primary,
    })),
  };
}

function Field({
  label,
  children,
  hint,
  error,
  className,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
  error?: string | undefined;
  className?: string;
}) {
  return (
    <label className={cn("block", className)}>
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
    <section className="rounded-2xl border bg-card/70 p-4 sm:p-5">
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

function uploadWithProgress(
  file: File,
  path: string,
  accessToken: string,
  onProgress: (percent: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", `${SUPABASE_URL}/storage/v1/object/product-images/${path}`);
    request.setRequestHeader("apikey", SUPABASE_PUBLISHABLE_KEY);
    request.setRequestHeader("Authorization", `Bearer ${accessToken}`);
    request.setRequestHeader("Content-Type", file.type);
    request.setRequestHeader("x-upsert", "false");
    request.upload.addEventListener("progress", (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
    });
    request.addEventListener("load", () => {
      if (request.status >= 200 && request.status < 300) {
        onProgress(100);
        resolve();
        return;
      }
      let message = "The image upload was refused.";
      try {
        const body = JSON.parse(request.responseText) as { message?: string; error?: string };
        message = body.message ?? body.error ?? message;
      } catch {
        // Keep the safe generic upload message.
      }
      reject(new Error(message));
    });
    request.addEventListener("error", () =>
      reject(new Error("The image upload failed. Check your connection and try again.")),
    );
    request.send(file);
  });
}

async function cleanupUnreferencedImages(paths: string[]): Promise<boolean> {
  const uniquePaths = [...new Set(paths.filter(Boolean))];
  if (uniquePaths.length === 0) return true;
  const supabase = getSupabase();
  const { data: references, error: readError } = await supabase
    .from("product_images")
    .select("storage_path")
    .in("storage_path", uniquePaths);
  if (readError) return false;
  const stillUsed = new Set((references ?? []).map((row) => row.storage_path as string));
  const removable = uniquePaths.filter((path) => !stillUsed.has(path));
  if (removable.length === 0) return true;
  const { error } = await supabase.storage.from("product-images").remove(removable);
  return !error;
}

export function ProductEditor({
  product,
  duplicate = false,
  categories,
  brands,
  defaultCurrency = "BDT",
  onCancel,
  onSaved,
}: {
  product?: ProductDetail | null;
  duplicate?: boolean;
  categories: CategoryOption[];
  brands: BrandOption[];
  defaultCurrency?: string;
  onCancel: () => void;
  onSaved: (id: string) => void;
}) {
  const queryClient = useQueryClient();
  const productId = useRef(crypto.randomUUID());
  const [form, setForm] = useState<ProductInput>(() =>
    product ? productToInput(product, duplicate) : blankProduct(defaultCurrency),
  );
  const [slugTouched, setSlugTouched] = useState(Boolean(product && !duplicate));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [closing, setClosing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const fileInput = useRef<HTMLInputElement>(null);

  const editingExisting = Boolean(product && !duplicate);
  const initialStoragePaths = useMemo(
    () =>
      editingExisting && product
        ? product.images
            .map((image) => image.storage_path)
            .filter((path): path is string => Boolean(path))
        : [],
    [editingExisting, product],
  );
  const categoryNames = useMemo(
    () => new Map(categories.map((category) => [category.id, category.name])),
    [categories],
  );
  const productTypes = [...new Set([...PRODUCT_TYPES, form.product_type])].sort();

  const update = <K extends keyof ProductInput>(key: K, value: ProductInput[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => {
      const next = { ...current };
      delete next[key];
      return next;
    });
  };

  const updateVariant = <K extends keyof VariantInput>(
    index: number,
    key: K,
    value: VariantInput[K],
  ) => {
    setForm((current) => ({
      ...current,
      variants: current.variants.map((variant, variantIndex) =>
        variantIndex === index ? { ...variant, [key]: value } : variant,
      ),
    }));
    setErrors((current) => {
      const next = { ...current };
      delete next["variants"];
      return next;
    });
  };

  const updateImage = (index: number, values: Partial<ImageInput>) => {
    setForm((current) => ({
      ...current,
      images: current.images.map((image, imageIndex) =>
        imageIndex === index ? { ...image, ...values } : image,
      ),
    }));
  };

  const handleFiles = async (event: ChangeEvent<HTMLInputElement>, replaceIndex?: number) => {
    const files = [...(event.target.files ?? [])];
    event.target.value = "";
    if (files.length === 0) return;
    if (files.some((file) => !IMAGE_TYPES.has(file.type))) {
      toast.error("Use JPEG, PNG, WebP or AVIF images.");
      return;
    }
    if (files.some((file) => file.size > MAX_IMAGE_BYTES)) {
      toast.error("Each image must be 5 MB or smaller.");
      return;
    }

    setUploading(true);
    setUploadProgress(0);
    try {
      const {
        data: { session },
      } = await getSupabase().auth.getSession();
      if (!session) throw new Error("Your session has expired. Sign in again before uploading.");
      let lastIndex = replaceIndex ?? form.images.length;
      for (const file of files) {
        const extension =
          file.name
            .split(".")
            .pop()
            ?.toLowerCase()
            .replace(/[^a-z0-9]/g, "") || "jpg";
        const path = `${productId.current}/${crypto.randomUUID()}.${extension}`;
        await uploadWithProgress(file, path, session.access_token, setUploadProgress);
        const { data } = getSupabase().storage.from("product-images").getPublicUrl(path);
        const image: ImageInput = {
          url: data.publicUrl,
          storage_path: path,
          alt_text: form.name || file.name.replace(/\.[^.]+$/, ""),
          is_primary: replaceIndex === undefined && form.images.length === 0 && lastIndex === 0,
        };
        setForm((current) => {
          const images = [...current.images];
          if (replaceIndex !== undefined) images[replaceIndex] = image;
          else images.push(image);
          if (!images.some((item) => item.is_primary) && images[0]) images[0]!.is_primary = true;
          return { ...current, images };
        });
        lastIndex += 1;
      }
      toast.success(files.length === 1 ? "Image uploaded." : `${files.length} images uploaded.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The image upload failed.");
    } finally {
      setUploading(false);
    }
  };

  const removeImage = (index: number) => {
    setForm((current) => {
      const images = current.images.filter((_, imageIndex) => imageIndex !== index);
      if (!images.some((image) => image.is_primary) && images[0]) images[0]!.is_primary = true;
      return { ...current, images };
    });
  };

  const moveImage = (index: number, direction: -1 | 1) => {
    setForm((current) => {
      const destination = index + direction;
      if (destination < 0 || destination >= current.images.length) return current;
      const images = [...current.images];
      [images[index], images[destination]] = [images[destination]!, images[index]!];
      return { ...current, images };
    });
  };

  const setPrimaryImage = (index: number) => {
    setForm((current) => ({
      ...current,
      images: current.images.map((image, imageIndex) => ({
        ...image,
        is_primary: imageIndex === index,
      })),
    }));
  };

  const handleClose = async () => {
    if (saving || uploading || closing) return;
    setClosing(true);
    const paths = form.images
      .map((image) => image.storage_path)
      .filter((path): path is string => Boolean(path))
      .filter((path) => !initialStoragePaths.includes(path));
    await cleanupUnreferencedImages(paths);
    onCancel();
  };

  const handleSubmit = async () => {
    const parsed = productInputSchema.safeParse(form);
    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "form");
        if (!nextErrors[key]) nextErrors[key] = issue.message;
      }
      setErrors(nextErrors);
      toast.error("Review the highlighted product fields.");
      return;
    }

    setSaving(true);
    try {
      const id = await saveProduct(productId.current, parsed.data);
      const currentPaths = new Set(form.images.map((image) => image.storage_path).filter(Boolean));
      const removedInitialPaths = initialStoragePaths.filter((path) => !currentPaths.has(path));
      const cleaned = await cleanupUnreferencedImages(removedInitialPaths);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["admin", "products"] }),
        queryClient.invalidateQueries({ queryKey: ["admin", "product-stats"] }),
        queryClient.invalidateQueries({ queryKey: ["admin", "product", id] }),
        queryClient.invalidateQueries({ queryKey: ["admin", "dashboard-summary"] }),
        queryClient.invalidateQueries({ queryKey: ["admin", "brands"] }),
        queryClient.invalidateQueries({ queryKey: ["admin", "brand-stats"] }),
        queryClient.invalidateQueries({ queryKey: ["admin", "brand-products"] }),
      ]);
      if (!cleaned) toast.warning("Product saved, but an unused image file could not be removed.");
      toast.success(
        editingExisting
          ? "Product updated."
          : "Product created as a draft or with the selected status.",
      );
      onSaved(id);
    } catch (error) {
      const message = error instanceof Error ? error.message : "The product could not be saved.";
      if (message.toLowerCase().includes("products_slug_key")) {
        setErrors((current) => ({ ...current, slug: "Another product already uses this slug." }));
      } else if (message.toLowerCase().includes("product_variants_sku_key")) {
        setErrors((current) => ({
          ...current,
          variants: "Another product already uses one of these SKUs.",
        }));
      }
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary">Catalog</p>
          <h2 className="mt-1 font-display text-3xl">
            {duplicate ? "Duplicate product" : editingExisting ? "Edit product" : "Add product"}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {duplicate
              ? "Review the draft copy before saving it."
              : "Catalog, pricing, media and inventory in one place."}
          </p>
        </div>
        <Badge variant="outline" className="w-fit capitalize">
          {form.status}
        </Badge>
      </header>

      <div className="space-y-5">
        {Object.keys(errors).length > 0 && (
          <div
            role="alert"
            className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive"
          >
            Please correct the highlighted fields before saving.
          </div>
        )}

        <EditorSection
          number="01"
          title="Basic information"
          description="What customers and your team will see."
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Product name" error={errors["name"]}>
              <Input
                value={form.name}
                onChange={(event) => {
                  update("name", event.target.value);
                  if (!slugTouched) update("slug", slugify(event.target.value));
                }}
                placeholder="Everyday oversized hoodie"
                aria-invalid={Boolean(errors["name"])}
              />
            </Field>
            <Field
              label="URL slug"
              error={errors["slug"]}
              hint="Lowercase letters, numbers and hyphens."
            >
              <Input
                value={form.slug}
                onChange={(event) => {
                  setSlugTouched(true);
                  update("slug", slugify(event.target.value));
                }}
                placeholder="everyday-oversized-hoodie"
                aria-invalid={Boolean(errors["slug"])}
              />
            </Field>
            <Field
              label="Product type"
              error={errors["product_type"]}
              hint="Choose a suggestion or type a new one."
            >
              <Input
                list="product-type-suggestions"
                value={form.product_type}
                onChange={(event) => update("product_type", event.target.value)}
              />
              <datalist id="product-type-suggestions">
                {productTypes.map((type) => (
                  <option key={type} value={type} />
                ))}
              </datalist>
            </Field>
            <Field label="Product status">
              <Select
                value={form.status}
                onValueChange={(value) => update("status", value as ProductStatus)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="draft">Draft — hidden from shoppers</SelectItem>
                  <SelectItem value="published">Active — visible to shoppers</SelectItem>
                  <SelectItem value="archived">Archived — unavailable</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field
              label="Short description"
              error={errors["short_description"]}
              hint={`${form.short_description.length}/300 characters`}
              className="sm:col-span-2"
            >
              <Textarea
                rows={2}
                value={form.short_description}
                onChange={(event) => update("short_description", event.target.value)}
                placeholder="A concise summary for catalog cards."
              />
            </Field>
            <Field label="Full description" className="sm:col-span-2">
              <Textarea
                rows={6}
                value={form.description}
                onChange={(event) => update("description", event.target.value)}
                placeholder="Fabric, fit, care, measurements and other useful details."
              />
            </Field>
          </div>
        </EditorSection>

        <EditorSection
          number="02"
          title="Organization"
          description="Categories and brands come directly from your Supabase catalog."
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Category">
              <Select
                value={form.category_id}
                onValueChange={(value) => update("category_id", value)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="No category" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No category</SelectItem>
                  {categories.map((category) => (
                    <SelectItem key={category.id} value={category.id}>
                      {category.parent_id && categoryNames.get(category.parent_id)
                        ? `${categoryNames.get(category.parent_id)} / ${category.name}`
                        : category.name}
                      {category.is_active ? "" : " (inactive)"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field
              label="Brand"
              hint="Optional. Inactive brands remain assigned to existing products."
            >
              <Select value={form.brand_id} onValueChange={(value) => update("brand_id", value)}>
                <SelectTrigger aria-label="Brand">
                  <SelectValue placeholder="No brand" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No brand</SelectItem>
                  {brands.map((brand) => (
                    <SelectItem key={brand.id} value={brand.id}>
                      {brand.name}
                      {brand.is_active ? "" : " (inactive)"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>
        </EditorSection>

        <EditorSection
          number="03"
          title="Pricing"
          description="Amounts are stored as numbers, never display strings."
        >
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Regular price" error={errors["regular_price"]}>
              <Input
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                value={form.regular_price}
                onChange={(event) => update("regular_price", event.target.value)}
                placeholder="2500.00"
              />
            </Field>
            <Field label="Sale price" error={errors["sale_price"]} hint="Leave empty for no sale.">
              <Input
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                value={form.sale_price}
                onChange={(event) => update("sale_price", event.target.value)}
              />
            </Field>
            <Field label="Cost price" error={errors["cost_price"]} hint="Internal only.">
              <Input
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                value={form.cost_price}
                onChange={(event) => update("cost_price", event.target.value)}
              />
            </Field>
            <Field label="Currency" error={errors["currency"]}>
              <Input
                maxLength={3}
                value={form.currency}
                onChange={(event) =>
                  update("currency", event.target.value.toUpperCase().replace(/[^A-Z]/g, ""))
                }
              />
            </Field>
          </div>
        </EditorSection>

        <EditorSection
          number="04"
          title="Product images"
          description="JPEG, PNG, WebP or AVIF · 5 MB each · first marked image is featured."
        >
          <input
            ref={fileInput}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/avif"
            multiple
            className="hidden"
            onChange={(event) => void handleFiles(event)}
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInput.current?.click()}
            className="flex w-full flex-col items-center justify-center rounded-2xl border border-dashed border-primary/30 bg-primary/5 px-5 py-7 text-center transition-colors hover:bg-primary/10 disabled:opacity-60"
          >
            {uploading ? (
              <LoaderCircle className="size-6 animate-spin text-primary" />
            ) : (
              <Upload className="size-6 text-primary" />
            )}
            <span className="mt-2 text-sm font-semibold">
              {uploading ? "Uploading to Supabase Storage" : "Upload product images"}
            </span>
            <span className="mt-1 text-xs text-muted-foreground">
              Main image and gallery images
            </span>
          </button>
          {uploading && (
            <Progress
              value={uploadProgress}
              className="mt-3"
              aria-label={`Upload ${uploadProgress}% complete`}
            />
          )}
          {form.images.length === 0 ? (
            <div className="mt-4 flex items-center justify-center gap-2 rounded-xl bg-muted/50 py-5 text-sm text-muted-foreground">
              <ImageIcon className="size-4" /> No images added yet.
            </div>
          ) : (
            <ul className="mt-4 space-y-3">
              {form.images.map((image, index) => (
                <li
                  key={`${image.url}-${index}`}
                  className="grid grid-cols-[72px_minmax(0,1fr)] gap-3 rounded-xl border p-3 sm:grid-cols-[88px_minmax(0,1fr)_auto]"
                >
                  <img
                    src={image.url}
                    alt={image.alt_text || "Product upload"}
                    className="size-[72px] rounded-lg object-cover sm:size-[88px]"
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      {image.is_primary && (
                        <Badge className="gap-1">
                          <Star className="size-3 fill-current" /> Featured
                        </Badge>
                      )}
                      <span className="text-xs text-muted-foreground">Position {index + 1}</span>
                    </div>
                    <Input
                      className="mt-2 h-8 text-xs"
                      value={image.alt_text}
                      onChange={(event) => updateImage(index, { alt_text: event.target.value })}
                      aria-label={`Alternative text for image ${index + 1}`}
                      placeholder="Describe this image"
                    />
                    <div className="mt-2 flex flex-wrap gap-1 sm:hidden">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={index === 0}
                        onClick={() => moveImage(index, -1)}
                      >
                        Move up
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setPrimaryImage(index)}
                      >
                        Set featured
                      </Button>
                    </div>
                  </div>
                  <div className="col-span-2 flex flex-wrap items-center justify-end gap-1 sm:col-span-1 sm:flex-col">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={index === 0}
                      onClick={() => moveImage(index, -1)}
                      aria-label="Move image up"
                    >
                      <ArrowUp className="size-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={index === form.images.length - 1}
                      onClick={() => moveImage(index, 1)}
                      aria-label="Move image down"
                    >
                      <ArrowDown className="size-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={image.is_primary}
                      onClick={() => setPrimaryImage(index)}
                      aria-label="Set featured image"
                    >
                      <Star
                        className={cn("size-4", image.is_primary && "fill-current text-primary")}
                      />
                    </Button>
                    <label className="inline-flex h-8 cursor-pointer items-center justify-center rounded-md px-3 text-xs font-medium hover:bg-accent">
                      Replace
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/avif"
                        className="hidden"
                        disabled={uploading}
                        onChange={(event) => void handleFiles(event, index)}
                      />
                    </label>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => removeImage(index)}
                      aria-label="Remove image"
                    >
                      <X className="size-4" />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </EditorSection>

        <EditorSection
          number="05"
          title="Inventory & variants"
          description="SKU, stock and options remain at variant level; every stock correction is logged."
        >
          {errors["variants"] && (
            <p className="mb-3 text-sm text-destructive">{errors["variants"]}</p>
          )}
          <div className="space-y-4">
            {form.variants.map((variant, index) => (
              <div
                key={variant.id ?? `new-${index}`}
                className={cn("rounded-xl border p-4", !variant.is_active && "opacity-70")}
              >
                <div className="mb-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold">
                      {form.variants.length === 1 ? "Product inventory" : `Variant ${index + 1}`}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {variant.id ? "Existing variant" : "New variant"}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Label htmlFor={`active-${index}`} className="text-xs">
                      Available
                    </Label>
                    <Switch
                      id={`active-${index}`}
                      checked={variant.is_active}
                      onCheckedChange={(checked) => updateVariant(index, "is_active", checked)}
                    />
                    {form.variants.length > 1 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`Remove variant ${index + 1}`}
                        onClick={() =>
                          update(
                            "variants",
                            form.variants.filter((_, variantIndex) => variantIndex !== index),
                          )
                        }
                      >
                        <Trash2 className="size-4 text-destructive" />
                      </Button>
                    )}
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <Field label="SKU">
                    <Input
                      value={variant.sku}
                      onChange={(event) =>
                        updateVariant(index, "sku", event.target.value.toUpperCase())
                      }
                      placeholder="AND-HOD-BLK-M"
                    />
                  </Field>
                  <Field label="Barcode">
                    <Input
                      value={variant.barcode}
                      onChange={(event) => updateVariant(index, "barcode", event.target.value)}
                      placeholder="Optional"
                    />
                  </Field>
                  <Field label="Color">
                    <Input
                      value={variant.color}
                      onChange={(event) => updateVariant(index, "color", event.target.value)}
                      placeholder="Black"
                    />
                  </Field>
                  <Field label="Size">
                    <Input
                      value={variant.size}
                      onChange={(event) => updateVariant(index, "size", event.target.value)}
                      placeholder="M"
                    />
                  </Field>
                  <Field label="Price override" hint="Optional">
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      value={variant.price_override}
                      onChange={(event) =>
                        updateVariant(index, "price_override", event.target.value)
                      }
                    />
                  </Field>
                  <Field label="Stock quantity" hint="Whole units; cannot be negative.">
                    <Input
                      type="number"
                      min="0"
                      step="1"
                      value={variant.stock_quantity}
                      disabled={!variant.track_inventory}
                      onChange={(event) =>
                        updateVariant(index, "stock_quantity", event.target.value)
                      }
                    />
                  </Field>
                  <Field label="Low-stock alert">
                    <Input
                      type="number"
                      min="0"
                      step="1"
                      value={variant.low_stock_threshold}
                      disabled={!variant.track_inventory}
                      onChange={(event) =>
                        updateVariant(index, "low_stock_threshold", event.target.value)
                      }
                    />
                  </Field>
                </div>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <label className="flex items-center justify-between gap-3 rounded-lg bg-muted/50 px-3 py-2 text-xs">
                    <span>
                      <span className="block font-semibold">Track inventory</span>
                      <span className="text-muted-foreground">
                        Include this item in stock totals.
                      </span>
                    </span>
                    <Switch
                      checked={variant.track_inventory}
                      onCheckedChange={(checked) =>
                        updateVariant(index, "track_inventory", checked)
                      }
                    />
                  </label>
                  <label className="flex items-center justify-between gap-3 rounded-lg bg-muted/50 px-3 py-2 text-xs">
                    <span>
                      <span className="block font-semibold">Allow backorders</span>
                      <span className="text-muted-foreground">
                        Permit orders at zero; stock still never goes negative.
                      </span>
                    </span>
                    <Switch
                      checked={variant.allow_backorders}
                      onCheckedChange={(checked) =>
                        updateVariant(index, "allow_backorders", checked)
                      }
                    />
                  </label>
                </div>
              </div>
            ))}
          </div>
          <Button
            type="button"
            variant="outline"
            className="mt-4"
            onClick={() => update("variants", [...form.variants, emptyVariant()])}
          >
            <Plus className="size-4" /> Add another variant
          </Button>
          <p className="mt-3 text-xs text-muted-foreground">
            Option-group management and automatic combination generation belong to the later
            Variants & Options module.
          </p>
        </EditorSection>

        <EditorSection
          number="06"
          title="Search & sharing"
          description="Optional search metadata; the product slug is edited above."
        >
          <div className="space-y-4">
            <Field
              label="SEO title"
              error={errors["seo_title"]}
              hint={`${form.seo_title.length}/70 characters · aim for 30–60`}
            >
              <Input
                value={form.seo_title}
                onChange={(event) => update("seo_title", event.target.value)}
                placeholder={form.name || "Product title"}
              />
            </Field>
            <Field
              label="Meta description"
              error={errors["seo_description"]}
              hint={`${form.seo_description.length}/170 characters · aim for 50–160`}
            >
              <Textarea
                rows={3}
                value={form.seo_description}
                onChange={(event) => update("seo_description", event.target.value)}
                placeholder="A clear product summary for search results."
              />
            </Field>
          </div>
        </EditorSection>
      </div>

      <div className="flex items-center justify-between gap-3 border-t py-4">
        <p className="hidden text-xs text-muted-foreground sm:block">
          Changes are validated again by Supabase.
        </p>
        <div className="flex flex-1 justify-end gap-2 sm:flex-none">
          <Button
            type="button"
            variant="outline"
            disabled={saving || closing}
            onClick={() => void handleClose()}
          >
            Cancel
          </Button>
          <Button
            type="button"
            disabled={saving || uploading || closing}
            onClick={() => void handleSubmit()}
          >
            {saving ? <LoaderCircle className="size-4 animate-spin" /> : null}
            {saving
              ? "Saving…"
              : duplicate
                ? "Save duplicate"
                : editingExisting
                  ? "Save changes"
                  : "Create product"}
          </Button>
        </div>
      </div>
    </div>
  );
}
