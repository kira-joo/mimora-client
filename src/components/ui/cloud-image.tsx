"use client";

import Image, { type ImageProps } from "next/image";
import { cloudinaryLoader } from "@/lib/images/cloudinary-loader";

/**
 * `next/image` for every REMOTE image (merchant photographs on Cloudinary). The loader is a function, which cannot
 * be passed from a Server Component to `next/image`, so this thin client wrapper owns it. The browser then fetches
 * the right width from Cloudinary directly and Vercel's optimiser never sees these images (next.config.ts has no
 * `remotePatterns`, so a stray remote `<Image>` fails loudly instead of billing). Static, local images keep the
 * default optimiser and do not use this.
 */
export function CloudImage(props: Omit<ImageProps, "loader">) {
  // eslint-disable-next-line jsx-a11y/alt-text -- `alt` is part of `props`, required by ImageProps.
  return <Image {...props} loader={cloudinaryLoader} />;
}
