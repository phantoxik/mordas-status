import { pageMetadata } from "@/lib/pages";
import { SubscribeView } from "@/views/TextPages";

export const metadata = pageMetadata("lt", "subscribe");
export default function Page() {
  return <SubscribeView locale="lt" />;
}
