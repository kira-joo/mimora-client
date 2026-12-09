import type { MetadataRoute } from "next";
import { siteOrigin } from "@/lib/config/site-origin";

/**
 * Index the catalog; keep transactional, account and API routes out (MDS §21). The products-with-a-query-string pattern
 * blocks every filtered, sorted or paginated listing URL (they are `noindex` anyway, and crawlers otherwise spend backend
 * reads on each combination); the unfiltered listings and every product page stay crawlable.
 */
export default function robots(): MetadataRoute.Robots {
  const origin = siteOrigin();
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/api/", "/*/products?", "/*/cart", "/*/checkout", "/*/account", "/*/orders/", "/*/login", "/*/signup", "/*/search"] }],
    ...(origin ? { sitemap: `${origin}/sitemap.xml` } : {}),
  };
}
