"use client";

import { Button } from "@repo/ui/components/button";
import { PrinterIcon } from "lucide-react";

export function PrintButton() {
  return (
    <Button onClick={() => print()}>
      <PrinterIcon />
      Yazdır
    </Button>
  );
}
