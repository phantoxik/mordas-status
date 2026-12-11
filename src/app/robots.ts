import type { MetadataRoute } from "next";
import { site } from "@/content/site";

export const dynamic = "force-static";

/** Leidžiame paieškos sistemoms ir AI asistentų robotams skaityti viešą informaciją (kaip mordas.lt). Prenumeratos patvirtinimo puslapiai – ne. */
const AI_CRAWLERS = [
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "ClaudeBot",
  "Claude-SearchBot",
  "Claude-User",
  "PerplexityBot",
  "Perplexity-User",
  "Google-Extended",
  "Applebot-Extended",
  "Bingbot",
  "CCBot",
];

const PRIVATE = ["/subscribe/confirm/", "/subscribe/unsubscribe/", "/lt/subscribe/confirm/", "/lt/subscribe/unsubscribe/"];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: PRIVATE }, ...AI_CRAWLERS.map((userAgent) => ({ userAgent, allow: "/", disallow: PRIVATE }))],
    sitemap: `${site.url}/sitemap.xml`,
  };
}
