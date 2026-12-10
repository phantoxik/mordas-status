import { incidentMetadata, incidentStaticParams } from "@/lib/pages";
import { IncidentDetail } from "@/views/IncidentViews";

export const dynamicParams = false;
export const generateStaticParams = incidentStaticParams;
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  return incidentMetadata("lt", (await params).id);
}
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <IncidentDetail locale="lt" id={(await params).id} />;
}
