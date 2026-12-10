import { pageMetadata } from "@/lib/pages";
import { MethodologyView } from "@/views/TextPages";

export const metadata = pageMetadata("en", "methodology");
export default function Page() {
  return <MethodologyView locale="en" />;
}
