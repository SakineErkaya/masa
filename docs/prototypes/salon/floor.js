// The three directions and the parts they share. Throwaway prototype code.
import {
  COLS, MAX_SPAN, PRESETS, ROWS, SEAT_CHOICES, addTable, areas, byId, cellAt, change, drawPlan, emit, fits,
  inArea, money, nearestFit, newCode, place, placed, qrSvg, removeTable, state, unplaced, undo,
} from "./core.js";

const $ = (sel, root = document) => root.querySelector(sel);
// replaceChildren without the empty parts (null, false) that conditional pieces leave
const fill = (el, ...kids) => el.replaceChildren(...kids.flat().filter((k) => k != null && k !== false));
const h = (tag, props = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "class") el.className = v;
    else if (v !== false && v != null) el.setAttribute(k, v === true ? "" : v);
  }
  el.append(...kids.flat().filter((k) => k != null && k !== false));
  return el;
};

export const DIRECTIONS = {
  a: { name: "Tuval", hint: "Masayı sürükle, köşesinden çekip büyüt. Alttaki raftan plana bırak." },
  b: { name: "Yerleştir", hint: "Masaya dokun, sonra koymak istediğin yere dokun." },
  c: { name: "Canlı plan", hint: "Salon şu an nasıl? Düzenlemek için “Düzenle”yi aç." },
};

const ui = { dir: "a", editing: false, confirmCode: false, printScope: "area" };

// ---------- Area tabs, with the selected one's background sliding between tabs ----------
function renderAreas(el) {
  fill(el, 
    ...areas.map((a) =>
      h("button", {
        class: "area-tab", role: "tab", "aria-selected": String(a.id === state.area),
        onclick: () => { state.area = a.id; state.selected = null; emit(); },
      }, a.name, h("small", {}, String(inArea(a.id).length))),
    ),
    h("button", {
      class: "area-tab add", onclick: () => {
        const name = prompt("Bölümün adı", "Teras");
        if (!name?.trim()) return;
        const id = `a${Date.now()}`;
        areas.push({ id, name: name.trim() });
        state.area = id;
        emit({ type: "saved", label: `${name.trim()} eklendi` });
      },
    }, "+ Bölüm"),
    h("i", { class: "slider", "aria-hidden": "true" }),
  );
  requestAnimationFrame(() => {
    const on = $(".area-tab[aria-selected=true]", el);
    const s = $(".slider", el);
    if (!on || !s) return;
    s.style.width = `${on.offsetWidth}px`;
    s.style.transform = `translateX(${on.offsetLeft}px)`;
  });
}

// ---------- Inspector: the selected table, or the area when nothing is selected ----------
function chip(label, pressed, onclick, extra = {}) {
  return h("button", { class: "chip", "aria-pressed": String(pressed), onclick, ...extra }, label);
}

function statusOf(table) {
  const l = table.live;
  if (!l) return { key: "free", text: "Boş" };
  if (l.waiting) return { key: "waiting", text: `${l.waiting} sipariş onay bekliyor` };
  if (l.paid) return { key: "paid", text: "Hepsi ödendi, kapatılabilir" };
  return { key: "open", text: `${l.open} dakikadır açık` };
}

function serviceCard(table) {
  const s = statusOf(table);
  const l = table.live;
  return h("section", { class: `status-card s-${s.key}` },
    h("strong", {}, s.text),
    l ? h("p", {}, `${l.kurus ? money(l.kurus) : "Henüz onaylı sipariş yok"} · ${l.open} dk`) : h("p", {}, `${table.seats} kişilik`),
    l
      ? h("div", { class: "row" },
          h("button", { class: "secondary-btn" }, l.waiting ? "Siparişleri gör" : "Kasada aç"))
      : null,
  );
}

function inspector(el) {
  const table = byId(state.selected);
  const service = ui.dir === "c" && !ui.editing;
  if (!table) {
    const list = inArea();
    const seats = placed().reduce((a, t) => a + t.seats, 0);
    const busy = list.filter((t) => t.live).length;
    fill(el, 
      h("h2", {}, areas.find((a) => a.id === state.area)?.name ?? ""),
      h("p", { class: "muted" }, service
        ? `${list.length} masadan ${busy} tanesi dolu.`
        : `${placed().length} masa planda, toplam ${seats} kişilik.`),
      h("p", { class: "hint" }, DIRECTIONS[ui.dir].hint),
      service ? legend() : null,
      ui.dir === "a" && unplaced().length
        ? h("p", { class: "muted small" }, `${unplaced().length} masa henüz planda değil: alttaki rafta.`)
        : null,
    );
    return;
  }

  const name = h("input", {
    class: "name-input", value: table.name, "aria-label": "Masanın adı", maxlength: "40",
    onchange: (e) => e.target.value.trim() && change(table, { name: e.target.value.trim() }, "Ad değişti"),
    onkeydown: (e) => e.key === "Enter" && e.target.blur(),
  });
  if (service) {
    fill(el, h("h2", {}, table.name), serviceCard(table));
    return;
  }
  const preset = (p) => p.shape === table.shape && p.w === table.w && p.h === table.h && p.seats === table.seats;
  const resize = (p) => {
    const spot = table.x === null || fits(table, table.x, table.y, p.w, p.h)
      ? { x: table.x, y: table.y }
      : nearestFit(table, table.x, table.y, p.w, p.h);
    if (!spot) return;
    change(table, { shape: p.shape, w: p.w, h: p.h, seats: p.seats, x: spot.x, y: spot.y }, `${table.name}: ${p.label}`);
  };
  const busy = Boolean(table.live);

  fill(el, 
    name,
    h("h3", {}, "Boyut"),
    h("div", { class: "chips" }, PRESETS.map((p) => chip(p.label, preset(p), () => resize(p)))),
    h("h3", {}, "Kişi"),
    h("div", { class: "chips seats" }, SEAT_CHOICES.map((n) =>
      chip(String(n), table.seats === n, () => change(table, { seats: n }, `${table.name}: ${n} kişi`)))),
    h("h3", {}, "Şekil"),
    h("div", { class: "chips" },
      chip("Köşeli", table.shape === "RECT", () => change(table, { shape: "RECT" }, `${table.name} köşeli`)),
      chip("Yuvarlak", table.shape === "ROUND", () => change(table, { shape: "ROUND" }, `${table.name} yuvarlak`))),
    h("h3", {}, "QR"),
    h("div", { class: "qr-row" },
      h("span", { class: "qr" }),
      h("div", {},
        h("p", { class: "small muted url" }, `masa.app/m/lezzet/${table.code}`),
        h("div", { class: "row" },
          h("button", { class: "secondary-btn sm", onclick: () => openPrint("one") }, "Yazdır"),
          ui.confirmCode
            ? h("button", { class: "secondary-btn sm danger", onclick: () => { ui.confirmCode = false; newCode(table); } }, "Eski QR çalışmaz olur, yenile")
            : h("button", { class: "secondary-btn sm", onclick: () => { ui.confirmCode = true; emit(); } }, "Kodu yenile")))),
    h("div", { class: "foot" },
      table.x === null
        ? (ui.dir !== "b"
            ? h("button", { class: "secondary-btn", onclick: () => {
                const spot = nearestFit(table, 0, 0);
                if (spot) change(table, { x: spot.x, y: spot.y }, `${table.name} plana kondu`);
              } }, "Plana koy")
            : h("p", { class: "hint" }, `${table.name}'i koymak istediğin yere dokun.`))
        : h("button", { class: "secondary-btn", onclick: () => change(table, { x: null, y: null }, `${table.name} plandan çıktı`) }, "Plandan çıkar"),
      h("button", {
        class: "secondary-btn danger", disabled: busy,
        title: busy ? "Masada açık adisyon var; önce kasada kapatın." : null,
        onclick: () => removeTable(table),
      }, "Masayı kaldır"),
      busy ? h("p", { class: "small muted" }, "Açık adisyon var; kapanınca kaldırılabilir.") : null,
    ),
  );
  $(".qr", el).innerHTML = qrSvg(table.code);
}

function legend() {
  return h("ul", { class: "legend" },
    h("li", { class: "s-free" }, "Boş"),
    h("li", { class: "s-open" }, "Dolu"),
    h("li", { class: "s-waiting" }, "Onay bekleyen sipariş"),
    h("li", { class: "s-paid" }, "Ödendi"));
}

// ---------- Saved toast with undo ----------
let toastTimer;
export function toast(el, ev) {
  if (ev.type !== "saved" || !ev.label) return;
  fill(el, 
    h("span", {}, h("strong", {}, ev.label), h("small", {}, "Kaydedildi")),
    h("button", { onclick: () => { undo(); el.hidden = true; } }, "Geri al"),
  );
  el.hidden = false;
  el.classList.remove("show");
  void el.offsetWidth;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.hidden = true), 5000);
}

// ---------- Dragging (Tuval, and Canlı plan while editing) ----------
function enableDrag(plan, { resize }) {
  let drag = null;
  const ghost = h("i", { class: "ghost", hidden: true });
  plan.append(ghost);

  plan.onpointerdown = (ev) => {
    const handle = ev.target.closest(".handle");
    const el = ev.target.closest(".table");
    if (!el) return;
    const table = byId(el.dataset.id);
    const c = cellAt(plan, ev);
    drag = { table, el, handle: Boolean(handle && resize), dx: c.x - table.x, dy: c.y - table.y, moved: false, to: null, sx: ev.clientX, sy: ev.clientY };
    el.setPointerCapture(ev.pointerId);
  };
  plan.onpointermove = (ev) => {
    if (!drag) return;
    if (!drag.moved && Math.hypot(ev.clientX - drag.sx, ev.clientY - drag.sy) < 4) return;
    drag.moved = true;
    const { table } = drag;
    const c = cellAt(plan, ev);
    const to = drag.handle
      ? { x: table.x, y: table.y, w: clamp(c.x - table.x + 1, 1, MAX_SPAN), h: clamp(c.y - table.y + 1, 1, MAX_SPAN) }
      : { x: clamp(c.x - drag.dx, 0, COLS - table.w), y: clamp(c.y - drag.dy, 0, ROWS - table.h), w: table.w, h: table.h };
    drag.to = to;
    drag.ok = fits(table, to.x, to.y, to.w, to.h);
    drag.el.classList.add("lifted");
    drag.el.classList.toggle("bad", !drag.ok);
    if (!drag.handle) drag.el.style.transform = `translate(${ev.clientX - drag.sx}px, ${ev.clientY - drag.sy}px)`;
    place(ghost, to);
    ghost.dataset.shape = table.shape;
    ghost.classList.toggle("bad", !drag.ok);
    ghost.hidden = false;
  };
  plan.onpointerup = () => {
    if (!drag) return;
    const { table, el, to, ok, moved, handle } = drag;
    drag = null;
    ghost.hidden = true;
    el.classList.remove("lifted", "bad");
    el.style.transform = "";
    if (!moved) { state.selected = table.id; ui.confirmCode = false; emit(); return; }
    if (!ok) { el.classList.add("shake"); setTimeout(() => el.classList.remove("shake"), 400); return; }
    if (handle) {
      // A resized table gets chairs for its new size: two per cell along the long side
      const seats = Math.min(12, 2 * Math.max(to.w, to.h));
      change(table, { w: to.w, h: to.h, seats }, `${table.name} büyüdü`);
    } else if (to.x !== table.x || to.y !== table.y) {
      state.selected = table.id;
      change(table, { x: to.x, y: to.y }, `${table.name} taşındı`);
    }
  };
}
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Tray under the plan (Tuval): tables not on the plan, dragged in or tapped
function renderTray(tray, plan) {
  const list = unplaced();
  tray.hidden = list.length === 0 && ui.dir !== "a";
  fill(tray, 
    h("span", { class: "tray-label" }, list.length ? "Planda değil" : "Bütün masalar planda"),
    ...list.map((table) => {
      const el = h("button", { class: "tray-item", "aria-pressed": String(state.selected === table.id) },
        h("i", { "data-shape": table.shape }), table.name, h("small", {}, `${table.seats} kişi`));
      el.onpointerdown = (ev) => trayDrag(ev, table, plan);
      return el;
    }),
    h("button", { class: "tray-item add", onclick: () => addTable(state.area) }, "+ Masa"),
  );
}

function trayDrag(ev, table, plan) {
  const ghost = $(".ghost", plan);
  const start = { x: ev.clientX, y: ev.clientY };
  let to = null;
  const move = (e) => {
    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) < 4) return;
    const r = plan.getBoundingClientRect();
    const inside = e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom;
    if (!inside) { ghost.hidden = true; to = null; return; }
    const c = cellAt(plan, e);
    to = { x: clamp(c.x, 0, COLS - table.w), y: clamp(c.y, 0, ROWS - table.h), w: table.w, h: table.h };
    place(ghost, to);
    ghost.dataset.shape = table.shape;
    ghost.classList.toggle("bad", !fits(table, to.x, to.y));
    ghost.hidden = false;
  };
  const up = () => {
    removeEventListener("pointermove", move);
    removeEventListener("pointerup", up);
    ghost.hidden = true;
    if (!to) { state.selected = table.id; emit(); return; }
    const spot = fits(table, to.x, to.y) ? to : nearestFit(table, to.x, to.y);
    if (!spot) return;
    state.selected = table.id;
    change(table, { x: spot.x, y: spot.y }, `${table.name} plana kondu`);
  };
  addEventListener("pointermove", move);
  addEventListener("pointerup", up);
}

// ---------- Yerleştir: the list on the left, and tap-to-place ----------
function renderList(el) {
  fill(el, 
    h("h2", {}, "Masalar"),
    ...inArea().map((table) =>
      h("button", {
        class: `list-item${table.x === null ? " off" : ""}`, "aria-pressed": String(state.selected === table.id),
        onclick: () => { state.selected = state.selected === table.id ? null : table.id; ui.confirmCode = false; emit(); },
      },
        h("i", { "data-shape": table.shape }),
        h("span", {}, table.name, h("small", {}, table.x === null ? "Planda değil" : `${table.seats} kişi`)))),
    h("button", { class: "list-item add", onclick: () => addTable(state.area) }, "+ Masa ekle"),
  );
}

function tapToPlace(plan) {
  const ghost = h("i", { class: "ghost", hidden: true });
  plan.append(ghost);
  plan.onpointermove = (ev) => {
    const table = byId(state.selected);
    if (!table || ev.target.closest(".table") || ev.pointerType !== "mouse") { ghost.hidden = true; return; }
    const c = cellAt(plan, ev);
    const to = { x: clamp(c.x - Math.floor(table.w / 2), 0, COLS - table.w), y: clamp(c.y - Math.floor(table.h / 2), 0, ROWS - table.h), w: table.w, h: table.h };
    const spot = fits(table, to.x, to.y) ? to : nearestFit(table, to.x, to.y);
    if (!spot) return;
    place(ghost, { ...spot, w: table.w, h: table.h });
    ghost.dataset.shape = table.shape;
    ghost.classList.remove("bad");
    ghost.hidden = false;
  };
  plan.onpointerleave = () => (ghost.hidden = true);
  plan.onclick = (ev) => {
    const hit = ev.target.closest(".table");
    if (hit) {
      state.selected = state.selected === hit.dataset.id ? null : hit.dataset.id;
      ui.confirmCode = false;
      emit();
      return;
    }
    const table = byId(state.selected);
    if (!table) return;
    const c = cellAt(plan, ev);
    const to = { x: clamp(c.x - Math.floor(table.w / 2), 0, COLS - table.w), y: clamp(c.y - Math.floor(table.h / 2), 0, ROWS - table.h) };
    const spot = fits(table, to.x, to.y) ? to : nearestFit(table, to.x, to.y);
    if (!spot) return;
    ghost.hidden = true;
    change(table, { x: spot.x, y: spot.y }, table.x === null ? `${table.name} plana kondu` : `${table.name} taşındı`);
  };
}

// ---------- Canlı plan: status on every table ----------
function liveDecor(el, table) {
  const s = statusOf(table);
  el.dataset.status = s.key;
  if (table.live) {
    const tag = table.live.waiting
      ? h("em", { class: "tag" }, `${table.live.waiting} bekliyor`)
      : table.live.paid ? h("em", { class: "tag" }, "Ödendi") : h("em", { class: "tag time" }, `${table.live.open} dk`);
    el.append(tag);
  }
}

// ---------- QR print sheet ----------
function openPrint(scope = "area") {
  ui.printScope = scope;
  const dialog = $("#print");
  renderPrint(dialog);
  dialog.showModal();
}

function renderPrint(dialog) {
  const sel = byId(state.selected);
  const list = ui.printScope === "one" && sel ? [sel] : ui.printScope === "all" ? [...placedAll()] : inArea();
  const pages = [];
  for (let i = 0; i < list.length; i += 6) pages.push(list.slice(i, i + 6));
  fill($(".print-bar", dialog),
    h("strong", {}, "QR yazdır"),
    h("div", { class: "chips" },
      sel ? chip(sel.name, ui.printScope === "one", () => { ui.printScope = "one"; renderPrint(dialog); }) : null,
      chip(areas.find((a) => a.id === state.area)?.name ?? "", ui.printScope === "area", () => { ui.printScope = "area"; renderPrint(dialog); }),
      chip("Bütün masalar", ui.printScope === "all", () => { ui.printScope = "all"; renderPrint(dialog); })),
    h("span", { class: "muted small" }, `${list.length} masa, ${pages.length} sayfa (A4, sayfada 6). Prototipte QR'lar örnek desen, okutulamaz.`),
    h("span", { class: "spacer" }),
    h("button", { class: "secondary-btn", onclick: () => dialog.close() }, "Kapat"),
    h("button", { class: "primary-btn sm", onclick: () => print() }, "Yazdır"),
  );
  $(".sheets", dialog).replaceChildren(...pages.map((page) =>
    h("div", { class: "sheet" }, ...page.map((table) => {
      const card = h("div", { class: "qr-card" },
        h("span", { class: "brand" }, "Lezzet Durağı"),
        h("strong", {}, table.name),
        h("span", { class: "qr" }),
        h("p", {}, "Menüyü görmek ve sipariş vermek için okutun"),
        h("small", {}, `masa.app/m/lezzet/${table.code}`));
      $(".qr", card).innerHTML = qrSvg(table.code);
      return card;
    }))));
}
const placedAll = () => areas.flatMap((a) => inArea(a.id));

// ---------- Mounting ----------
export function mount(dir) {
  ui.dir = dir;
  ui.editing = dir !== "c";
  const plan = $("#plan");
  const app = $(".app");
  app.dataset.dir = dir;
  $("#print").addEventListener("click", (e) => e.target.id === "print" && e.target.close());
  $("#print-all").onclick = () => openPrint("area");
  $("#edit").hidden = dir !== "c";
  $("#edit").onclick = () => {
    ui.editing = !ui.editing;
    $("#edit").setAttribute("aria-pressed", String(ui.editing));
    $("#edit").textContent = ui.editing ? "Düzenlemeyi bitir" : "Düzenle";
    paint();
  };

  plan.onclick = null;
  if (dir === "b") tapToPlace(plan);
  else {
    enableDrag(plan, { resize: true });
    plan.addEventListener("click", (ev) => {
      if (!ev.target.closest(".table") && !ev.target.closest(".ghost")) { state.selected = null; emit(); }
    });
  }

  // Arrow keys move the selected table one cell; Delete takes it off the plan
  addEventListener("keydown", (ev) => {
    const table = byId(state.selected);
    if (!table || table.x === null || ev.target.matches("input") || (dir === "c" && !ui.editing)) return;
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key];
    if (d) {
      ev.preventDefault();
      const [x, y] = [table.x + d[0], table.y + d[1]];
      if (fits(table, x, y)) change(table, { x, y }, `${table.name} taşındı`);
    }
    if (ev.key === "Escape") { state.selected = null; emit(); }
  });

  const paint = () => {
    app.dataset.editing = String(ui.editing);
    renderAreas($("#areas"));
    const decorate = (el, table) => {
      if (dir === "c") liveDecor(el, table);
      if (ui.editing && dir !== "b" && state.selected === table.id) el.append(h("i", { class: "handle", "aria-hidden": "true" }));
    };
    drawPlan(plan, placed(), decorate);
    if (dir === "a") renderTray($("#tray"), plan);
    else $("#tray").hidden = true;
    if (dir === "b") renderList($("#list"));
    plan.classList.toggle("placing", dir === "b" && Boolean(byId(state.selected)));
    inspector($("#side"));
    $("#where").textContent = dir === "c" && ui.editing
      ? "Düzenleme açık: masayı sürükle, köşesinden çekip büyüt. Masaların durumu düzenleme bitince geri gelir."
      : DIRECTIONS[dir].hint;
  };
  return paint;
}
