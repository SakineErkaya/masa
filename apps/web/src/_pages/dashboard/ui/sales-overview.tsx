import { formatKurus } from "@repo/shared/money";
import { sampleSales } from "../model/sample-sales";
import { changePercent, splitPeriods, total, type Measure } from "../model/sales";
import { ChartCard } from "./chart-card";
import { RevenueChart } from "./revenue-chart";
import { weekColors } from "./week-colors";
import { WeeklySalesChart } from "./weekly-sales-chart";

// Every restaurant is in Turkey for now; use Restaurant.timezone once the session carries it
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul" }).format(new Date());

export function SalesOverview() {
  const days = sampleSales(today(), 60);
  const month = splitPeriods(days, 30);
  const week = splitPeriods(days, 7);
  const change = (period: typeof month, measure: Measure) =>
    changePercent(total(period.current, measure), total(period.previous, measure));

  return (
    <section aria-labelledby="sales-title" className="grid gap-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h2 id="sales-title" className="text-lg font-semibold tracking-tight">
          Satışlar
        </h2>
        <span className="rounded-full border border-dashed border-ring px-2.5 py-0.5 text-xs font-medium">Örnek veri</span>
        <p className="text-sm text-muted-foreground">Sipariş alma açılınca burada gerçek satışların görünecek.</p>
      </div>

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-3">
        <div className="grid xl:col-span-2">
          <ChartCard
            title="Ciro, son 30 gün"
            value={formatKurus(total(month.current, "revenueKurus"))}
            change={change(month, "revenueKurus")}
            comparedTo="Önceki 30 güne göre"
            days={month.current}
            formatValue={(day) => formatKurus(day.revenueKurus)}
          >
            <RevenueChart days={month.current} />
          </ChartCard>
        </div>
        <ChartCard
          title="Haftalık satış, son 7 gün"
          value={`${total(week.current, "checkCount")} adisyon`}
          change={change(week, "checkCount")}
          comparedTo="Önceki haftaya göre"
          days={week.current}
          formatValue={(day) => `${day.checkCount} adisyon`}
          legend={
            <ul className="grid gap-1 text-xs text-muted-foreground">
              <LegendItem color={weekColors.current}>Bu hafta</LegendItem>
              <LegendItem color={weekColors.previous}>Önceki hafta</LegendItem>
            </ul>
          }
        >
          <WeeklySalesChart current={week.current} previous={week.previous} />
        </ChartCard>
      </div>
    </section>
  );
}

function LegendItem({ color, children }: { color: string; children: string }) {
  return (
    <li className="flex items-center gap-1.5">
      <span aria-hidden className={`size-2.5 rounded-xs ${color}`} />
      {children}
    </li>
  );
}
