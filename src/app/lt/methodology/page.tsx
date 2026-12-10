import { pageMetadata } from "@/lib/pages";
import { MethodologyView } from "@/views/TextPages";

export const metadata = pageMetadata("lt", "methodology");
export default function Page() {
  return <MethodologyView locale="lt" />;
}
