import { pageMetadata } from "@/lib/pages";
import { SubscribeView } from "@/views/TextPages";

export const metadata = pageMetadata("en", "subscribe");
export default function Page() {
  return <SubscribeView locale="en" />;
}
