"use client";

import type { Device } from "@repo/shared/device";
import { Button } from "@repo/ui/components/button";
import { Sheet, SheetBody, SheetFooter, SheetHeader } from "@repo/ui/components/sheet";
import { useCallback, useEffect, useState } from "react";
import { ApiError } from "@/shared/api";
import { DataTable, Detail, DetailList, PageHeader, StatCard, StatCards, type Column } from "@/shared/ui";
import { devicesApi } from "../api/devices-api";
import { isActive, lastSeenLabel } from "../model/last-seen";
import { PairSheet } from "./pair-sheet";

const day = (iso: string) => new Date(iso).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" });

export function DevicesWorkspace({ initial }: { initial: Device[] }) {
  const [devices, setDevices] = useState(initial);
  const [query, setQuery] = useState("");
  // Each sheet keeps its content while it slides out
  const [openId, setOpenId] = useState<string>();
  const [open, setOpen] = useState(false);
  const [pairing, setPairing] = useState(false);
  const [pairKey, setPairKey] = useState(0);
  // Read once a minute, so "Şimdi açık" doesn't stay forever on an open page
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const tick = setInterval(() => setNowMs(Date.now()), 60_000);
    return () => clearInterval(tick);
  }, []);

  const onPaired = useCallback((next: Device[]) => setDevices(next), []);
  const selected = devices.find(({ id }) => id === openId);
  // The list comes oldest first
  const newest = devices.at(-1);
  const active = devices.filter(({ lastSeenAt }) => isActive(lastSeenAt, nowMs)).length;
  const shown = devices.filter(({ name }) => name.toLocaleLowerCase("tr").includes(query.trim().toLocaleLowerCase("tr")));

  const columns: [Column<Device>, ...Column<Device>[]] = [
    { id: "name", header: "Ad", cell: (device) => <span className="font-medium">{device.name}</span>, sortValue: (d) => d.name },
    { id: "seen", header: "Son görülme", cell: (device) => lastSeenLabel(device.lastSeenAt, nowMs), sortValue: (d) => d.lastSeenAt },
    { id: "by", header: "Bağlayan", cell: (device) => device.pairedBy ?? "—", hideBelow: "md" },
    { id: "since", header: "Bağlandı", cell: (device) => day(device.createdAt), sortValue: (d) => d.createdAt, hideBelow: "lg" },
  ];

  return (
    <>
      {/* Here, not on the server page: its button opens a sheet of this workspace */}
      <PageHeader
        title="Tabletler"
        description="Mutfak ekranını kimsenin parolası olmadan açan tabletler."
        tips={[
          "Tablet bağla'ya bas, tablette /kitchen/bagla adresini aç ve çıkan kodu yaz.",
          "Kaybolan ya da artık kullanılmayan tabletin bağlantısını kes: bir daha açılmaz.",
        ]}
        actions={<Button onClick={() => setPairing(true)}>Tablet bağla</Button>}
      />

      <StatCards label="Tablet özeti">
        <StatCard order={0} label="Bağlı tablet" value={String(devices.length)} hint="Mutfak ekranını kendi açan" />
        <StatCard order={1} label="Şimdi açık" value={String(active)} hint="Son 20 dakikada görülen" />
        <StatCard
          order={2}
          label="Kapalı"
          value={String(devices.length - active)}
          hint={devices.length - active > 0 ? "Ekranı kapalı ya da bağlantısı yok" : "Hepsi açık"}
        />
        <StatCard
          order={3}
          label="Son bağlanan"
          value={newest?.name ?? "—"}
          hint={newest ? day(newest.createdAt) : "Henüz yok"}
        />
      </StatCards>

      <DataTable
        label="Tabletler"
        rows={shown}
        columns={columns}
        rowKey={(device) => device.id}
        onOpenRow={(device) => {
          setOpenId(device.id);
          setOpen(true);
        }}
        openKey={open ? openId : undefined}
        search={{ value: query, onChange: setQuery, placeholder: "Tablet ara" }}
        empty={
          devices.length === 0 ? (
            <div className="grid justify-items-center gap-3">
              <p>Henüz bağlı tablet yok. Mutfaktaki tableti bağlayınca burada görünür.</p>
              <Button onClick={() => setPairing(true)}>Tablet bağla</Button>
            </div>
          ) : (
            "Bu adla tablet yok."
          )
        }
      />

      <Sheet open={open && selected !== undefined} onOpenChange={setOpen}>
        {selected && (
          <DeviceSheet
            device={selected}
            nowMs={nowMs}
            onRevoked={() => {
              setOpen(false);
              setDevices((current) => current.filter(({ id }) => id !== selected.id));
            }}
          />
        )}
      </Sheet>

      <Sheet
        open={pairing}
        onOpenChange={(next) => {
          setPairing(next);
          // A fresh start next time: a new name field, not the old code
          if (!next) setPairKey((key) => key + 1);
        }}
      >
        <PairSheet key={pairKey} devices={devices} onPaired={onPaired} />
      </Sheet>
    </>
  );
}

function DeviceSheet({ device, nowMs, onRevoked }: { device: Device; nowMs: number; onRevoked: () => void }) {
  const [asking, setAsking] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();

  const revoke = async () => {
    setPending(true);
    setError(undefined);
    try {
      await devicesApi.revoke(device.id);
      onRevoked();
    } catch (failure) {
      // Already gone (another manager, another tab): the list is simply out of date
      if (failure instanceof ApiError && failure.status === 404) return onRevoked();
      setError("Bağlantı kesilemedi; yeniden dene.");
      setPending(false);
    }
  };

  return (
    <>
      <SheetHeader title={device.name} description={lastSeenLabel(device.lastSeenAt, nowMs)} />
      <SheetBody>
        <DetailList>
          <Detail label="Bağlayan">{device.pairedBy ?? "Artık ekipte değil"}</Detail>
          <Detail label="Bağlandı">{day(device.createdAt)}</Detail>
        </DetailList>
      </SheetBody>
      <SheetFooter>
        {asking ? (
          <div className="grid w-full gap-3">
            <p className="text-sm">
              Tablet en geç 15 dakika içinde mutfak ekranını kapatır ve bir daha açmaz. Yeniden kullanmak için yeni kodla
              bağlanması gerekir.
            </p>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <div className="flex gap-2">
              <Button variant="destructive" onClick={revoke} disabled={pending}>
                Bağlantıyı kes
              </Button>
              <Button variant="ghost" onClick={() => setAsking(false)}>
                Vazgeç
              </Button>
            </div>
          </div>
        ) : (
          <Button variant="outline" className="text-destructive" onClick={() => setAsking(true)}>
            Bağlantıyı kes
          </Button>
        )}
      </SheetFooter>
    </>
  );
}
