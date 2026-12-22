import { formatKurus } from "@repo/shared/money";
import type { SalesReport } from "@repo/shared/reporting";
import { StatCard, StatCards } from "@/shared/ui";
import { averageCheck, changePercent, splitPeriods, total, type Measure } from "../model/sales";
import { ChartCard } from "./chart-card";
import { PaymentMix } from "./payment-mix";
import { RevenueChart } from "./revenue-chart";
import { TopItems } from "./top-items";
import { weekColors } from "./week-colors";
import { WeeklySalesChart } from "./weekly-sales-chart";

const minutes = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 1 });

// Real sales from the reporting API: closed checks, VAT included, in the restaurant's days
export function SalesOverview({ report }: { report: SalesReport }) {
  const { days, today, prepTime } = report;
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
        <p className="text-sm text-muted-foreground">Kapanan masalardan, KDV dahil.</p>
      </div>

      <StatCards label="Satış özeti">
        <StatCard
          order={0}
          label="Bugün"
          value={formatKurus(today.revenueKurus)}
          hint={today.checkCount > 0 ? `${today.checkCount} masa kapandı` : "Bugün henüz masa kapanmadı"}
        />
        <StatCard
          order={1}
          label="Açık masa"
          value={String(today.openCheckCount)}
          hint={today.openCheckCount > 0 ? `${formatKurus(today.openTotalKurus)} sipariş edildi` : "Şu an açık masa yok"}
          href="/dashboard/floor"
        />
        <StatCard
          order={2}
          label="Ortalama hesap"
          value={formatKurus(averageCheck(month.current) ?? 0)}
          hint="Son 30 günde kapanan masa başına"
        />
        <StatCard
          order={3}
          label="Hazırlanma süresi"
          value={prepTime.medianMinutes === null ? "Yok" : `${minutes.format(prepTime.medianMinutes)} dk`}
          hint={prepTime.itemCount > 0 ? `Onaydan hazıra, ${prepTime.itemCount} tabağın ortası` : "Son 30 günde hazırlanan tabak yok"}
        />
      </StatCards>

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

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-3">
        <div className="grid xl:col-span-2">
          <TopItems items={report.topItems} />
        </div>
        <PaymentMix methods={report.paymentMethods} />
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
