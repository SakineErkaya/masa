import { Skeleton } from "@repo/ui/components/skeleton";

const times = (count: number) => Array.from({ length: count }, (_, index) => index);

// Same frame as the floor page (header, cards, tabs, plan), so nothing jumps
export function FloorLoading() {
  return (
    <main aria-busy className="grid gap-6">
      <p role="status" className="sr-only">
        Yükleniyor
      </p>
      <div className="grid max-w-2xl gap-1.5">
        <Skeleton className="my-1 h-6 w-40" />
        <Skeleton className="h-5 w-96 max-w-full" />
        <div className="mt-1 grid gap-1.5">
          {times(2).map((i) => (
            <Skeleton key={i} className="h-4 w-96 max-w-full" />
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {times(4).map((i) => (
          <Skeleton key={i} className="h-24 rounded-xl" />
        ))}
      </div>
      <div className="grid gap-3">
        <Skeleton className="h-9 w-56 rounded-lg" />
        <div className="rounded-xl border bg-muted/40 p-3 sm:p-5">
          <Skeleton className="mx-auto aspect-[24/16] w-full max-w-[min(100%,calc((100dvh-12rem)*1.5))] rounded-lg" />
        </div>
      </div>
    </main>
  );
}
