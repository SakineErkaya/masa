// The cash desk: one bill, guests pay one after another.
// Tap a line = this guest had all of it; tap a square = one portion; "Paylaş" splits a shared dish
// into parts that stay on the line for the next guest. Nothing picked: pay all, or split equally.
import {
  closeTable, current, esc, h, lineTotal, money, openPortions, paid, pay, plain, portions, remaining, share, split, total, undo,
} from "./core.js";

let tableId = null;
let sel = new Set(); // portion ids picked for this payment
let plan = null; // equal split: { shares: [kuruş], done }
let entry = null; // typed amount as digits (kuruş), null when not typing
let step = "pick"; // or "cash": how much was handed over
let given = "";
let sharing = null; // lineId whose "how many people" choice is open
let toast = null; // { method, amount, p } for "Geri al"

const PART_LABEL = { 2: "½", 3: "⅓", 4: "¼" };
const reset = () => { sel = new Set(); plan = null; entry = null; step = "pick"; given = ""; sharing = null; };

export function render(stage) {
  const t = current();
  if (!t) { stage.innerHTML = `<div class="done"><div class="big">Açık masa yok</div></div>`; return; }
  if (t.id !== tableId) { reset(); toast = null; tableId = t.id; }
  const all = t.lines.flatMap((l) => portions(l));
  for (const id of sel) if (!all.some((x) => x.id === id && !x.paidBy)) sel.delete(id);

  stage.innerHTML = "";
  if (remaining(t) === 0) return done(stage, t);
  const root = h(`<div class="k"><section class="k-bill"></section><aside class="k-panel"></aside></div>`);
  stage.append(root);
  bill(root.querySelector(".k-bill"), t, stage);
  panel(root.querySelector(".k-panel"), t, stage);
  if (toast) stage.append(toastEl(stage, t));
}

// ---------- The bill ----------
function bill(el, t, stage) {
  const pct = (paid(t) / total(t)) * 100;
  el.append(h(`
    <header class="k-head">
      <div>
        <h1>${esc(t.name)}${t.asks ? ` <span class="badge-alert">Hesap istedi</span>` : ""}</h1>
        <span class="muted">${t.guests} kişi · ${t.opened} dk · sürüm ${t.version}</span>
      </div>
      <dl class="k-sums">
        <div><dt>Toplam</dt><dd>${money(total(t))}</dd></div>
        <div class="is-paid"><dt>Ödenen</dt><dd>${money(paid(t))}</dd></div>
        <div class="is-left"><dt>Kalan</dt><dd>${money(remaining(t))}</dd></div>
      </dl>
      <span class="k-progress"><i style="width:${pct}%"></i></span>
    </header>`));

  const list = h(`<ul class="k-lines"></ul>`);
  for (const l of t.lines) list.append(lineEl(l, t, stage));
  el.append(list);

  if (t.payments.length) {
    const pays = h(`<div class="k-payments"><h3>Ödemeler</h3></div>`);
    t.payments.forEach((p, i) => {
      const what = t.lines.flatMap((l) => portions(l).filter((x) => x.paidBy === p.id).map((x) => `${x.part ? `${x.part} ` : ""}${l.name}`));
      pays.append(h(`
        <div class="k-payment">
          <span class="method ${p.method}">${p.method === "cash" ? "Nakit" : "Kart"}</span>
          <span class="muted small">${i + 1}. ödeme · ${what.length ? esc(summarize(what)) : "tutar olarak"}</span>
          <span class="money">${money(p.amount)}</span>
        </div>`));
    });
    el.append(pays);
  }

  // VAT is inside the prices; the bill shows how much of it there is per rate (e-Adisyon needs it)
  const vat = new Map();
  for (const l of t.lines) vat.set(l.vat, (vat.get(l.vat) ?? 0) + Math.round((lineTotal(l) * l.vat) / (100 + l.vat)));
  el.append(h(`<p class="k-vat muted small">${[...vat].sort().map(([r, v]) => `İçindeki KDV %${r}: ${money(v)}`).join(" · ")}</p>`));
}

// "Ayran, Ayran, Bira" → "2 Ayran, Bira"
function summarize(names) {
  const counts = new Map();
  names.forEach((n) => counts.set(n, (counts.get(n) ?? 0) + 1));
  return [...counts].map(([n, c]) => (c > 1 ? `${c} ${n}` : n)).join(", ");
}

function lineEl(l, t, stage) {
  const list = portions(l);
  const open = openPortions(l);
  const picked = open.filter((x) => sel.has(x.id));
  const isPaid = open.length === 0;
  const showSquares = list.length > 1;
  const canShare = open.some((x) => !x.part);

  const li = h(`
    <li class="k-line ${isPaid ? "is-paid" : ""} ${picked.length ? "is-picked" : ""} ${l.fresh ? "arrive" : ""}">
      <button class="k-main" ${isPaid ? "disabled" : ""}>
        <span class="k-qty">${l.qty}×</span>
        <span class="k-name">${esc(l.name)}${l.mods ? `<span class="mods">${esc(l.mods)}</span>` : ""}</span>
        ${isPaid ? `<span class="badge-paid">Ödendi</span>` : ""}
      </button>
      <span class="k-squares">${showSquares ? list.map((x) => `<button class="sq ${x.paidBy ? "is-paid" : sel.has(x.id) ? "is-picked" : ""} ${x.part ? "is-part" : ""}" data-id="${x.id}" ${x.paidBy ? "disabled" : ""} aria-label="${x.part || "1"} ${esc(l.name)}${x.paidBy ? ", ödendi" : ""}">${x.paidBy ? "✓" : x.part}</button>`).join("") : ""}</span>
      <span class="k-share-cell">${canShare && remaining(t) ? `<button class="k-share" aria-expanded="${sharing === l.id}">Paylaş</button>` : ""}</span>
      <button class="k-price money" ${isPaid ? "disabled" : ""} tabindex="-1">${money(lineTotal(l))}</button>
    </li>`);
  l.fresh = false;

  // The whole line: this guest had all of what is left of it
  const pickLine = () => {
    const allPicked = open.every((x) => sel.has(x.id));
    open.forEach((x) => (allPicked ? sel.delete(x.id) : sel.add(x.id)));
    entry = null; plan = null; sharing = null;
    render(stage);
  };
  li.querySelector(".k-main").onclick = pickLine;
  li.querySelector(".k-price").onclick = pickLine;
  li.querySelectorAll(".sq[data-id]").forEach((b) => {
    b.onclick = () => {
      sel.has(b.dataset.id) ? sel.delete(b.dataset.id) : sel.add(b.dataset.id);
      entry = null; plan = null;
      render(stage);
    };
  });
  li.querySelector(".k-share")?.addEventListener("click", () => {
    sharing = sharing === l.id ? null : l.id;
    render(stage);
  });

  if (sharing === l.id) {
    const choose = h(`<div class="k-sharing"><span>Bir porsiyonu kaç kişi paylaşıyor?</span></div>`);
    for (const n of [2, 3, 4]) {
      const b = h(`<button class="chip">${n} kişi</button>`);
      b.onclick = () => {
        const whole = open.find((x) => !x.part);
        const parts = share(l, whole, n);
        sel.delete(whole.id);
        sel.add(parts[0].id);
        sharing = null; entry = null; plan = null;
        render(stage);
      };
      choose.append(b);
    }
    const cancel = h(`<button class="link">Vazgeç</button>`);
    cancel.onclick = () => { sharing = null; render(stage); };
    choose.append(cancel);
    li.append(choose);
  }
  return li;
}

// ---------- This payment ----------
function pickedPortions(t) {
  return t.lines.flatMap((l) => portions(l).filter((x) => sel.has(x.id)).map((x) => ({ ...x, name: l.name, ref: x })));
}

// What this payment is: picked items, a typed amount, the next equal share, or all of it
function thisPayment(t) {
  const left = remaining(t);
  const items = pickedPortions(t);
  if (items.length) {
    const sum = items.reduce((s, x) => s + x.amount, 0);
    return { kind: "items", amount: Math.min(sum, left), items, label: `Seçilen ${items.length} ürün` };
  }
  if (entry !== null) return { kind: "typed", amount: Math.min(Number(entry || "0"), left), label: "Yazılan tutar" };
  if (plan) {
    // The bill changed under an equal split: share the new remainder among those still to pay
    const owed = plan.shares.slice(plan.done).reduce((s, x) => s + x, 0);
    if (owed !== left) plan = { shares: [...plan.shares.slice(0, plan.done), ...split(left, Math.max(1, plan.shares.length - plan.done))], done: plan.done };
    return { kind: "share", amount: plan.shares[plan.done], label: `${plan.done + 1}. pay / ${plan.shares.length}` };
  }
  return { kind: "all", amount: left, label: "Kalanın tamamı" };
}

function panel(el, t, stage) {
  const pay_ = thisPayment(t);
  const left = remaining(t);

  if (step === "cash") return cashStep(el, t, stage, pay_);

  el.append(h(`
    <div class="k-display">
      <span class="small muted">${pay_.label}</span>
      <span class="k-amount">${money(pay_.amount)}</span>
      <span class="small muted">${pay_.amount < left ? `Sonra kalan ${money(left - pay_.amount)}` : "Masanın hesabı kapanır"}</span>
    </div>`));

  if (pay_.kind === "items") {
    const box = h(`<div class="k-picked"></div>`);
    const groups = new Map();
    for (const x of pay_.items) {
      const key = `${x.part}|${x.name}`;
      const g = groups.get(key) ?? { n: 0, sum: 0, x };
      g.n++; g.sum += x.amount;
      groups.set(key, g);
    }
    for (const g of groups.values()) {
      box.append(h(`<div class="row"><span>${g.x.part ? `${g.x.part} ` : g.n > 1 ? `${g.n} ` : ""}${esc(g.x.name)}</span><span class="money">${money(g.sum)}</span></div>`));
    }
    const clear = h(`<button class="link">Seçimi temizle</button>`);
    clear.onclick = () => { sel = new Set(); render(stage); };
    box.append(clear);
    el.append(box);
  } else {
    el.append(h(`<p class="small muted">Ödeyenin ürünlerine dokun ya da kalanı böl.</p>`));
  }

  const ways = h(`<div class="k-ways"></div>`);
  const way = (text, active, fn) => {
    const b = h(`<button class="chip" aria-pressed="${active}">${text}</button>`);
    b.onclick = () => { sel = new Set(); fn(); render(stage); };
    ways.append(b);
  };
  way("Tamamı", pay_.kind === "all", () => { plan = null; entry = null; });
  for (const n of new Set([2, 3, 4, t.guests])) {
    way(`÷ ${n}`, pay_.kind === "share" && plan.shares.length === n, () => { entry = null; plan = { shares: split(left, n), done: 0 }; });
  }
  way("Tutar yaz", pay_.kind === "typed", () => { plan = null; entry = ""; });
  el.append(ways);

  if (pay_.kind === "share") {
    const tiles = h(`<ol class="k-shares"></ol>`);
    plan.shares.forEach((s, i) => tiles.append(h(`<li class="${i < plan.done ? "is-done" : i === plan.done ? "is-next" : ""}">${i < plan.done ? "✓ " : ""}${money(s)}</li>`)));
    el.append(tiles);
  }
  if (pay_.kind === "typed") el.append(keypad(stage, entry, (v) => (entry = v)));

  const actions = h(`
    <div class="k-actions">
      <button class="pay-btn cash" ${pay_.amount ? "" : "disabled"}>Nakit</button>
      <button class="pay-btn card" ${pay_.amount ? "" : "disabled"}>Kart</button>
    </div>`);
  actions.querySelector(".cash").onclick = () => { step = "cash"; given = ""; render(stage); };
  // Card: one tap, then a few seconds to take it back
  actions.querySelector(".card").onclick = () => take(stage, t, pay_, "card");
  el.append(actions);
}

function cashStep(el, t, stage, pay_) {
  const handed = given ? Number(given) : pay_.amount;
  const change = handed - pay_.amount;
  el.append(h(`
    <div class="k-display is-cash">
      <span class="small">Alınan nakit · tahsil edilecek ${money(pay_.amount)}</span>
      <span class="k-amount">${money(handed)}</span>
      <span class="k-change ${change < 0 ? "is-short" : ""}">${change < 0 ? `${money(-change)} eksik` : `Para üstü ${money(change)}`}</span>
    </div>`));
  // Likely notes handed over: the exact amount, then round figures above it
  const notes = new Set([pay_.amount, ...[5000, 10000, 20000, 50000, 100000].map((s) => Math.ceil(pay_.amount / s) * s)]);
  const ways = h(`<div class="k-ways"></div>`);
  for (const v of [...notes].slice(0, 4)) {
    const b = h(`<button class="chip" aria-pressed="${Number(given) === v}">${v === pay_.amount ? "Tam" : plain(v).replace(",00", "")}</button>`);
    b.onclick = () => { given = String(v); render(stage); };
    ways.append(b);
  }
  el.append(ways);
  el.append(keypad(stage, given, (v) => (given = v)));
  const actions = h(`
    <div class="k-actions">
      <button class="secondary-btn">Geri</button>
      <button class="pay-btn cash" ${change < 0 ? "disabled" : ""}>Tahsil et</button>
    </div>`);
  actions.querySelector(".secondary-btn").onclick = () => { step = "pick"; render(stage); };
  actions.querySelector(".pay-btn").onclick = () => take(stage, t, pay_, "cash", change);
  el.append(actions);
}

function keypad(stage, value, set) {
  const keys = h(`<div class="k-keys"></div>`);
  for (const k of ["1", "2", "3", "4", "5", "6", "7", "8", "9", "00", "0", "⌫"]) {
    const b = h(`<button aria-label="${k === "⌫" ? "Sil" : k}">${k}</button>`);
    b.onclick = () => {
      const cur = value ?? "";
      set(k === "⌫" ? cur.slice(0, -1) : (cur + k).replace(/^0+/, "").slice(0, 8));
      render(stage);
    };
    keys.append(b);
  }
  return keys;
}

function take(stage, t, pay_, method, change = 0) {
  const info = { method, amount: pay_.amount, change, p: null, wasShare: pay_.kind === "share" };
  if (pay_.kind === "share") plan.done++;
  const items = pay_.kind === "items" && pay_.amount === pay_.items.reduce((s, x) => s + x.amount, 0) ? pay_.items.map((x) => x.ref) : [];
  sel = new Set(); entry = null; step = "pick"; given = ""; sharing = null;
  toast = info;
  info.p = pay(t, { amount: pay_.amount, method, items });
  setTimeout(() => { if (toast === info) { toast = null; render(stage); } }, 6000);
}

function toastEl(stage, t) {
  const info = toast;
  const el = h(`
    <div class="k-toast ${info.method}" role="status">
      <span><b>${info.method === "cash" ? "Nakit" : "Kart"} · ${money(info.amount)}</b> alındı${info.change > 0 ? ` · para üstü ${money(info.change)}` : ""}</span>
      <button>Geri al</button>
    </div>`);
  el.querySelector("button").onclick = () => {
    toast = null;
    if (info.wasShare && plan) plan.done--;
    undo(t, info.p);
  };
  return el;
}

// ---------- Paid in full ----------
function done(stage, t) {
  const el = h(`
    <div class="done">
      <span class="done-mark">✓</span>
      <div class="big">${esc(t.name)} ödendi</div>
      <div class="muted">${t.payments.length} ödeme · ${money(total(t))}</div>
      <div class="done-actions"><button class="secondary-btn">Son ödemeyi geri al</button><button class="pay-btn paid">Masayı kapat</button></div>
    </div>`);
  const [back, close] = el.querySelectorAll("button");
  back.onclick = () => { toast = null; undo(t, t.payments.at(-1)); };
  close.onclick = () => closeTable(t);
  stage.append(el);
}

// ---------- The bill changed while the cashier was on it ----------
export function notice(stage, ev) {
  stage.querySelector(".notice")?.remove();
  const what = ev.added.map((l) => `${l.qty} ${l.name}`).join(", ");
  const n = h(`
    <div class="notice" role="status">
      <strong>Hesap değişti</strong>
      <span>${esc(ev.table.name)} yeni sipariş verdi: ${esc(what)}. Kalan ${money(ev.before)} → <b>${money(ev.after)}</b>. Seçimin korundu.</span>
      <button>Tamam</button>
    </div>`);
  n.querySelector("button").onclick = () => n.remove();
  stage.append(n);
}
