import type { MetadataRoute } from "next";

// Required for metadata routes under output: export.
export const dynamic = "force-static";

const BASE = "https://vibeslop.ceo";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: `${BASE}/`,
      changeFrequency: "weekly",
      priority: 1,
    },
  ];
}
