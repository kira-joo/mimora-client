import { ScopePage, scopeMetadata, scopeStaticParams } from "@/components/listing/scope-page";

// = CATALOG_LIVE_SECONDS (lib/cache/cache-policy.ts); segment config must be a literal — cache-policy.test.ts keeps them equal.
export const revalidate = 120;

export function generateStaticParams() {
  return scopeStaticParams("collection");
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale, slug } = await params;
  return scopeMetadata("collection", locale, slug);
}

export default function Page({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  return <ScopePage kind="collection" params={params} />;
}
