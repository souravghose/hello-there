import { Package } from "lucide-react";
import { useState } from "react";

/** Shared image-left identity for inventory tables and stock operations. */
export function InventoryProduct({
  name,
  imageUrl,
  imageAlt,
}: {
  name: string;
  imageUrl: string | null;
  imageAlt: string | null;
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  return (
    <div className="flex min-w-0 items-center gap-3">
      {imageUrl && failedUrl !== imageUrl ? (
        <img
          src={imageUrl}
          alt={imageAlt || name}
          width={48}
          height={48}
          className="size-12 shrink-0 rounded-lg border bg-muted object-cover"
          loading="lazy"
          onError={() => setFailedUrl(imageUrl)}
        />
      ) : (
        <span
          role="img"
          aria-label={`No image for ${name}`}
          className="flex size-12 shrink-0 items-center justify-center rounded-lg border bg-muted text-muted-foreground"
        >
          <Package className="size-5" aria-hidden="true" />
        </span>
      )}
      <span className="min-w-0 font-medium">{name}</span>
    </div>
  );
}
