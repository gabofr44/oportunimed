// =====================================================================
// sitemap.xml — lista de páginas para buscadores (Google, Bing).
// Se arma desde el catálogo local, así que siempre está completo.
// =====================================================================
import type { MetadataRoute } from "next";
import { OPPORTUNITIES, SITE_URL } from "@/lib/catalog";

export const revalidate = 86400;

export default function sitemap(): MetadataRoute.Sitemap {
  const pages = ["", "/oportunidades", "/calendario", "/mapa", "/para-ti", "/alertas", "/historias", "/como-postular", "/verificacion", "/privacidad"];
  return [
    ...pages.map((p) => ({ url: `${SITE_URL}${p}`, changeFrequency: "daily" as const, priority: p === "" ? 1 : 0.7 })),
    ...OPPORTUNITIES.map((o) => ({
      url: `${SITE_URL}/oportunidades/${o.slug}`,
      lastModified: new Date(o.checkedAt),
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
  ];
}
