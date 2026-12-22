import { PageSkeleton } from "@/shared/ui";

// Header with its button, three cards, a short list
export function DevicesLoading() {
  return <PageSkeleton hasAction rowCount={3} />;
}
