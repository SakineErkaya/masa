import { Skeleton } from "@repo/ui/components/skeleton";

const times = (count: number) => Array.from({ length: count }, (_, index) => index);

// Same frame as the cash desk (header, tables, bill, payment panel), so nothing jumps
export function BillingLoading() {
  return (
    <main aria-busy className="grid gap-6">
      <p role="status" className="sr-only">
        Yükleniyor
      </p>
      <div className="grid max-w-2xl gap-1.5">
        <Skeleton className="my-1 h-6 w-32" />
        <Skeleton className="h-5 w-80 max-w-full" />
        <div className="mt-1 grid gap-1.5">
          {times(3).map((i) => (
            <Skeleton key={i} className="h-4 w-96 max-w-full" />
          ))}
        </div>
      </div>
      <div className="grid gap-6 2xl:grid-cols-[13rem_minmax(0,1fr)]">
        <div className="flex gap-1.5 2xl:grid 2xl:content-start 2xl:rounded-xl 2xl:bg-muted 2xl:p-2.5">
          {times(5).map((i) => (
            <Skeleton key={i} className="h-14 w-40 shrink-0 2xl:w-full" />
          ))}
        </div>
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_19rem] xl:grid-cols-[minmax(0,1fr)_21rem]">
          <div className="grid content-start gap-3">
            <Skeleton className="h-12 w-full" />
            {times(7).map((i) => (
              <Skeleton key={i} className="h-15 w-full" />
            ))}
          </div>
          <div className="grid content-start gap-3.5 lg:border-l lg:pl-6">
            <Skeleton className="h-28 w-full rounded-xl" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="mt-24 h-15 w-full rounded-xl" />
          </div>
        </div>
      </div>
    </main>
  );
}
