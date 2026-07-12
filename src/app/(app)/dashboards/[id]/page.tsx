import { DashboardEditor } from "@/components/dashboard/dashboard-editor";

export default function DashboardPage({ params }: { params: { id: string } }) {
  return <DashboardEditor dashboardId={params.id} />;
}
