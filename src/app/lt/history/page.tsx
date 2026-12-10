import { pageMetadata } from "@/lib/pages";
import { HistoryView } from "@/views/IncidentViews";

export const metadata = pageMetadata("lt", "history");
export default function Page() {
  return <HistoryView locale="lt" />;
}
