import type { Metadata } from "next";
import { NotFoundBody } from "@/components/NotFoundBody";
import { SiteShell } from "@/components/SiteShell";
import { interLatin } from "@/lib/font";

export const metadata: Metadata = {
  title: "404 – MORDAS Status",
  robots: { index: false, follow: true },
};

export default function GlobalNotFound() {
  return (
    <SiteShell locale="en" fontClass={interLatin.variable}>
      <NotFoundBody />
    </SiteShell>
  );
}
