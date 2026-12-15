import type { Station } from "@repo/shared/menu";
import { stationLabel } from "../model/station-label";

const dotColor: Record<Station, string> = {
  HOT: "bg-station-hot",
  COLD: "bg-station-cold",
  BAR: "bg-station-bar",
};

// Color plus text: readable for color-blind staff too
export function StationMark({ station }: { station: Station }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
      <span aria-hidden className={`size-2 rounded-full ${dotColor[station]}`} />
      {stationLabel[station]}
    </span>
  );
}
