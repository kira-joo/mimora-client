import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  // This repo's instructions live in CLAUDE.md; don't generate a second file on every `next dev`.
  agentRules: false,
  experimental: {
    agentUpgrade: "security",
  },
  images: {
    /*
     * Merchant photographs live on Cloudinary and are delivered by `cloudinaryLoader` straight from its CDN (every one goes
     * through `<CloudImage>`; a test pins that). There is DELIBERATELY no `remotePatterns`: no remote URL can reach
     * Vercel's optimiser, so a stray remote `<Image>` fails loudly in development instead of billing a second transformation.
     *
     * What remains on the optimiser is the app's own static, content-hashed assets (hero banners, wordmark): they never
     * change under a given URL, so they are cached for 31 days. The size lists are trimmed to the breakpoints the layouts
     * actually use — each extra width is another variant to generate (here) and to fetch (Cloudinary).
     */
    minimumCacheTTL: 2_678_400,
    deviceSizes: [640, 828, 1080, 1280, 1920],
    imageSizes: [64, 96, 128, 256, 384],
  },
};

export default withNextIntl(nextConfig);
