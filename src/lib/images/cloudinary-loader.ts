/*
 * The image loader for merchant photographs, which live on Cloudinary
 * (ImageAsset.provider "cloudinary"). Cloudinary already resizes and re-encodes
 * on request, so letting Vercel's optimiser fetch, transform and cache the same
 * pixels a second time only bills for the privilege. This asks Cloudinary for the
 * right width directly (`f_auto` = AVIF/WebP/JPEG by the browser's Accept header,
 * `q_auto` = perceptual quality, `c_limit` = shrink only, never upscale) and the
 * browser fetches it from Cloudinary's CDN.
 *
 * Pure and framework-free so it is unit-tested; a function cannot cross the
 * server → client boundary, so components use `<CloudImage>` (ui/cloud-image.tsx).
 *
 * Deliberately conservative: anything that is not a plain Cloudinary delivery URL is
 * returned untouched — a wrong transform on a URL we do not understand is worse than an
 * unoptimised one.
 */
const UPLOAD = /^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(.+)$/;

/**
 * Whether the first path segment after `/upload/` is already a transformation
 * (`w_400`, `f_auto,q_auto`, `c_fill,w_100`, `t_named`) rather than a version
 * (`v1712345678`) or the start of the public id. A transformation is never the last
 * segment, and either holds a comma or starts with a short parameter key and an
 * underscore. A folder that happens to look like that (`my_folder/…`) is treated as a
 * transformation too — the safe direction: the image is then served as uploaded.
 */
function isTransformationSegment(segment: string, isLast: boolean): boolean {
  if (isLast) return false;
  if (/^v\d+$/.test(segment)) return false;
  return segment.includes(",") || /^[a-z]{1,3}_/.test(segment);
}

export function cloudinaryLoader({ src, width }: { src: string; width: number; quality?: number }): string {
  const match = UPLOAD.exec(src);
  if (!match) return src;
  const [, prefix, rest] = match;
  const segments = rest.split("/");
  if (isTransformationSegment(segments[0], segments.length === 1)) return src;
  return `${prefix}f_auto,q_auto,c_limit,w_${width}/${rest}`;
}
