import type { Metadata } from "next";
import { TokenView } from "@/views/TextPages";

export const metadata: Metadata = { title: { absolute: "MORDAS Status" }, robots: { index: false, follow: false } };
export default function Page() {
  return <TokenView locale="en" kind="unsubscribe" />;
}
