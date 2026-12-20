// robots.txt — permite indexar todo menos las páginas personales y la API.
import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/catalog";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/api/", "/guardados", "/comparar"] }],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
