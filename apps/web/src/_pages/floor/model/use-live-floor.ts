"use client";

import type { Bills } from "@repo/shared/billing";
import type { Floor } from "@repo/shared/floor";
import type { StaffOrders } from "@repo/shared/ordering";
import { useEffect, useMemo, useState } from "react";
import { coalesce } from "@/shared/lib";
import { staffLive, useLiveUpdates } from "@/shared/realtime";
import { floorApi } from "../api/floor-api";
import { floorCounts, tableStatuses } from "./table-status";

// Live updates bring changes at once; polling is the safety net, tighter while they are down
const POLL_LIVE_MS = 30_000;
const POLL_OFFLINE_MS = 5_000;

export type LiveFloorData = { floor: Floor; service: StaffOrders; bills: Bills["bills"] | null };

// The plan and who sits where. The server renders the first answer; after that every order,
// payment or closed table anywhere in the restaurant brings a fresh one.
// withBills: only roles that may see money ask for the bills.
export function useLiveFloor(initial: LiveFloorData, withBills: boolean) {
  const [data, setData] = useState(initial);
  const [isStale, setIsStale] = useState(false);

  const [refresh] = useState(() =>
    coalesce(async () => {
      try {
        const [floor, service, bills] = await Promise.all([
          floorApi.floor(),
          floorApi.orders(),
          withBills ? floorApi.bills().then(({ bills }) => bills) : Promise.resolve(null),
        ]);
        setData({ floor, service, bills });
        setIsStale(false);
      } catch {
        setIsStale(true);
      }
    }),
  );

  const { isLive } = useLiveUpdates({
    enabled: true,
    ...staffLive,
    onEvents: () => void refresh(),
    onResync: () => void refresh(),
  });

  useEffect(() => {
    const refreshIfVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    const timer = setInterval(refreshIfVisible, isLive ? POLL_LIVE_MS : POLL_OFFLINE_MS);
    document.addEventListener("visibilitychange", refreshIfVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshIfVisible);
    };
  }, [refresh, isLive]);

  const statuses = useMemo(
    () => tableStatuses(data.floor.tables, data.service.checks, data.service.orders, data.bills, data.service.now),
    [data],
  );
  const counts = useMemo(() => floorCounts(data.floor.tables, statuses), [data, statuses]);

  return { ...data, statuses, counts, isStale };
}
