import type { Metadata, Viewport } from "next";
import { SiteShell } from "@/components/SiteShell";
import { site } from "@/content/site";
import { interLatin } from "@/lib/font";

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  applicationName: "MORDAS Status",
  formatDetection: { telephone: false, email: false, address: false },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, "max-snippet": -1, "max-image-preview": "large", "max-video-preview": -1 } },
};

export const viewport: Viewport = { themeColor: "#020204" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <SiteShell locale="en" fontClass={interLatin.variable}>{children}</SiteShell>;
}
