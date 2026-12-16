import { PageSkeleton } from "@/shared/ui";

export function OrdersLoading() {
  return <PageSkeleton hasAction rowCount={6} />;
}
