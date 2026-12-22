"use client";

import type { FloorArea, FloorTable } from "@repo/shared/floor";
import { Button, buttonVariants } from "@repo/ui/components/button";
import { Input } from "@repo/ui/components/input";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { fits, isPlaced, nearestFit, PRESETS, SEAT_CHOICES } from "../model/placement";
import type { useFloorEditor } from "../model/use-floor-editor";

type Editor = ReturnType<typeof useFloorEditor>;

function Chip({ pressed, disabled, onClick, children }: { pressed: boolean; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      className="min-w-10 rounded-full border px-3 py-1.5 text-sm font-medium tabular-nums hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-40 aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground"
    >
      {children}
    </button>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-2">
      <h3 className="text-sm font-medium text-muted-foreground">{title}</h3>
      {children}
    </section>
  );
}

// A name field that saves when it loses focus or on Enter, and only a real change
function NameField({ label, value, onSave }: { label: string; value: string; onSave: (name: string) => void }) {
  const [draft, setDraft] = useState(value);
  const save = () => {
    const name = draft.trim();
    if (name && name !== value) onSave(name);
    else setDraft(value);
  };
  return (
    <Input
      aria-label={label}
      value={draft}
      maxLength={40}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={save}
      onKeyDown={(event) => event.key === "Enter" && event.currentTarget.blur()}
      className="h-10 text-lg font-semibold"
    />
  );
}

// Two steps for what can't be undone: the first press says what will happen
function ConfirmButton({ label, confirm, onConfirm, danger }: { label: string; confirm: string; onConfirm: () => void; danger?: boolean }) {
  const [asking, setAsking] = useState(false);
  return asking ? (
    <div className="grid gap-2 rounded-lg border p-3 text-sm">
      <p>{confirm}</p>
      <div className="flex gap-2">
        <Button size="sm" variant={danger ? "destructive" : "default"} onClick={() => {
            setAsking(false);
            onConfirm();
          }}>
          {label}
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setAsking(false)}>
          Vazgeç
        </Button>
      </div>
    </div>
  ) : (
    <Button variant="outline" className={danger ? "text-destructive" : ""} onClick={() => setAsking(true)}>
      {label}
    </Button>
  );
}

export function TableEditor({ table, tables, editor }: { table: FloorTable; tables: FloorTable[]; editor: Editor }) {
  const placed = isPlaced(table);
  const sameArea = tables.filter(({ areaId }) => areaId === table.areaId);

  // A new size where the table stands, or the nearest place it fits
  const preset = (p: (typeof PRESETS)[number]) => {
    if (!isPlaced(table) || !table.areaId) return;
    const wanted = { x: table.x, y: table.y, w: p.w, h: p.h };
    const box = fits(table.id, wanted, sameArea) ? wanted : nearestFit(table.id, wanted, sameArea);
    if (box) editor.reshape(table.id, { box, shape: p.shape, seats: p.seats }, `${table.name}: ${p.label}`);
  };

  return (
    <div className="grid content-start gap-5">
      <NameField key={table.name} label="Masanın adı" value={table.name} onSave={(name) => editor.rename(table.id, name)} />

      <Group title="Boyut">
        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map((p) => (
            <Chip
              key={p.label}
              pressed={p.shape === table.shape && p.w === table.w && p.h === table.h && p.seats === table.seats}
              disabled={!placed}
              onClick={() => preset(p)}
            >
              {p.label}
            </Chip>
          ))}
        </div>
        {!placed && <p className="text-xs text-muted-foreground">Boyut, masa plana konunca seçilir.</p>}
      </Group>

      <Group title="Kişi">
        <div className="flex flex-wrap gap-1.5">
          {SEAT_CHOICES.map((seats) => (
            <Chip key={seats} pressed={table.seats === seats} onClick={() => editor.reshape(table.id, { seats }, `${table.name}: ${seats} kişi`)}>
              {seats}
            </Chip>
          ))}
        </div>
      </Group>

      {placed && (
        <Group title="Şekil">
          <div className="flex gap-1.5">
            <Chip pressed={table.shape === "RECT"} onClick={() => editor.reshape(table.id, { shape: "RECT" }, `${table.name} köşeli`)}>
              Köşeli
            </Chip>
            <Chip pressed={table.shape === "ROUND"} onClick={() => editor.reshape(table.id, { shape: "ROUND" }, `${table.name} yuvarlak`)}>
              Yuvarlak
            </Chip>
          </div>
        </Group>
      )}

      <Group title="QR">
        <div className="flex flex-wrap gap-2">
          <Link href={`/dashboard/floor/qr?masa=${table.id}`} className={buttonVariants({ variant: "outline" })}>
            Yazdır
          </Link>
          <ConfirmButton
            label="Kodu yenile"
            confirm="Masadaki eski QR hemen çalışmaz olur; yeni kartı yazdırman gerekir."
            onConfirm={() => void editor.replaceCode(table.name, table.id)}
          />
        </div>
      </Group>

      <div className="grid gap-2 border-t pt-4">
        {placed && (
          <Button variant="outline" onClick={() => editor.unplace(table.id, `${table.name} plandan çıktı`)}>
            Plandan çıkar
          </Button>
        )}
        <ConfirmButton
          danger
          label="Masayı kaldır"
          confirm={`${table.name} listeden ve plandan kalkar, QR'ı çalışmaz olur. Geçmiş hesaplar kalır.`}
          onConfirm={() => void editor.archiveTable(table.id, table.name)}
        />
      </div>
    </div>
  );
}

// Nothing selected: the area itself
export function AreaEditor({
  area,
  tableCount,
  editor,
  onAdded,
  children,
}: {
  area: FloorArea | undefined;
  tableCount: number;
  editor: Editor;
  onAdded: (name: string) => void;
  // The area's own actions, under its name
  children?: ReactNode;
}) {
  const [newArea, setNewArea] = useState("");
  return (
    <div className="grid content-start gap-5">
      {area ? (
        <>
          <NameField key={area.name} label="Bölümün adı" value={area.name} onSave={(name) => void editor.renameArea(area.id, name)} />
          <p className="text-sm text-muted-foreground">
            Masayı sürükle ya da dokunup boş bir yere dokun. Seçili masanın köşesinden çekip büyüt; ok tuşları bir hücre taşır.
          </p>
          {children}
        </>
      ) : (
        <p className="text-sm text-muted-foreground">Önce bir bölüm ekle: Salon, Bahçe, Teras…</p>
      )}

      <form
        className="grid gap-2"
        onSubmit={async (event) => {
          event.preventDefault();
          const name = newArea.trim();
          if (name && (await editor.addArea(name))) {
            setNewArea("");
            onAdded(name);
          }
        }}
      >
        <h3 className="text-sm font-medium text-muted-foreground">Yeni bölüm</h3>
        <div className="flex gap-2">
          <Input aria-label="Yeni bölümün adı" placeholder="Teras" value={newArea} maxLength={40} onChange={(event) => setNewArea(event.target.value)} />
          <Button type="submit" variant="outline" disabled={!newArea.trim()}>
            Ekle
          </Button>
        </div>
      </form>

      {area && (
        <div className="border-t pt-4">
          {tableCount > 0 ? (
            <p className="text-xs text-muted-foreground">Bölümü kaldırmak için önce içindeki {tableCount} masayı taşı ya da kaldır.</p>
          ) : (
            <ConfirmButton danger label="Bölümü kaldır" confirm={`${area.name} kalkar.`} onConfirm={() => void editor.archiveArea(area.id, area.name)} />
          )}
        </div>
      )}
    </div>
  );
}
