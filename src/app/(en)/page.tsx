import { pageMetadata } from "@/lib/pages";
import { HomeView } from "@/views/HomeView";

export const metadata = pageMetadata("en", "home");
export default function Page() {
  return <HomeView locale="en" />;
}
