import { pageMetadata } from "@/lib/pages";
import { PrivacyView } from "@/views/TextPages";

export const metadata = pageMetadata("en", "privacy");
export default function Page() {
  return <PrivacyView locale="en" />;
}
