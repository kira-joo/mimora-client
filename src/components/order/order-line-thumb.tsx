"use client";

import { useState } from "react";
import { ImageOff } from "lucide-react";

/** The box is fixed, so a row is exactly as tall with a picture, a placeholder or a failed load. */
const BOX = "flex size-14 flex-none items-center justify-center overflow-hidden border border-line bg-surface";

/**
 * A line's product picture on the order page: a fixed square, the image contained (never cropped or stretched), and a
 * neutral placeholder when there is none or it fails to load. The name beside it carries the meaning, so the picture is
 * decorative (`alt=""`). A plain `<img>`: the URL is whatever host the merchant's media uses.
 */
export function OrderLineThumb({ imageUrl }: { imageUrl?: string }) {
  // Keyed by URL: a different image gets a fresh chance even after an earlier one failed.
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const usable = typeof imageUrl === "string" && imageUrl.length > 0 && failedUrl !== imageUrl;
  return (
    <span className={BOX} data-testid="order-line-thumb">
      {usable ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={imageUrl} alt="" width={56} height={56} loading="lazy" decoding="async" referrerPolicy="no-referrer" className="size-full object-contain" onError={() => setFailedUrl(imageUrl)} />
      ) : (
        <ImageOff className="size-5 text-ink-muted" aria-hidden="true" data-testid="order-line-thumb-placeholder" />
      )}
    </span>
  );
}
