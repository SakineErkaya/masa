import { PageSkeleton } from "@/shared/ui";

export function MenuLoading() {
  return <PageSkeleton hasAction hasTabs tallRows rowCount={8} />;
}
