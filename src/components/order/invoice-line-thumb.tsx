"use client";

import { useState } from "react";
import { ImageOff } from "lucide-react";

/** The thumbnail box is fixed, so a row is exactly as tall with a picture, a placeholder or a failed load. */
const BOX = "invoice-thumb flex size-11 flex-none items-center justify-center overflow-hidden border border-black/15 bg-black/5";

/**
 * A line's product picture on the invoice: a fixed square, the image contained (never cropped or stretched), and a
 * neutral placeholder when there is no image or it fails to load. The image is a plain `<img>` and loads eagerly — an
 * invoice is printed, and a lazy image below the fold would be missing from the paper. The name beside it carries the
 * meaning, so the picture is decorative (`alt=""`).
 */
export function InvoiceLineThumb({ imageUrl }: { imageUrl?: string }) {
  // Keyed by URL: a different image gets a fresh chance even after an earlier one failed.
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const usable = typeof imageUrl === "string" && imageUrl.length > 0 && failedUrl !== imageUrl;
  return (
    <span className={BOX} data-testid="invoice-line-thumb">
      {usable ? (
        // The URL is whatever image host the merchant's media uses; the invoice is printed from it, so next/image's optimiser is not wanted here.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={imageUrl} alt="" width={44} height={44} loading="eager" decoding="async" referrerPolicy="no-referrer" className="size-full object-contain" onError={() => setFailedUrl(imageUrl)} />
      ) : (
        <ImageOff className="size-5 text-black/40" aria-hidden="true" data-testid="invoice-line-thumb-placeholder" />
      )}
    </span>
  );
}
