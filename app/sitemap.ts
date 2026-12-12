import type { MetadataRoute } from "next";
import { siteOrigin } from "@/lib/site";

// Required for metadata routes under output: export.
export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: `${siteOrigin}/` }, { url: `${siteOrigin}/about/` }];
}
