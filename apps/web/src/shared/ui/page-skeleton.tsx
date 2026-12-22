import { Skeleton } from "@repo/ui/components/skeleton";

const times = (count: number) => Array.from({ length: count }, (_, index) => index);

// What a panel page shows while its data is on the way. Same order and sizes as the real page
// (PageHeader, StatCards, DataTable), so nothing jumps when the content takes its place.
export function PageSkeleton({
  hasAction = false,
  // The sales section of the panel
  hasCharts = false,
  hasTabs = false,
  // Rows with a second line of text, like a product and its description
  tallRows = false,
  rowCount = 6,
}: {
  hasAction?: boolean;
  hasCharts?: boolean;
  hasTabs?: boolean;
  tallRows?: boolean;
  rowCount?: number;
}) {
  return (
    <main aria-busy className="grid grid-cols-1 gap-6">
      <p role="status" className="sr-only">
        Yükleniyor
      </p>

      <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-4">
        <div className="grid w-full max-w-2xl gap-1.5 sm:w-2/3">
          <Skeleton className="my-1 h-6 w-48" />
          <div>
            <Skeleton className="my-1 h-4 w-full max-w-96" />
            {/* Descriptions wrap to a second line on phones */}
            <Skeleton className="mt-2 mb-1 h-4 w-2/5 sm:hidden" />
          </div>
          <div className="mt-1 grid gap-0.5">
            <Skeleton className="my-1 h-3 w-4/5 max-w-88" />
            <Skeleton className="my-1 h-3 w-3/5 max-w-72" />
          </div>
        </div>
        {hasAction && <Skeleton className="h-9 w-28 rounded-lg" />}
      </div>

      {hasCharts && (
        <>
          <div className="grid gap-3">
            <Skeleton className="my-1 h-5 w-56" />
            <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
              {times(4).map((card) => (
                <div key={card} className="grid content-start gap-1 rounded-xl border bg-card p-4">
                  <Skeleton className="my-1 h-3 w-20" />
                  <Skeleton className="my-1 h-6 w-24" />
                  <Skeleton className="my-0.5 h-3 w-28" />
                </div>
              ))}
            </div>
            <div className="grid grid-cols-1 gap-3 xl:grid-cols-3">
              {["xl:col-span-2", ""].map((span) => (
                <div key={span} className={`grid gap-5 rounded-xl border bg-card p-4 ${span}`}>
                  <div className="grid gap-1">
                    <Skeleton className="my-1 h-3 w-28" />
                    <Skeleton className="my-1 h-6 w-40" />
                    <Skeleton className="my-0.5 h-3 w-36" />
                  </div>
                  <Skeleton className="h-54" />
                </div>
              ))}
            </div>
            {/* Best sellers and payment methods */}
            <div className="grid grid-cols-1 gap-3 xl:grid-cols-3">
              {["xl:col-span-2", ""].map((span) => (
                <div key={span} className={`grid content-start gap-4 rounded-xl border bg-card p-4 ${span}`}>
                  <Skeleton className="my-1 h-3 w-40" />
                  {times(3).map((row) => (
                    <Skeleton key={row} className="h-8" />
                  ))}
                </div>
              ))}
            </div>
          </div>
          <Skeleton className="-mb-2 mt-1 h-5 w-20" />
        </>
      )}

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {times(4).map((card) => (
          <div key={card} className="grid content-start gap-1 rounded-xl border bg-card p-4">
            <Skeleton className="my-1 h-3 w-20" />
            <Skeleton className="my-1 h-6 w-16" />
            <Skeleton className="my-0.5 h-3 w-24" />
          </div>
        ))}
      </div>

      <div className="rounded-xl border bg-card">
        <div className="flex items-center justify-between gap-2 p-3">
          <Skeleton className="h-8 max-w-sm flex-1 rounded-lg" />
          <Skeleton className="h-8 w-20 rounded-lg" />
        </div>
        {hasTabs && (
          <div className="flex gap-2 overflow-hidden px-3 pt-1 pb-3">
            {times(5).map((tab) => (
              <Skeleton key={tab} className="h-9 w-28 shrink-0 rounded-full" />
            ))}
          </div>
        )}
        <div className="divide-y divide-border/60 border-t">
          <div className="flex justify-between px-4 py-2">
            <Skeleton className="my-1 h-3 w-16" />
            <Skeleton className="my-1 h-3 w-16" />
          </div>
          {times(rowCount).map((row) => (
            <div key={row} className="flex items-center justify-between gap-4 px-4 py-3">
              <div className="grid flex-1 gap-0.5">
                <Skeleton className="my-1 h-4 w-32" />
                {tallRows && <Skeleton className="my-1 h-3 w-48 max-sm:hidden" />}
              </div>
              <Skeleton className="h-4 w-24 max-md:hidden" />
              <Skeleton className="h-4 w-16" />
              <Skeleton className="h-4 w-12" />
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
