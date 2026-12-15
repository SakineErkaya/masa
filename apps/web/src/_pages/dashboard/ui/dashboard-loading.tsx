import { PageSkeleton } from "@/shared/ui";

export function DashboardLoading() {
  return <PageSkeleton hasCharts rowCount={5} />;
}
