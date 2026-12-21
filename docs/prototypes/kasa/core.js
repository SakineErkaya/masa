// Sample data, kuruş math, payments and the table list. Throwaway prototype code; the product
// gets its own, tested version.

// ---------- Money (integer kuruş, never floats) ----------
const tl = new Intl.NumberFormat("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const money = (kurus) => `${tl.format(kurus / 100)} ₺`;
export const plain = (kurus) => tl.format(kurus / 100);

// 10000 in 3 → [3334, 3333, 3333]: the leftover kuruş go to the first shares, always the same way
export function split(total, parts) {
  const base = Math.floor(total / parts);
  const extra = total - base * parts;
  return Array.from({ length: parts }, (_, i) => base + (i < extra ? 1 : 0));
}

// ---------- Sample tables (Lezzet Durağı menu, VAT-included prices) ----------
let nextId = 1;
const line = (name, unit, qty, mods = "", vat = 10) => ({ id: `l${nextId++}`, name, unit, qty, mods, vat });

export const tables = [
  {
    id: "t4", name: "Masa 4", opened: 72, asks: true, guests: 6, version: 7, payments: [],
    lines: [
      line("Mercimek çorbası", 14000, 2),
      line("Humus", 16500, 1),
      line("Çıtır kalamar", 29500, 1),
      line("Izgara köfte", 38500, 3),
      line("Lezzet burger", 37400, 2, "Ekstra cheddar"),
      line("Sezar salata", 27500, 1),
      line("Ayran", 4500, 4),
      line("Bira (50 cl)", 22000, 2, "", 20),
      line("Fıstıklı baklava", 22000, 1),
    ],
  },
  {
    id: "t2", name: "Masa 2", opened: 41, asks: false, guests: 2, version: 3, payments: [],
    lines: [line("Tavuk şiş", 33000, 1), line("Fırın sebze", 26500, 1), line("Çoban salata", 15000, 1), line("Taze sıkma portakal suyu", 9500, 2)],
  },
  {
    id: "t9", name: "Bahçe 1", opened: 95, asks: true, guests: 4, version: 12, payments: [],
    lines: [line("Lezzet burger", 34900, 2, "Orta"), line("Izgara köfte", 38500, 2), line("Bira (50 cl)", 22000, 4, "", 20), line("Fırın sütlaç", 14500, 2)],
  },
  {
    id: "t7", name: "Masa 7", opened: 18, asks: false, guests: 3, version: 2, payments: [],
    lines: [line("Mercimek çorbası", 14000, 3), line("Türk kahvesi", 8000, 3, "Orta")],
  },
];

// ---------- Portions ----------
// Each portion of a line is paid on its own; a shared one is split into parts (½ ½).
export function portions(l) {
  l.portions ??= Array.from({ length: l.qty }, (_, i) => ({ id: `${l.id}.${i}`, lineId: l.id, amount: l.unit, part: "", paidBy: null }));
  return l.portions;
}

export function share(l, portion, n) {
  const list = portions(l);
  const parts = split(portion.amount, n).map((amount, k) => ({
    id: `${portion.id}/${k}`, lineId: l.id, amount, part: { 2: "½", 3: "⅓", 4: "¼" }[n], paidBy: null,
  }));
  list.splice(list.indexOf(portion), 1, ...parts);
  return parts;
}

// Bahçe 1 has already paid part: one guest paid a burger and two beers by item, by card
{
  const t = tables[2];
  const [burger, , beer] = t.lines;
  const paidNow = [portions(burger)[0], ...portions(beer).slice(0, 2)];
  const p = { id: "p0", method: "card", amount: paidNow.reduce((s, x) => s + x.amount, 0), byItem: true };
  paidNow.forEach((x) => (x.paidBy = p.id));
  t.payments.push(p);
}

// ---------- Derived numbers ----------
export const lineTotal = (l) => l.unit * l.qty;
export const total = (t) => t.lines.reduce((s, l) => s + lineTotal(l), 0);
export const paid = (t) => t.payments.reduce((s, p) => s + p.amount, 0);
export const remaining = (t) => total(t) - paid(t);
export const openPortions = (l) => portions(l).filter((x) => !x.paidBy);

// ---------- State and events ----------
export const state = { tableId: new URLSearchParams(location.search).get("masa") ?? "t4" };
export const current = () => tables.find((t) => t.id === state.tableId);
const listeners = new Set();
export const onChange = (fn) => listeners.add(fn);
export const emit = (why) => listeners.forEach((fn) => fn(why));

// Every change bumps the version; the API will refuse a payment made against an older one
export function pay(t, { amount, method, items = [] }) {
  const p = { id: `p${nextId++}`, amount, method, byItem: items.length > 0 };
  items.forEach((x) => (x.paidBy = p.id));
  t.payments.push(p);
  t.version++;
  emit({ type: "paid", table: t, payment: p });
  return p;
}

export function undo(t, p) {
  t.payments.splice(t.payments.indexOf(p), 1);
  t.lines.forEach((l) => portions(l).forEach((x) => { if (x.paidBy === p.id) x.paidBy = null; }));
  t.version++;
  emit({ type: "undone", table: t, payment: p });
}

export function closeTable(t) {
  tables.splice(tables.indexOf(t), 1);
  state.tableId = tables[0]?.id ?? null;
  emit({ type: "closed" });
}

// The guests order more while the cashier is on this bill
export function guestsOrderMore(t) {
  const before = remaining(t);
  const added = [line("Türk kahvesi", 8000, 2, "Az şekerli"), line("Fırın sütlaç", 14500, 1)];
  added.forEach((l) => (l.fresh = true));
  t.lines.push(...added);
  t.version++;
  emit({ type: "changed", table: t, before, after: remaining(t), added });
}

// ---------- Small DOM helpers ----------
export const h = (html) => {
  const tpl = document.createElement("template");
  tpl.innerHTML = html.trim();
  return tpl.content.firstElementChild;
};
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

export function renderTables(root) {
  root.innerHTML = `<h2>Açık masalar · ${tables.length}</h2>`;
  for (const t of tables) {
    const pct = Math.round((paid(t) / total(t)) * 100);
    const row = h(`
      <button class="table-row" aria-current="${t.id === state.tableId}">
        <span class="name">${esc(t.name)}</span>
        <span class="sum money">${money(remaining(t))}</span>
        <span class="meta">${t.guests} kişi · ${t.opened} dk</span>
        ${t.asks ? `<span class="asks">Hesap istedi</span>` : `<span></span>`}
        <span class="bar"><i style="width:${pct}%"></i></span>
      </button>`);
    row.onclick = () => {
      state.tableId = t.id;
      emit({ type: "table" });
    };
    root.append(row);
  }
}
