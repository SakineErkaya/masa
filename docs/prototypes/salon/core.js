// Sample floor, grid math, chairs and drawing the plan. Throwaway prototype code; the product
// gets its own, tested version (the API rules are in apps/api/src/modules/floor).

export const COLS = 24;
export const ROWS = 16;
export const MAX_SPAN = 6;

// ---------- Sample floor (the demo seed, plus two tables not on the plan yet) ----------
const t = (id, name, area, x, y, w, h, shape, seats, live = null) => ({ id, name, area, x, y, w, h, shape, seats, live, code: code() });
function code() {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  return Array.from({ length: 12 }, () => abc[Math.floor(Math.random() * abc.length)]).join("");
}

export const areas = [
  { id: "salon", name: "Salon" },
  { id: "bahce", name: "Bahçe" },
];

// live: what the service view shows. open = minutes since the check opened, kurus = bill so far,
// waiting = orders waiting for approval, paid = everything paid, ready to close
export const tables = [
  t("t1", "Masa 1", "salon", 2, 2, 2, 2, "RECT", 4, { open: 42, kurus: 128_500 }),
  t("t2", "Masa 2", "salon", 7, 2, 2, 2, "RECT", 4),
  t("t3", "Masa 3", "salon", 12, 2, 2, 2, "RECT", 4, { open: 6, kurus: 0, waiting: 1 }),
  t("t4", "Masa 4", "salon", 2, 7, 2, 2, "ROUND", 2, { open: 71, kurus: 64_000, paid: true }),
  t("t5", "Masa 5", "salon", 7, 7, 2, 2, "ROUND", 2),
  t("t6", "Masa 6", "salon", 12, 7, 6, 2, "RECT", 10, { open: 95, kurus: 412_000 }),
  t("t7", "Masa 7", "bahce", 3, 3, 2, 2, "ROUND", 4, { open: 18, kurus: 30_000 }),
  t("t8", "Masa 8", "bahce", 9, 3, 2, 2, "ROUND", 4),
  t("t9", "Masa 9", "bahce", 3, 9, 2, 2, "ROUND", 4, { open: 33, kurus: 96_000, waiting: 2 }),
  t("t10", "Masa 10", "bahce", 9, 9, 3, 2, "RECT", 6),
  t("t11", "Masa 11", "salon", null, null, 2, 2, "RECT", 4),
  t("t12", "Masa 12", "salon", null, null, 2, 2, "ROUND", 2),
];

// Ready-made sizes: one tap sets shape, size and seats together
export const PRESETS = [
  { label: "2'lik yuvarlak", shape: "ROUND", w: 2, h: 2, seats: 2 },
  { label: "4'lük yuvarlak", shape: "ROUND", w: 2, h: 2, seats: 4 },
  { label: "4'lük kare", shape: "RECT", w: 2, h: 2, seats: 4 },
  { label: "6'lık uzun", shape: "RECT", w: 3, h: 2, seats: 6 },
  { label: "8'lik uzun", shape: "RECT", w: 4, h: 2, seats: 8 },
  { label: "10'luk uzun", shape: "RECT", w: 6, h: 2, seats: 10 },
];
export const SEAT_CHOICES = [1, 2, 3, 4, 5, 6, 8, 10, 12];

// ---------- State ----------
export const state = { area: "salon", selected: null };
const listeners = new Set();
export const onChange = (fn) => listeners.add(fn);
export const emit = (ev = {}) => listeners.forEach((fn) => fn(ev));

export const byId = (id) => tables.find((x) => x.id === id);
export const inArea = (area = state.area) => tables.filter((x) => x.area === area);
export const placed = (area) => inArea(area).filter((x) => x.x !== null);
export const unplaced = (area) => inArea(area).filter((x) => x.x === null);

// ---------- Grid rules (the same as the API's floor/domain/layout.ts) ----------
const hits = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

export function fits(table, x, y, w = table.w, h = table.h) {
  if (x < 0 || y < 0 || x + w > COLS || y + h > ROWS) return false;
  const box = { x, y, w, h };
  return placed(table.area).every((o) => o.id === table.id || !hits(box, o));
}

// The nearest free spot for a table, so a tap or a drop on a taken cell still lands somewhere
export function nearestFit(table, x, y, w = table.w, h = table.h) {
  let best = null;
  for (let yy = 0; yy + h <= ROWS; yy++) {
    for (let xx = 0; xx + w <= COLS; xx++) {
      if (!fits(table, xx, yy, w, h)) continue;
      const d = (xx - x) ** 2 + (yy - y) ** 2;
      if (!best || d < best.d) best = { x: xx, y: yy, d };
    }
  }
  return best;
}

// ---------- Changes, with undo and a fake autosave ----------
let undoStack = [];
const snapshot = (table) => ({ ...table });

export function change(table, patch, label) {
  const before = snapshot(table);
  Object.assign(table, patch);
  undoStack.push(before);
  undoStack = undoStack.slice(-20);
  emit({ type: "saved", label, id: table.id });
}

export function undo() {
  const before = undoStack.pop();
  if (!before) return;
  Object.assign(byId(before.id), before);
  emit({ type: "undone", id: before.id });
}

export function addTable(area) {
  const n = Math.max(...tables.map((x) => Number(x.name.match(/\d+/)?.[0] ?? 0))) + 1;
  const table = t(`t${Date.now()}`, `Masa ${n}`, area, null, null, 2, 2, "RECT", 4);
  tables.push(table);
  state.selected = table.id;
  emit({ type: "saved", label: `${table.name} eklendi`, id: table.id });
  return table;
}

export function removeTable(table) {
  tables.splice(tables.indexOf(table), 1);
  if (state.selected === table.id) state.selected = null;
  emit({ type: "saved", label: `${table.name} kaldırıldı` });
}

export function newCode(table) {
  table.code = code();
  emit({ type: "saved", label: `${table.name} için yeni QR`, id: table.id });
}

// ---------- Chairs ----------
// Seats are shared out over the four sides by length (largest remainder), so a long table
// gets its chairs along the long sides and a square one gets one per side.
export function chairs(table) {
  const { w, h, seats, shape } = table;
  if (shape === "ROUND") {
    return Array.from({ length: seats }, (_, i) => {
      const a = (i / seats) * 2 * Math.PI - Math.PI / 2;
      return { kind: "round", a };
    });
  }
  const sides = [w, h, w, h]; // top, right, bottom, left
  const total = 2 * (w + h);
  const raw = sides.map((s) => (s / total) * seats);
  const count = raw.map(Math.floor);
  let left = seats - count.reduce((a, b) => a + b, 0);
  raw.map((r, i) => [r - Math.floor(r), i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).forEach(([, i]) => {
    if (left > 0) { count[i]++; left--; }
  });
  const out = [];
  count.forEach((n, side) => {
    for (let k = 0; k < n; k++) out.push({ kind: "rect", side, at: (k + 1) / (n + 1) });
  });
  return out;
}

// ---------- Drawing ----------
const tl = new Intl.NumberFormat("tr-TR", { minimumFractionDigits: 0, maximumFractionDigits: 0 });
export const money = (kurus) => `${tl.format(kurus / 100)} ₺`;

export function place(el, { x, y, w, h }) {
  el.style.left = `${(x / COLS) * 100}%`;
  el.style.top = `${(y / ROWS) * 100}%`;
  el.style.width = `${(w / COLS) * 100}%`;
  el.style.height = `${(h / ROWS) * 100}%`;
}

function chairEl(c, i) {
  const el = document.createElement("i");
  el.className = "chair";
  el.style.setProperty("--i", i);
  if (c.kind === "round") {
    // On a ring between the table top and the edge of its cells, facing the centre
    const r = 42;
    el.style.left = `${50 + r * Math.cos(c.a)}%`;
    el.style.top = `${50 + r * Math.sin(c.a)}%`;
    el.style.transform = `translate(-50%, -50%) rotate(${c.a + Math.PI / 2}rad)`;
  } else {
    el.dataset.side = c.side;
    el.style.setProperty("--at", `${c.at * 100}%`);
  }
  return el;
}

// One table drawn from above. `extra` decorates it per direction (status, handles).
export function tableEl(table, extra = () => {}) {
  const el = document.createElement("button");
  el.type = "button";
  el.className = "table";
  el.dataset.id = table.id;
  el.dataset.shape = table.shape;
  el.dataset.seats = table.seats;
  el.setAttribute("aria-pressed", String(state.selected === table.id));
  el.setAttribute("aria-label", `${table.name}, ${table.seats} kişilik`);
  place(el, table);
  const top = document.createElement("span");
  top.className = "top";
  // The number only; chairs show the seats. Wide tables have room to say it too.
  const label = table.name.replace(/^Masa /, "");
  top.innerHTML = `<b>${label}</b>${table.w >= 3 && table.h >= 2 ? `<small>${table.seats} kişi</small>` : ""}`;
  el.append(...chairs(table).map(chairEl), top);
  extra(el, table);
  return el;
}

// The plan's container: dots for cells, tables on top. Keyed redraw keeps elements, so CSS
// transitions animate moves and resizes instead of jumping.
export function drawPlan(plan, list, extra) {
  plan.dataset.cols = COLS;
  const keep = new Map([...plan.querySelectorAll(".table")].map((el) => [el.dataset.id, el]));
  for (const table of list) {
    const fresh = tableEl(table, extra);
    const old = keep.get(table.id);
    if (old) {
      // Same element, new insides and position: the browser animates left/top/width/height.
      // New seat count or shape: the chairs come in again one by one.
      const reseat = old.dataset.seats !== fresh.dataset.seats || old.dataset.shape !== fresh.dataset.shape;
      old.replaceChildren(...fresh.childNodes);
      for (const a of ["aria-pressed", "aria-label", "data-shape", "data-seats", "data-status", "class"]) {
        const v = fresh.getAttribute(a);
        v === null ? old.removeAttribute(a) : old.setAttribute(a, v);
      }
      place(old, table);
      if (reseat) old.classList.add("reseat");
      keep.delete(table.id);
    } else {
      fresh.classList.add("arrive");
      plan.append(fresh);
    }
  }
  keep.forEach((el) => el.remove());
}

// Pointer position to a grid cell
export function cellAt(plan, ev) {
  const r = plan.getBoundingClientRect();
  return {
    x: Math.floor(((ev.clientX - r.left) / r.width) * COLS),
    y: Math.floor(((ev.clientY - r.top) / r.height) * ROWS),
  };
}

// ---------- Fake QR ----------
// A QR-looking pattern from the code (finder squares + noise). Not scannable: the product will
// use a real QR encoder. Kept so the print sheet can be judged.
export function qrSvg(text, size = 25) {
  let seed = [...text].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7);
  const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 2 ** 32);
  const finder = (x, y) => {
    const fx = x < 7 ? x : x >= size - 7 ? x - (size - 7) : -1;
    const fy = y < 7 ? y : y >= size - 7 ? y - (size - 7) : -1;
    if (fx < 0 || fy < 0 || (x >= size - 7 && y >= size - 7)) return null;
    const d = Math.max(Math.abs(fx - 3), Math.abs(fy - 3));
    return d !== 2;
  };
  let cells = "";
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const f = finder(x, y);
      const on = f === null ? rnd() > 0.52 : f;
      if (on) cells += `M${x} ${y}h1v1h-1z`;
    }
  }
  return `<svg viewBox="-2 -2 ${size + 4} ${size + 4}" aria-hidden="true"><rect x="-2" y="-2" width="${size + 4}" height="${size + 4}" fill="#fff"/><path d="${cells}" fill="currentColor"/></svg>`;
}
