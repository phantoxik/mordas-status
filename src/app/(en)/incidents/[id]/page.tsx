import { incidentMetadata, incidentStaticParams } from "@/lib/pages";
import { IncidentDetail } from "@/views/IncidentViews";

export const dynamicParams = false;
export const generateStaticParams = incidentStaticParams;
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  return incidentMetadata("en", (await params).id);
}
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <IncidentDetail locale="en" id={(await params).id} />;
}
