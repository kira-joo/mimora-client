import type { Locale } from "@/i18n/routing";

type NamedLine = { kind?: "CUSTOM"; customName?: { ar?: string; en?: string }; productName: string };

/** A staff-added line that is not a catalog product: no sku, product or variant, and a picture only when the store gave it one (possibly a link on any host); never returnable, reviewable or re-orderable. */
export const isCustomLine = (line: { kind?: string }): boolean => line.kind === "CUSTOM";

/** The line's name in the page language. A custom line prefers its own name in `locale`, then the other language, then the server-resolved `productName`. */
export function lineDisplayName(line: NamedLine, locale: Locale): string {
  if (!isCustomLine(line)) return line.productName;
  const other = locale === "ar" ? "en" : "ar";
  return line.customName?.[locale]?.trim() || line.customName?.[other]?.trim() || line.productName;
}
