import type { MetadataRoute } from "next";
import { site } from "@/content/site";

export const dynamic = "force-static";

/** Puslapis indeksuojamas (tai viešas informacinis puslapis). Prenumeratos patvirtinimo puslapiai – ne. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/subscribe/confirm/", "/subscribe/unsubscribe/", "/lt/subscribe/confirm/", "/lt/subscribe/unsubscribe/"] }],
    sitemap: `${site.url}/sitemap.xml`,
  };
}
