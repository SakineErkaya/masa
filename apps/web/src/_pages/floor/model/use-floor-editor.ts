"use client";

import type { Floor, FloorTable, TableShape } from "@repo/shared/floor";
import { useEffect, useRef, useState } from "react";
import { ApiError } from "@/shared/api";
import { floorApi } from "../api/floor-api";
import { layoutOf, type Box } from "./placement";

// A change has two halves: `apply` shows it at once, `persist` writes the screen's state to the
// API afterwards. Persisting the state (not the step) makes undo simple: put the old tables
// back and persist the same way.
type Change = {
  label: string;
  tables: string[];
  apply: (floor: Floor) => Floor;
  persist: (floor: Floor) => Promise<Floor | void>;
};

export type Done = { label: string; undo?: () => void; key: number };

const message = (error: unknown) =>
  error instanceof ApiError ? error.message : "Kaydedilemedi; bağlantını kontrol edip yeniden dene.";

const replaceTables = (floor: Floor, tables: readonly FloorTable[]): Floor => {
  const byId = new Map(tables.map((table) => [table.id, table]));
  return { ...floor, tables: floor.tables.map((table) => byId.get(table.id) ?? table) };
};

// Saves the plan of every area these tables were in before and are in now
const syncLayouts = (areaIds: (string | null)[]) => async (floor: Floor) => {
  let saved: Floor | void = undefined;
  for (const areaId of new Set(areaIds)) {
    if (areaId && floor.areas.some(({ id }) => id === areaId)) saved = await floorApi.saveLayout(areaId, layoutOf(floor.tables, areaId));
  }
  return saved;
};

export function useFloorEditor(floor: Floor, changeFloor: (update: (floor: Floor) => Floor) => void) {
  const [error, setError] = useState<string>();
  const [done, setDone] = useState<Done | null>(null);
  const [saving, setSaving] = useState(0);
  // The plan as the screen shows it, for saves that start after the render that changed it
  const latest = useRef(floor);
  useEffect(() => {
    latest.current = floor;
  }, [floor]);
  // One save at a time, in order; an answer to an older save is not shown over a newer change
  const queue = useRef<Promise<void>>(Promise.resolve());
  const changes = useRef(0);

  const commit = (change: Change, undoable: boolean) => {
    const before = latest.current.tables.filter(({ id }) => change.tables.includes(id));
    const next = change.apply(latest.current);
    latest.current = next;
    changeFloor(() => next);
    const seq = ++changes.current;
    setError(undefined);
    setSaving((n) => n + 1);
    queue.current = queue.current.then(async () => {
      try {
        const saved = await change.persist(latest.current);
        if (saved && seq === changes.current) {
          latest.current = saved;
          changeFloor(() => saved);
        }
      } catch (failure) {
        setError(message(failure));
        // The server's plan is the truth again
        const fresh = await floorApi.floor().catch(() => null);
        if (fresh) {
          latest.current = fresh;
          changeFloor(() => fresh);
        }
      } finally {
        setSaving((n) => n - 1);
      }
    });
    const undo = undoable
      ? () => {
          setDone(null);
          commit({ ...change, label: "Geri alındı", apply: (f) => replaceTables(f, before) }, false);
        }
      : undefined;
    setDone({ label: change.label, undo, key: seq });
  };

  // Changes that only the API can make (new rows, archiving): no undo, the answer is the truth
  const act = async (label: string, run: () => Promise<unknown>) => {
    setError(undefined);
    setSaving((n) => n + 1);
    try {
      await queue.current;
      await run();
      const fresh = await floorApi.floor();
      latest.current = fresh;
      changeFloor(() => fresh);
      setDone({ label, key: ++changes.current });
      return true;
    } catch (failure) {
      setError(message(failure));
      return false;
    } finally {
      setSaving((n) => n - 1);
    }
  };

  const table = (id: string) => latest.current.tables.find((t) => t.id === id);

  return {
    error,
    done,
    saving: saving > 0,
    dismiss: () => {
      setDone(null);
      setError(undefined);
    },

    // On the plan of an area (from another area or off the plan too), at this place and size
    place(id: string, areaId: string, box: Box, label: string) {
      const from = table(id)?.areaId ?? null;
      commit(
        {
          label,
          tables: [id],
          apply: (f) => ({ ...f, tables: f.tables.map((t) => (t.id === id ? { ...t, areaId, ...box } : t)) }),
          persist: syncLayouts([from, areaId]),
        },
        true,
      );
    },

    unplace(id: string, label: string) {
      commit(
        {
          label,
          tables: [id],
          apply: (f) => ({ ...f, tables: f.tables.map((t) => (t.id === id ? { ...t, x: null, y: null } : t)) }),
          persist: syncLayouts([table(id)?.areaId ?? null]),
        },
        true,
      );
    },

    // Size and shape live in the layout, seats on the table: a preset changes both
    reshape(id: string, next: { box?: Box; shape?: TableShape; seats?: number }, label: string) {
      const current = table(id);
      if (!current) return;
      const layoutChanged = next.box !== undefined || next.shape !== undefined;
      commit(
        {
          label,
          tables: [id],
          apply: (f) => ({
            ...f,
            tables: f.tables.map((t) =>
              t.id === id ? { ...t, ...next.box, shape: next.shape ?? t.shape, seats: next.seats ?? t.seats } : t,
            ),
          }),
          persist: async (f) => {
            const now = f.tables.find((t) => t.id === id);
            if (now && next.seats !== undefined) await floorApi.updateTable(id, { seats: now.seats });
            return layoutChanged ? syncLayouts([current.areaId])(f) : undefined;
          },
        },
        true,
      );
    },

    rename(id: string, name: string) {
      commit(
        {
          label: `Adı ${name} oldu`,
          tables: [id],
          apply: (f) => ({ ...f, tables: f.tables.map((t) => (t.id === id ? { ...t, name } : t)) }),
          persist: async (f) => {
            const now = f.tables.find((t) => t.id === id);
            if (now) await floorApi.updateTable(id, { name: now.name });
          },
        },
        true,
      );
    },

    addTable: (name: string, areaId: string | null) => act(`${name} eklendi`, () => floorApi.createTable({ name, seats: 4, areaId })),
    archiveTable: (id: string, name: string) => act(`${name} kaldırıldı`, () => floorApi.archiveTable(id)),
    replaceCode: (name: string, id: string) => act(`${name} için yeni QR kodu`, () => floorApi.replaceCode(id)),
    addArea: (name: string) => act(`${name} eklendi`, () => floorApi.createArea(name)),
    renameArea: (id: string, name: string) => act(`Bölümün adı ${name} oldu`, () => floorApi.renameArea(id, name)),
    archiveArea: (id: string, name: string) => act(`${name} kaldırıldı`, () => floorApi.archiveArea(id)),
  };
}
