// Swiggy Campus module — inherited from the teammate's v2.2 build and refactored into the source project.
// Food delivery from campus kitchens, Dabba & tiffin subscriptions, the personal Student Food Budget,
// late-night discovery, advanced Dineout filters, Instamart essentials, Scenes, and the campus kitchen
// console. Everything here is a labelled simulation. Bill splitting, guests and outing budgets moved to
// the shared Split Smart engine (src/engine/money.ts); this module no longer carries its own copies.
/* eslint-disable */
// @ts-nocheck
import * as React from 'react';
import { act as j, getState as k, setState as O, useStore as A, simNow as sf, useNow as cf, clock as Sf, activeRes as Cf, restaurantOf as wf, activeTicket as Tf } from '../store';
import { RESTAURANTS as D, MENUS as Tu, build as hu, italian as Su, indian as Cu, cafe as wu } from '../data/seed';
import { inr as N, Photo as gh, RPhoto as bh, Rating as xh } from '../customer/ui';
import { bill as dd, linePrice as ld } from '../engine/pricing';
import { fmtTime as w } from '../engine/scheduler';
import { womenPref } from '../engine/womenPref';
import { WomenRuleText } from '../customer/WomenPref';
import { PROMPTS as Tg, startAI as bg } from '../customer/prompts';
import DashListen from '../restaurant/DashListen';
import { CP_KEY, cpRs, cpClamp, cpDay, cpPeriod, cpBudgetStats, cpDailyBars, cpWeekBars, cpDabbaPrice, cpOpenAt, cpCloseLateH, cpHoursLabel, CP_HOSTELS, CP_PLACES, CP_CATS, CP_FOOD_CUISINES, CP_BANNERS, CP_DINE_BANNERS, cpMi, CP_OUTLETS, CP_DINE_DELIVERY, CP_DABBA, CP_DINE_META, CP_NEW_DINE, cpDM, CP_DINE_MENUS, CP_DINE_FILTERS, CP_MOODS, CP_LATE_PRESETS, CP_BUDGET_EXAMPLES, CP_SAMPLE_EXPENSES } from './data';
const CR = React;
const {
  useState: useS,
  useEffect: useE,
  useMemo: useM,
  useRef: useR,
  Fragment: CFrag,
} = CR;
const CP_DEF = () => ({
  v: 1,
  tab: "main",
  stack: [{ n: "home", p: {} }],
  addr: { name: "Hostel 4", area: "IIT Bombay, Powai" },
  veg: false,
  cart: { rid: null, lines: [] },
  orders: [],
  seq: 1040,
  budget: null,
  expenses: [],
  subs: [],
  autoKitchen: true,
  recent: ["k1", "k2"],
  notes: {},
});
const cpS = (s) => s.campus || CP_DEF();
function cpSet(fn) {
  O((s) => {
    const c = cpS(s);
    const n = typeof fn === "function" ? fn(c) : { ...c, ...fn };
    return n === c ? s : { ...s, campus: n };
  });
}
function useCP(sel) {
  return A((s) => sel(cpS(s)));
}
const cpNow = () => Date.now();
function cpGo(n, p) {
  cpSet((c) => ({ ...c, stack: [...c.stack, { n, p: p || {} }] }));
  cpTop();
}
function cpBack() {
  cpSet((c) => ({
    ...c,
    stack: c.stack.length > 1 ? c.stack.slice(0, -1) : c.stack,
  }));
  cpTop();
}
function cpReplace(n, p) {
  cpSet((c) => ({ ...c, stack: [...c.stack.slice(0, -1), { n, p: p || {} }] }));
  cpTop();
}
function cpTab(tab, n, p) {
  if (tab === "dine") {
    j.go("home");
    return;
  }
  cpSet((c) => ({ ...c, tab, stack: [{ n: n || "home", p: p || {} }] }));
  if (k().screen !== "campus") j.go("campus");
  cpTop();
}
function cpTop() {
  try {
    document.querySelector(".phone-scroll")?.scrollTo(0, 0);
  } catch (e) {}
}
function cpAllOutlets() {
  const out = [...CP_OUTLETS];
  for (const rid of CP_DINE_DELIVERY) {
    const r = D.find((x) => x.id === rid);
    if (!r) continue;
    const m = CP_DINE_META[rid] || {};
    const items = (Tu[rid] || []).map((it) =>
      cpMi(
        it.id,
        it.name,
        it.price,
        it.diet,
        it.emoji,
        it.category || "Mains",
        it.desc,
        { prep: it.prepMin, dine: true, vegan: false },
      ),
    );
    out.push({
      id: "d" + rid,
      dine: rid,
      name: r.name,
      kind: "restaurant",
      emoji: r.emoji,
      hue: r.hue,
      cuisines: r.cuisines,
      rating: r.rating,
      ratings: r.ratingCount,
      cost1: Math.round(r.costForTwo / 2),
      dist: r.distanceKm,
      mins: 30 + Math.round(r.distanceKm * 3),
      tags:
        r.rating >= 4.4
          ? ["top", "verified", "hygiene"]
          : ["verified", "popular"],
      offers: ["deal", r.offer.pct >= 20 ? "p20" : "p10", "gold"],
      offerLabel: r.offer.label,
      hours: m.h || { open: "11:00", close: r.closesAt },
      near: [],
      vegOnly: !!r.pureVeg,
      blurb: r.area + " \u2022 also delivers to campus (demo)",
      items,
    });
  }
  return out;
}
let _cpOutCache = null;
function cpOutlets() {
  return _cpOutCache || (_cpOutCache = cpAllOutlets());
}
const cpOutlet = (id) => cpOutlets().find((o) => o.id === id);
const cpFindItem = (id) => {
  for (const o of cpOutlets()) {
    const it = o.items.find((i) => i.id === id);
    if (it) return { o, it };
  }
  return null;
};
const cpDietOk = (it, veg) => !veg || it.diet === "veg";
function cpCartAdd(o, it, qty) {
  cpSet((c) => {
    const cart =
      c.cart.rid && c.cart.rid !== o.id
        ? { rid: o.id, lines: [] }
        : { ...c.cart, rid: o.id };
    const ex = cart.lines.find((l) => l.id === it.id);
    const lines = ex
      ? cart.lines.map((l) =>
          l.id === it.id ? { ...l, qty: Math.max(0, l.qty + (qty || 1)) } : l,
        )
      : [
          ...cart.lines,
          {
            id: it.id,
            name: it.name,
            price: it.price,
            qty: qty || 1,
            diet: it.diet,
            emoji: it.emoji,
            prep: it.prep,
          },
        ];
    const ls = lines.filter((l) => l.qty > 0);
    return { ...c, cart: { rid: ls.length ? o.id : null, lines: ls } };
  });
}
const cpCartClear = () =>
  cpSet((c) => ({ ...c, cart: { rid: null, lines: [] } }));
function cpPrice(o, lines, opt) {
  const sub = lines.reduce((a2, l) => a2 + l.price * l.qty, 0);
  const has = (t) => (o.offers || []).includes(t);
  const pct = has("p20") ? 20 : has("p10") ? 10 : 0;
  const disc = pct
    ? Math.min(
        Math.round((sub * pct) / 100),
        o.kind === "restaurant" ? 150 : 40,
      )
    : 0;
  const delivery = has("freedel") && sub >= 99 ? 0 : o.dist > 1.5 ? 35 : 20;
  const pkg = has("nopkg") ? 0 : Math.min(25, 5 + lines.length * 2);
  const gst = Math.round((sub - disc) * 0.05);
  const gold = opt && opt.gold ? delivery : 0;
  const total = sub - disc + delivery - gold + pkg + gst;
  return { sub, disc, pct, delivery, gold, pkg, gst, total };
}
const CP_STEPS = [
  "placed",
  "accepted",
  "preparing",
  "ready",
  "out",
  "delivered",
];
const CP_STEP_LABEL = {
  placed: "Order placed",
  accepted: "Restaurant accepted",
  preparing: "Preparing your food",
  ready: "Food is ready",
  out: "On the way",
  delivered: "Delivered",
  rejected: "Restaurant declined",
};
const CP_AUTO_MS = {
  placed: 3500,
  accepted: 4500,
  preparing: 7e3,
  ready: 3500,
  out: 6500,
};
function cpPlaceOrder(info) {
  let id;
  cpSet((c) => {
    const seq = c.seq + 1;
    id = "SW-" + seq;
    const at = cpNow();
    const o = {
      id,
      kind: info.kind || "delivery",
      rid: info.rid,
      rest: info.rest,
      lines: info.lines,
      price: info.price,
      addr: info.addr,
      when: info.when || "asap",
      pay: info.pay || "UPI (simulated)",
      status: "placed",
      t: { placed: at },
      placedAt: at,
      cat: info.cat || "Delivery order",
      prepMin: Math.max(...info.lines.map((l) => l.prep || 8)),
      note: info.note || "",
    };
    const e = {
      id: "e" + seq,
      at,
      place: info.rest,
      amount: info.price.total,
      cat: o.cat,
      status: "Paid (simulated)",
      ref: id,
    };
    return {
      ...c,
      seq,
      orders: [o, ...c.orders],
      expenses: [e, ...c.expenses],
      cart: { rid: null, lines: [] },
      recent: [info.rid, ...c.recent.filter((x) => x !== info.rid)].slice(0, 6),
    };
  });
  return id;
}
function cpSetStatus(id, status, extra) {
  cpSet((c) => {
    const o = c.orders.find((x) => x.id === id);
    if (!o || o.status === status) return c;
    const orders = c.orders.map((x) =>
      x.id === id
        ? { ...x, status, t: { ...x.t, [status]: cpNow() }, ...(extra || {}) }
        : x,
    );
    const expenses =
      status === "rejected"
        ? c.expenses.map((e) =>
            e.ref === id ? { ...e, status: "Refunded" } : e,
          )
        : c.expenses;
    return { ...c, orders, expenses };
  });
}
function cpTickKitchen() {
  const c = cpS(k());
  if (!c.autoKitchen) return;
  const now = cpNow();
  for (const o of c.orders) {
    const ms = CP_AUTO_MS[o.status];
    if (!ms) continue;
    const last = o.t[o.status] || o.placedAt;
    if (now - last >= ms) {
      const nx = CP_STEPS[CP_STEPS.indexOf(o.status) + 1];
      cpSetStatus(o.id, nx);
    }
  }
}
function useKitchenTicker() {
  useE(() => {
    const t = setInterval(cpTickKitchen, 1500);
    return () => clearInterval(t);
  }, []);
}
function useTick(ms) {
  const [, f] = useS(0);
  useE(() => {
    const t = setInterval(() => f((x) => x + 1), ms);
    return () => clearInterval(t);
  }, [ms]);
  return Date.now();
}
function cpAddExpense(e) {
  cpSet((c) => ({
    ...c,
    expenses: [
      { id: "m" + Date.now().toString(36), at: cpNow(), status: "Paid", ...e },
      ...c.expenses,
    ],
  }));
}
function cpDelExpense(id) {
  cpSet((c) => ({
    ...c,
    expenses: c.expenses.filter((x) => x.id !== id || x.ref),
  }));
}
function cpSetBudget(b, sample) {
  cpSet((c) => {
    let expenses = c.expenses;
    if (sample && !expenses.some((e) => e.sample)) {
      const now = cpNow();
      expenses = [
        ...expenses,
        ...CP_SAMPLE_EXPENSES.map(([d, place, amount, cat], i) => ({
          id: "s" + i,
          at: now - d * cpDay - i * 36e5,
          place,
          amount,
          cat,
          status: "Paid",
          sample: true,
          manual: cat.startsWith("Manual"),
        })),
      ];
    }
    return { ...c, budget: b, expenses };
  });
}
function cpSubscribe(sub) {
  cpSet((c) => {
    const seq = c.seq + 1;
    const s = {
      ...sub,
      id: "SUB-" + seq,
      createdAt: cpNow(),
      status: "active",
    };
    const e = {
      id: "e" + seq,
      at: cpNow(),
      place: sub.name,
      amount: sub.price.total,
      cat: "Dabba subscription",
      status: "Paid (simulated)",
      ref: s.id,
    };
    return { ...c, seq, subs: [s, ...c.subs], expenses: [e, ...c.expenses] };
  });
}
function cpCancelSub(id) {
  cpSet((c) => ({
    ...c,
    subs: c.subs.map((s) => (s.id === id ? { ...s, status: "cancelled" } : s)),
  }));
}
const CPVeg = ({ d }) =>
  /* @__PURE__ */ CR.createElement(
    "span",
    {
      className: "cp-veg " + (d === "nonveg" ? "nv" : d === "egg" ? "eg" : ""),
      title: d === "nonveg" ? "Non-veg" : d === "egg" ? "Contains egg" : "Veg",
    },
    /* @__PURE__ */ CR.createElement("i", null),
  );
const CPStar = ({ v }) =>
  /* @__PURE__ */ CR.createElement(
    "span",
    { className: "cp-star" },
    "\u2605",
    " ",
    v.toFixed(1),
  );
function CPSheet({ title, onClose, children, foot, tall }) {
  return /* @__PURE__ */ CR.createElement(
    "div",
    { className: "sheet-bg", onClick: onClose },
    /* @__PURE__ */ CR.createElement(
      "div",
      {
        className: "sheet cp-sheet" + (tall ? " tall" : ""),
        onClick: (e) => e.stopPropagation(),
      },
      /* @__PURE__ */ CR.createElement(
        "div",
        { className: "between", style: { marginBottom: 6 } },
        /* @__PURE__ */ CR.createElement(
          "div",
          { className: "b", style: { fontSize: 17 } },
          title,
        ),
        /* @__PURE__ */ CR.createElement(
          "button",
          { className: "cp-x", onClick: onClose, "aria-label": "Close" },
          "\u2715",
        ),
      ),
      /* @__PURE__ */ CR.createElement(
        "div",
        { className: "cp-sheet-body" },
        children,
      ),
      foot
        ? /* @__PURE__ */ CR.createElement(
            "div",
            { className: "cp-sheet-foot" },
            foot,
          )
        : null,
    ),
  );
}
function CPTop({ title, sub, back = true, right, onBack }) {
  return /* @__PURE__ */ CR.createElement(
    "div",
    { className: "cp-top" },
    back
      ? /* @__PURE__ */ CR.createElement(
          "button",
          {
            className: "cp-back",
            onClick: onBack || cpBack,
            "aria-label": "Back",
          },
          "\u2190",
        )
      : null,
    /* @__PURE__ */ CR.createElement(
      "div",
      { style: { minWidth: 0, flex: 1 } },
      /* @__PURE__ */ CR.createElement("div", { className: "cp-top-t" }, title),
      sub
        ? /* @__PURE__ */ CR.createElement(
            "div",
            { className: "cp-top-s" },
            sub,
          )
        : null,
    ),
    right,
  );
}
function CPCheck({ on, children, onClick, type }) {
  return /* @__PURE__ */ CR.createElement(
    "button",
    {
      type: "button",
      className: "cp-opt " + (on ? "on" : ""),
      onClick,
      role: type || "checkbox",
      "aria-checked": on,
    },
    /* @__PURE__ */ CR.createElement(
      "span",
      { className: "cp-box" },
      on ? "\u2713" : "",
    ),
    children,
  );
}
function CPEmpty({ emoji, t, s, cta }) {
  return /* @__PURE__ */ CR.createElement(
    "div",
    { className: "cp-empty" },
    /* @__PURE__ */ CR.createElement("div", { style: { fontSize: 34 } }, emoji),
    /* @__PURE__ */ CR.createElement("div", { className: "b" }, t),
    s
      ? /* @__PURE__ */ CR.createElement("div", { className: "small muted" }, s)
      : null,
    cta,
  );
}
function CPVoice({ onText }) {
  const [on, setOn] = useS(false);
  const start = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SR) {
      try {
        const r = new SR();
        r.lang = "en-IN";
        r.onresult = (e) => {
          onText(e.results[0][0].transcript);
          setOn(false);
        };
        r.onerror = () => {
          setOn(false);
        };
        r.onend = () => setOn(false);
        setOn(true);
        r.start();
        return;
      } catch (e) {}
    }
    setOn(true);
    setTimeout(() => {
      onText("biryani");
      setOn(false);
    }, 1400);
  };
  return /* @__PURE__ */ CR.createElement(
    "button",
    {
      className: "cp-mic " + (on ? "on" : ""),
      onClick: start,
      "aria-label": "Voice search",
      title: on ? "Listening\u2026" : "Voice search",
    },
    on ? "\u{1F534}" : "\u{1F3A4}",
  );
}
function CPFeat({ children }) {
  return /* @__PURE__ */ CR.createElement(
    "div",
    { className: "cp-feat" },
    children,
  );
}
const CPBh = (p) => CR.createElement(bh, p);
const CPXh = (p) => CR.createElement(xh, p);
const CPGh = (p) => CR.createElement(gh, p);
function cpResetState(e, t) {
  const c = t.campus || CP_DEF();
  return {
    ...e,
    screen: "campus",
    campus: {
      ...c,
      tab: "main",
      stack: [{ n: "home", p: {} }],
      dine: void 0,
      ff: void 0,
    },
  };
}
function CPAcc({ t, n, o, setO, children }) {
  const open = o === t;
  return /* @__PURE__ */ CR.createElement(
    "div",
    { className: "cp-acc " + (open ? "open" : "") },
    /* @__PURE__ */ CR.createElement(
      "button",
      {
        className: "cp-acc-h",
        onClick: () => setO(open ? "" : t),
        "aria-expanded": open,
      },
      /* @__PURE__ */ CR.createElement(
        "span",
        null,
        t,
        n
          ? /* @__PURE__ */ CR.createElement("i", { className: "cp-acc-n" }, n)
          : null,
      ),
      /* @__PURE__ */ CR.createElement("b", null, open ? "\u25B4" : "\u25BE"),
    ),
    open
      ? /* @__PURE__ */ CR.createElement(
          "div",
          { className: "cp-acc-b" },
          children,
        )
      : null,
  );
}
const CP_FF0 = () => ({
  sort: "rel",
  time: null,
  sched: {
    date: /* @__PURE__ */ new Date().toISOString().slice(0, 10),
    time: "13:00",
  },
  rating: 0,
  offers: [],
  price: [],
  diet: [],
  trust: [],
  cuisines: [],
  nopkg: false,
  maxPrice: null,
  dishCat: null,
  home: false,
  late: false,
});
const CP_SORTS = [
  ["rel", "Relevance"],
  ["dist", "Distance: Low to High"],
  ["price", "Price: Low to High"],
  ["rating", "Rating: High to Low"],
  ["time", "Delivery Time: Low to High"],
  ["c1a", "Cost for One: Low to High"],
  ["c1d", "Cost for One: High to Low"],
];
const CP_OFFERS = [
  ["deal", "Deals of the Day"],
  ["gold", "Gold Offers"],
  ["bogo", "Buy One Get One"],
  ["p10", "10% Off or More"],
  ["p20", "20% Off or More"],
  ["freedel", "Free Delivery"],
  ["nopkg", "No Packaging Charges"],
];
const CP_PRICES = [
  ["Below \u20B9200", 0, 200],
  ["\u20B9200\u2013\u20B9400", 200, 400],
  ["\u20B9400\u2013\u20B9600", 400, 600],
  ["\u20B9600\u2013\u20B9800", 600, 800],
  ["\u20B9800\u2013\u20B91,000", 800, 1e3],
  ["Above \u20B91,000", 1e3, 1e9],
];
const CP_DIETS = ["Vegetarian", "Non-Vegetarian", "Vegan", "Jain", "Eggless"];
const CP_TRUST = [
  ["hygiene", "High Hygiene Rating"],
  ["top", "Top Rated"],
  ["popular", "Popular Choice"],
  ["verified", "Verified Restaurant"],
];
const CP_CATKEY = {
  salad: ["salad", "sprouts"],
  pasta: ["pasta", "penne"],
  burger: ["burger"],
  pizza: ["pizza"],
  north: [
    "north indian",
    "punjabi",
    "mughlai",
    "thali",
    "dal ",
    "paneer",
    "roti",
  ],
  sandwich: ["sandwich"],
  icecream: ["ice cream", "scoop", "sorbet", "shake"],
  biryani: ["biryani"],
  friedrice: ["fried rice", "noodles", "rice bowl"],
  south: ["south indian", "idli", "dosa", "upma", "vada"],
  rolls: ["roll", "wrap"],
  desserts: ["dessert", "brownie", "jamun", "cupcake", "shrikhand"],
  healthy: ["healthy"],
  chinese: [
    "chinese",
    "noodles",
    "manchurian",
    "fried rice",
    "hakka",
    "momo",
    "schezwan",
  ],
  bev: ["beverage", "chai", "coffee", "chaas"],
};
const cpMin = (d) => d.getHours() * 60 + d.getMinutes();
const cpNowMin = () => cpMin(new Date(sf(k())));
function cpIsOpen(o, min) {
  return cpOpenAt(o.hours, min == null ? cpNowMin() : min);
}
function cpOpenLabel(o) {
  const op = cpIsOpen(o);
  if (o.hours.h24) return "Open 24 hours";
  const [h, m] = (op ? o.hours.close : o.hours.open).split(":").map(Number);
  const t =
    (h % 12 || 12) +
    (m ? ":" + String(m).padStart(2, "0") : "") +
    (h >= 12 ? " PM" : " AM");
  return op ? "Open till " + t : "Opens at " + t;
}
function cpCatMatch(cat, o) {
  const keys = CP_CATKEY[cat] || [cat];
  const hay =
    (
      o.cuisines.join(" ") +
      " " +
      o.items.map((i) => i.name + " " + i.cat).join(" ")
    ).toLowerCase() + " ";
  return keys.some((kk) => hay.includes(kk));
}
function cpItemsOf(o, ff, veg) {
  let its = o.items.filter((i) => cpDietOk(i, veg));
  if (ff.cat) {
    const keys = CP_CATKEY[ff.cat] || [];
    const m = its.filter((i) =>
      keys.some((kk) =>
        (i.name + " " + i.cat + " ").toLowerCase().includes(kk),
      ),
    );
    if (m.length) its = m;
  }
  return its;
}
function cpFilterOutlets(list, ff, f, veg) {
  const q = (ff.q || "").trim().toLowerCase();
  let r = list.filter((o) => {
    const its = o.items.filter((i) => cpDietOk(i, veg));
    if (!its.length) return false;
    if (
      q &&
      !(
        o.name.toLowerCase().includes(q) ||
        o.cuisines.some((c) => c.toLowerCase().includes(q)) ||
        its.some(
          (i) =>
            i.name.toLowerCase().includes(q) || i.cat.toLowerCase().includes(q),
        )
      )
    )
      return false;
    if (ff.cat && !cpCatMatch(ff.cat, o)) return false;
    if (f.rating && o.rating < f.rating) return false;
    if (f.offers.length && !f.offers.some((x) => o.offers.includes(x)))
      return false;
    if (f.nopkg && !o.offers.includes("nopkg")) return false;
    if (
      f.price.length &&
      !its.some((i) =>
        f.price.some(
          (k2) => i.price >= CP_PRICES[k2][1] && i.price < CP_PRICES[k2][2],
        ),
      )
    )
      return false;
    if (f.diet.length) {
      const okd = f.diet.some((d) =>
        d === "Vegetarian"
          ? its.some((i) => i.diet === "veg")
          : d === "Non-Vegetarian"
            ? its.some((i) => i.diet === "nonveg")
            : d === "Vegan"
              ? its.some((i) => i.vegan)
              : d === "Jain"
                ? its.some((i) => i.jain)
                : its.some((i) => i.diet === "veg"),
      );
      if (!okd) return false;
    }
    if (
      f.trust.length &&
      !f.trust.every(
        (t) => o.tags.includes(t) || (t === "top" && o.rating >= 4.4),
      )
    )
      return false;
    if (f.cuisines.length && !f.cuisines.some((c) => o.cuisines.includes(c)))
      return false;
    if (f.time === "near" && o.mins > 25) return false;
    if (f.time === "fast" && o.mins > 15) return false;
    if (f.time === "sched") {
      const [h, m] = f.sched.time.split(":").map(Number);
      if (!cpOpenAt(o.hours, h * 60 + m)) return false;
    }
    if (f.maxPrice && !its.some((i) => i.price <= f.maxPrice)) return false;
    if (f.dishCat && !its.some((i) => i.cat === f.dishCat)) return false;
    if (f.home && !its.some((i) => i.home || i.healthy)) return false;
    if (f.late && !(o.hours.h24 || cpCloseLateH(o.hours) >= 1)) return false;
    return true;
  });
  const minP = (o) => Math.min(...o.items.map((i) => i.price));
  const S =
    {
      rel: (a2, b) => b.rating * 10 - b.dist - (a2.rating * 10 - a2.dist),
      dist: (a2, b) => a2.dist - b.dist,
      price: (a2, b) => minP(a2) - minP(b),
      rating: (a2, b) => b.rating - a2.rating,
      time: (a2, b) => a2.mins - b.mins,
      c1a: (a2, b) => a2.cost1 - b.cost1,
      c1d: (a2, b) => b.cost1 - a2.cost1,
    }[f.sort] || (() => 0);
  return r.sort(S);
}
const cpFcount = (f) =>
  (f.sort !== "rel" ? 1 : 0) +
  (f.time ? 1 : 0) +
  (f.rating ? 1 : 0) +
  f.offers.length +
  f.price.length +
  f.diet.length +
  f.trust.length +
  f.cuisines.length +
  (f.nopkg ? 1 : 0);
function CPHead({ q, setQ, placeholder, theme, hideVeg }) {
  const c = useCP((c2) => c2);
  const [loc, setLoc] = useS(false),
    [prof, setProf] = useS(false);
  return /* @__PURE__ */ CR.createElement(
    "div",
    { className: "cp-head " + (theme || "") },
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "between" },
      /* @__PURE__ */ CR.createElement(
        "button",
        {
          className: "cp-loc",
          onClick: () => setLoc(true),
          "aria-label": "Change delivery address",
        },
        /* @__PURE__ */ CR.createElement(
          "span",
          { className: "cp-loc1" },
          "\u{1F4CD}",
          " ",
          c.addr.name,
          " ",
          /* @__PURE__ */ CR.createElement(
            "span",
            { className: "cp-caret" },
            "\u25BE",
          ),
        ),
        /* @__PURE__ */ CR.createElement(
          "span",
          { className: "cp-loc2" },
          c.addr.area,
        ),
      ),
      /* @__PURE__ */ CR.createElement(
        "button",
        {
          className: "cp-avatar",
          onClick: () => setProf(true),
          "aria-label": "Profile",
        },
        "A",
      ),
    ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "cp-searchrow" },
      /* @__PURE__ */ CR.createElement(
        "div",
        { className: "cp-search" },
        /* @__PURE__ */ CR.createElement("span", null, "\u{1F50D}"),
        /* @__PURE__ */ CR.createElement("input", {
          value: q,
          onChange: (e) => setQ(e.target.value),
          placeholder: placeholder || "Restaurant name or a dish\u2026",
          "aria-label": "Search",
        }),
        q
          ? /* @__PURE__ */ CR.createElement(
              "button",
              { onClick: () => setQ(""), "aria-label": "Clear search" },
              "\u2715",
            )
          : null,
        /* @__PURE__ */ CR.createElement(CPVoice, { onText: setQ }),
      ),
      hideVeg
        ? null
        : /* @__PURE__ */ CR.createElement(
            "label",
            { className: "cp-veg-toggle" },
            /* @__PURE__ */ CR.createElement("span", null, "VEG"),
            /* @__PURE__ */ CR.createElement("input", {
              type: "checkbox",
              checked: c.veg,
              onChange: (e) => cpSet({ veg: e.target.checked }),
              "aria-label": "Veg only",
            }),
            /* @__PURE__ */ CR.createElement("i", null),
          ),
    ),
    loc
      ? /* @__PURE__ */ CR.createElement(CPLocation, {
          onClose: () => setLoc(false),
        })
      : null,
    prof
      ? /* @__PURE__ */ CR.createElement(CPProfile, {
          onClose: () => setProf(false),
        })
      : null,
  );
}
function CPLocation({ onClose }) {
  const [t, setT] = useS("");
  const all = [
    ...CP_HOSTELS.map((h) => ({ name: h, area: "IIT Bombay, Powai" })),
    ...CP_PLACES.map((p) => ({
      name: p.split(" / ")[0],
      area: "IIT Bombay campus",
    })),
    { name: "Hiranandani Gardens", area: "Powai, Mumbai" },
    { name: "Powai Plaza", area: "Powai, Mumbai" },
  ].filter((x) => x.name.toLowerCase().includes(t.toLowerCase()));
  return /* @__PURE__ */ CR.createElement(
    CPSheet,
    { title: "Deliver to", onClose, tall: true },
    /* @__PURE__ */ CR.createElement("input", {
      className: "cp-input",
      placeholder: "Search hostel or campus location",
      value: t,
      onChange: (e) => setT(e.target.value),
    }),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "cp-list" },
      all.map((x) =>
        /* @__PURE__ */ CR.createElement(
          "button",
          {
            key: x.name,
            className: "cp-row",
            onClick: () => {
              cpSet({ addr: x });
              onClose();
            },
          },
          /* @__PURE__ */ CR.createElement("span", null, "\u{1F4CD}"),
          /* @__PURE__ */ CR.createElement(
            "span",
            { style: { flex: 1, textAlign: "left" } },
            /* @__PURE__ */ CR.createElement("b", null, x.name),
            /* @__PURE__ */ CR.createElement("br", null),
            /* @__PURE__ */ CR.createElement(
              "span",
              { className: "xs muted" },
              x.area,
            ),
          ),
        ),
      ),
      !all.length
        ? /* @__PURE__ */ CR.createElement(
            "div",
            { className: "small muted", style: { padding: 12 } },
            "No match. Try \\u201CHostel 9\\u201D.",
          )
        : null,
    ),
  );
}
function CPProfile({ onClose }) {
  const nOrders = useCP((c) => c.orders.length);
  return /* @__PURE__ */ CR.createElement(
    CPSheet,
    { title: "Aarav Sharma", onClose },
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "small muted", style: { marginBottom: 8 } },
      "IIT Bombay \\u2022 demo profile",
    ),
    /* @__PURE__ */ CR.createElement(
      "button",
      {
        className: "cp-row",
        onClick: () => {
          onClose();
          cpTab("food", "orders");
        },
      },
      /* @__PURE__ */ CR.createElement("span", null, "\u{1F9FE}"),
      /* @__PURE__ */ CR.createElement(
        "span",
        { style: { flex: 1, textAlign: "left" } },
        /* @__PURE__ */ CR.createElement("b", null, "My orders"),
        /* @__PURE__ */ CR.createElement("br", null),
        /* @__PURE__ */ CR.createElement(
          "span",
          { className: "xs muted" },
          nOrders,
          " placed in this prototype",
        ),
      ),
    ),
    /* @__PURE__ */ CR.createElement(
      "button",
      {
        className: "cp-row",
        onClick: () => {
          onClose();
          cpTab("mess", "budget");
        },
      },
      /* @__PURE__ */ CR.createElement("span", null, "\u{1F4B0}"),
      /* @__PURE__ */ CR.createElement(
        "span",
        { style: { flex: 1, textAlign: "left" } },
        /* @__PURE__ */ CR.createElement("b", null, "My Food Budget"),
        /* @__PURE__ */ CR.createElement("br", null),
        /* @__PURE__ */ CR.createElement(
          "span",
          { className: "xs muted" },
          "Weekly / monthly tracker",
        ),
      ),
    ),
    /* @__PURE__ */ CR.createElement(
      "button",
      {
        className: "cp-row",
        onClick: () => {
          onClose();
          cpTab("mess", "subs");
        },
      },
      /* @__PURE__ */ CR.createElement("span", null, "\u{1F962}"),
      /* @__PURE__ */ CR.createElement(
        "span",
        { style: { flex: 1, textAlign: "left" } },
        /* @__PURE__ */ CR.createElement("b", null, "My dabba subscriptions"),
      ),
    ),
    /* @__PURE__ */ CR.createElement(
      "button",
      {
        className: "cp-row",
        onClick: () => {
          if (
            confirm(
              "Clear campus orders, budget and subscriptions from this browser?",
            )
          ) {
            cpSet(() => CP_DEF());
            onClose();
          }
        },
      },
      /* @__PURE__ */ CR.createElement("span", null, "\u{1F5D1}\uFE0F"),
      /* @__PURE__ */ CR.createElement(
        "span",
        { style: { flex: 1, textAlign: "left" } },
        /* @__PURE__ */ CR.createElement("b", null, "Reset campus demo data"),
      ),
    ),
  );
}
function CPFilterSheet({ f, onApply, onClose }) {
  const [w2, setW] = useS(f);
  const [cq, setCq] = useS("");
  const tog = (key, v) =>
    setW((x) => ({
      ...x,
      [key]: x[key].includes(v)
        ? x[key].filter((y) => y !== v)
        : [...x[key], v],
    }));
  const [op, setOp] = useS("");
  const cnt = {
    "Sort by": w2.sort !== "rel" ? 1 : 0,
    Time: w2.time ? 1 : 0,
    "Restaurant rating": w2.rating ? 1 : 0,
    Offers: w2.offers.length,
    "Dish price": w2.price.length,
    "Dietary preferences": w2.diet.length,
    "Trust markers (simulated demo data)": w2.trust.length,
    Cuisines: w2.cuisines.length,
  };
  return /* @__PURE__ */ CR.createElement(
    CPSheet,
    {
      title: "Filters",
      onClose,
      tall: true,
      foot: /* @__PURE__ */ CR.createElement(
        "div",
        { className: "row", style: { gap: 8 } },
        /* @__PURE__ */ CR.createElement(
          "button",
          {
            className: "btn ghost",
            style: { flex: 1 },
            onClick: () => setW(CP_FF0()),
          },
          "Clear All",
        ),
        /* @__PURE__ */ CR.createElement(
          "button",
          {
            className: "btn",
            style: { flex: 2 },
            onClick: () => {
              onApply(w2);
              onClose();
            },
          },
          "Apply",
          cpFcount(w2) ? " (" + cpFcount(w2) + ")" : "",
        ),
      ),
    },
    /* @__PURE__ */ CR.createElement(
      CPAcc,
      { o: op, setO: setOp, n: cnt["Sort by"], t: "Sort by" },
      CP_SORTS.map(([id, l]) =>
        /* @__PURE__ */ CR.createElement(
          CPCheck,
          {
            key: id,
            type: "radio",
            on: w2.sort === id,
            onClick: () => setW({ ...w2, sort: id }),
          },
          l,
        ),
      ),
    ),
    /* @__PURE__ */ CR.createElement(
      CPAcc,
      { o: op, setO: setOp, n: cnt["Time"], t: "Time" },
      [
        ["near", "Near & Fast"],
        ["fast", "Food in 15 Minutes"],
        ["sched", "Schedule Delivery"],
      ].map(([id, l]) =>
        /* @__PURE__ */ CR.createElement(
          CPCheck,
          {
            key: id,
            type: "radio",
            on: w2.time === id,
            onClick: () => setW({ ...w2, time: w2.time === id ? null : id }),
          },
          l,
        ),
      ),
      w2.time === "sched"
        ? /* @__PURE__ */ CR.createElement(
            "div",
            { className: "row", style: { gap: 8, marginTop: 6 } },
            /* @__PURE__ */ CR.createElement("input", {
              type: "date",
              className: "cp-input",
              value: w2.sched.date,
              onChange: (e) =>
                setW({ ...w2, sched: { ...w2.sched, date: e.target.value } }),
            }),
            /* @__PURE__ */ CR.createElement("input", {
              type: "time",
              className: "cp-input",
              value: w2.sched.time,
              onChange: (e) =>
                setW({ ...w2, sched: { ...w2.sched, time: e.target.value } }),
            }),
          )
        : null,
    ),
    /* @__PURE__ */ CR.createElement(
      CPAcc,
      {
        o: op,
        setO: setOp,
        n: cnt["Restaurant rating"],
        t: "Restaurant rating",
      },
      /* @__PURE__ */ CR.createElement(
        "div",
        { className: "cp-chips" },
        [3.5, 4, 4.5].map((r) =>
          /* @__PURE__ */ CR.createElement(
            "button",
            {
              key: r,
              className: "chip " + (w2.rating === r ? "on" : ""),
              onClick: () => setW({ ...w2, rating: w2.rating === r ? 0 : r }),
            },
            r.toFixed(1),
            "+ ",
            "\u2605",
          ),
        ),
      ),
    ),
    /* @__PURE__ */ CR.createElement(
      CPAcc,
      { o: op, setO: setOp, n: cnt["Offers"], t: "Offers" },
      CP_OFFERS.map(([id, l]) =>
        /* @__PURE__ */ CR.createElement(
          CPCheck,
          {
            key: id,
            on: w2.offers.includes(id),
            onClick: () => tog("offers", id),
          },
          l,
        ),
      ),
    ),
    /* @__PURE__ */ CR.createElement(
      CPAcc,
      { o: op, setO: setOp, n: cnt["Dish price"], t: "Dish price" },
      /* @__PURE__ */ CR.createElement(
        "div",
        { className: "cp-chips" },
        CP_PRICES.map(([l], i) =>
          /* @__PURE__ */ CR.createElement(
            "button",
            {
              key: l,
              className: "chip " + (w2.price.includes(i) ? "on" : ""),
              onClick: () => tog("price", i),
            },
            l,
          ),
        ),
      ),
    ),
    /* @__PURE__ */ CR.createElement(
      CPAcc,
      {
        o: op,
        setO: setOp,
        n: cnt["Dietary preferences"],
        t: "Dietary preferences",
      },
      /* @__PURE__ */ CR.createElement(
        "div",
        { className: "cp-chips" },
        CP_DIETS.map((d) =>
          /* @__PURE__ */ CR.createElement(
            "button",
            {
              key: d,
              className: "chip " + (w2.diet.includes(d) ? "on" : ""),
              onClick: () => tog("diet", d),
            },
            d,
          ),
        ),
      ),
    ),
    /* @__PURE__ */ CR.createElement(
      CPAcc,
      {
        o: op,
        setO: setOp,
        n: cnt["Trust markers (simulated demo data)"],
        t: "Trust markers (simulated demo data)",
      },
      CP_TRUST.map(([id, l]) =>
        /* @__PURE__ */ CR.createElement(
          CPCheck,
          {
            key: id,
            on: w2.trust.includes(id),
            onClick: () => tog("trust", id),
          },
          l,
        ),
      ),
      /* @__PURE__ */ CR.createElement(
        "div",
        { className: "xs muted", style: { marginTop: 4 } },
        "Markers are illustrative and are not official certifications.",
      ),
    ),
    /* @__PURE__ */ CR.createElement(
      CPAcc,
      { o: op, setO: setOp, n: cnt["Cuisines"], t: "Cuisines" },
      /* @__PURE__ */ CR.createElement("input", {
        className: "cp-input",
        placeholder: "Search cuisines",
        value: cq,
        onChange: (e) => setCq(e.target.value),
      }),
      /* @__PURE__ */ CR.createElement(
        "div",
        { className: "cp-chips", style: { marginTop: 8 } },
        CP_FOOD_CUISINES.filter((x) =>
          x.toLowerCase().includes(cq.toLowerCase()),
        ).map((x) =>
          /* @__PURE__ */ CR.createElement(
            "button",
            {
              key: x,
              className: "chip " + (w2.cuisines.includes(x) ? "on" : ""),
              onClick: () => tog("cuisines", x),
            },
            x,
          ),
        ),
      ),
    ),
  );
}
function CPOutCard({ o, onOpen, wide, theme }) {
  const open = cpIsOpen(o);
  return /* @__PURE__ */ CR.createElement(
    "button",
    {
      className: "cp-rc " + (wide ? "wide" : "") + (open ? "" : " closed"),
      onClick: () => onOpen(o),
    },
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "cp-rc-img", style: { "--h": o.hue } },
      /* @__PURE__ */ CR.createElement(
        "span",
        { className: "cp-emo" },
        o.emoji,
      ),
      /* @__PURE__ */ CR.createElement(
        "span",
        { className: "cp-offerlbl" },
        o.offerLabel,
      ),
      /* @__PURE__ */ CR.createElement(
        "span",
        { className: "cp-ratingtag" },
        "\u2605",
        " ",
        o.rating.toFixed(1),
      ),
    ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "cp-rc-name" },
      o.name,
    ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "cp-rc-meta" },
      "\u23F1",
      " ",
      o.mins,
      "\\u2013",
      o.mins + 5,
      " mins ",
      "\u2022",
      " ",
      o.dist,
      " km",
    ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "cp-rc-meta" },
      o.cuisines.slice(0, 2).join(", "),
      " ",
      "\u2022",
      " ",
      cpRs(o.cost1),
      " for one",
    ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "cp-rc-tags" },
      o.mins <= 25
        ? /* @__PURE__ */ CR.createElement(
            "span",
            { className: "cp-nf" },
            "\u26A1",
            " Near & Fast",
          )
        : null,
      !open
        ? /* @__PURE__ */ CR.createElement(
            "span",
            { className: "cp-closed" },
            cpOpenLabel(o),
          )
        : null,
      o.tags.includes("verified")
        ? /* @__PURE__ */ CR.createElement(
            "span",
            { className: "cp-ver" },
            "Verified",
          )
        : null,
    ),
  );
}
function CPRow({ title, sub, list, onOpen, more, theme }) {
  if (!list.length) return null;
  return /* @__PURE__ */ CR.createElement(
    "div",
    null,
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "cp-sec" },
      /* @__PURE__ */ CR.createElement(
        "div",
        null,
        /* @__PURE__ */ CR.createElement(
          "div",
          { className: "cp-sec-t" },
          title,
        ),
        sub
          ? /* @__PURE__ */ CR.createElement(
              "div",
              { className: "xs muted" },
              sub,
            )
          : null,
      ),
      more
        ? /* @__PURE__ */ CR.createElement(
            "button",
            { className: "cp-more", onClick: more },
            "See all ",
            "\u203A",
          )
        : null,
    ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "hscroll cp-hs" },
      list.map((o) =>
        /* @__PURE__ */ CR.createElement(CPOutCard, { key: o.id, o, onOpen }),
      ),
    ),
  );
}
function CPBanners({ list, onPick }) {
  const ref = useR(null);
  const [i, setI] = useS(0);
  useE(() => {
    const t = setInterval(() => {
      const el = ref.current;
      if (!el) return;
      const n = (i + 1) % list.length;
      el.scrollTo({
        left: n * (el.scrollWidth / list.length),
        behavior: "smooth",
      });
      setI(n);
    }, 4500);
    return () => clearInterval(t);
  }, [i, list.length]);
  return /* @__PURE__ */ CR.createElement(
    "div",
    null,
    /* @__PURE__ */ CR.createElement(
      "div",
      {
        className: "cp-banners",
        ref,
        onScroll: (e) => {
          const el = e.currentTarget;
          setI(Math.round(el.scrollLeft / (el.scrollWidth / list.length)));
        },
      },
      list.map((b) =>
        /* @__PURE__ */ CR.createElement(
          "button",
          {
            key: b.id,
            className: "cp-banner",
            style: { background: `linear-gradient(120deg, ${b.c1}, ${b.c2})` },
            onClick: () => onPick(b),
          },
          /* @__PURE__ */ CR.createElement(
            "div",
            null,
            /* @__PURE__ */ CR.createElement(
              "div",
              { className: "cp-bt" },
              b.title,
            ),
            /* @__PURE__ */ CR.createElement(
              "div",
              { className: "cp-bs" },
              b.sub,
            ),
            /* @__PURE__ */ CR.createElement(
              "span",
              { className: "cp-bgo" },
              "Explore ",
              "\u203A",
            ),
          ),
          /* @__PURE__ */ CR.createElement(
            "span",
            { className: "cp-bemo" },
            b.emoji,
          ),
        ),
      ),
    ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "cp-dots" },
      list.map((b, n) =>
        /* @__PURE__ */ CR.createElement("i", {
          key: b.id,
          className: n === i ? "on" : "",
        }),
      ),
    ),
  );
}
function FoodHome() {
  cf();
  const c = useCP((c2) => c2);
  const ff = c.ff || { q: "", cat: null, label: "", f: CP_FF0() };
  const setFF = (patch) =>
    cpSet((x) => ({
      ...x,
      ff: {
        ...(x.ff || { q: "", cat: null, label: "", f: CP_FF0() }),
        ...patch,
      },
    }));
  const [showF, setShowF] = useS(false);
  const open = (o) => cpGo("rest", { id: o.id });
  const outlets = cpOutlets();
  const f = ff.f || CP_FF0();
  const active = !!(
    ff.q ||
    ff.cat ||
    ff.label ||
    cpFcount(f) ||
    f.maxPrice ||
    f.dishCat ||
    f.home ||
    f.late
  );
  const res = useM(
    () => cpFilterOutlets(outlets, ff, f, c.veg),
    [outlets, ff, f, c.veg],
  );
  const applyBanner = (b) =>
    setFF({
      q: "",
      cat: null,
      label: b.preset.label,
      f: { ...CP_FF0(), ...b.preset, offers: b.preset.offers || [] },
    });
  const clear = () => setFF({ q: "", cat: null, label: "", f: CP_FF0() });
  const veg = c.veg;
  const by = (fn, n) =>
    outlets
      .filter((o) => o.items.some((i) => cpDietOk(i, veg)))
      .sort(fn)
      .slice(0, n || 8);
  const recent = c.recent.map((id) => cpOutlet(id)).filter(Boolean);
  return /* @__PURE__ */ CR.createElement(
    "div",
    { className: "screen cp-screen cp-home" },
    /* @__PURE__ */ CR.createElement(CPHead, {
      q: ff.q,
      setQ: (q) => setFF({ q }),
    }),
    !active
      ? /* @__PURE__ */ CR.createElement(
          CR.Fragment,
          null,
          /* @__PURE__ */ CR.createElement(
            "div",
            { className: "cp-entry-wrap" },
            /* @__PURE__ */ CR.createElement(
              "button",
              {
                className: "cp-iitb",
                onClick: () => cpTab("student"),
                "aria-label": "Enter IITB Student",
              },
              /* @__PURE__ */ CR.createElement(
                "div",
                null,
                /* @__PURE__ */ CR.createElement(
                  "div",
                  { className: "cp-iitb-k" },
                  "IITB STUDENT",
                ),
                /* @__PURE__ */ CR.createElement(
                  "div",
                  { className: "cp-iitb-t" },
                  "Meals from ",
                  "\u20B9",
                  "40, dabba plans and a food budget that is yours.",
                ),
                /* @__PURE__ */ CR.createElement(
                  "span",
                  { className: "cp-iitb-go" },
                  "Enter campus mode ",
                  "\u203A",
                ),
              ),
              /* @__PURE__ */ CR.createElement(
                "span",
                { className: "cp-iitb-e" },
                "\u{1F35B}",
              ),
            ),
          ),
          /* @__PURE__ */ CR.createElement(
            "div",
            { className: "hscroll cp-cats" },
            /* @__PURE__ */ CR.createElement(
              "button",
              {
                className: "cp-u250",
                onClick: () =>
                  applyBanner({
                    preset: { maxPrice: 250, label: "Meals Under \u20B9250" },
                  }),
              },
              /* @__PURE__ */ CR.createElement("b", null, "MEALS UNDER"),
              /* @__PURE__ */ CR.createElement("span", null, "\u20B9", "250"),
              /* @__PURE__ */ CR.createElement(
                "small",
                null,
                "Explore ",
                "\u203A",
              ),
            ),
          ),
          /* @__PURE__ */ CR.createElement(
            "div",
            { className: "sec-t", style: { marginTop: 6 } },
            "What",
            "\u2019",
            "s on your mind?",
          ),
          /* @__PURE__ */ CR.createElement(
            "div",
            { className: "hscroll cp-cats" },
            CP_CATS.map((x) =>
              /* @__PURE__ */ CR.createElement(
                "button",
                {
                  key: x.id,
                  className: "cp-cat",
                  onClick: () => setFF({ cat: x.id, label: x.label }),
                },
                /* @__PURE__ */ CR.createElement(
                  "span",
                  { style: { background: x.bg } },
                  x.emoji,
                ),
                x.label,
              ),
            ),
          ),
          /* @__PURE__ */ CR.createElement(CPBanners, {
            list: CP_BANNERS,
            onPick: applyBanner,
          }),
        )
      : /* @__PURE__ */ CR.createElement(
          "div",
          { className: "cp-chiprow" },
          /* @__PURE__ */ CR.createElement(
            "button",
            {
              className: "cp-back sm",
              onClick: clear,
              "aria-label": "Back to home",
            },
            "\u2190",
          ),
          /* @__PURE__ */ CR.createElement(
            "div",
            { className: "b", style: { fontSize: 16, flex: 1 } },
            ff.label || (ff.q ? "\u201C" + ff.q + "\u201D" : "Results"),
          ),
        ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "hscroll cp-filterbar" },
      /* @__PURE__ */ CR.createElement(
        "button",
        {
          className: "chip " + (cpFcount(f) ? "on" : ""),
          onClick: () => setShowF(true),
        },
        "\u2699",
        " Filters",
        cpFcount(f) ? " \u2022 " + cpFcount(f) : "",
        " ",
        "\u25BE",
      ),
      /* @__PURE__ */ CR.createElement(
        "button",
        {
          className: "chip " + (f.time === "near" ? "on" : ""),
          onClick: () =>
            setFF({ f: { ...f, time: f.time === "near" ? null : "near" } }),
        },
        "\u26A1",
        " Near & Fast",
      ),
      /* @__PURE__ */ CR.createElement(
        "button",
        {
          className: "chip " + (f.time === "fast" ? "on" : ""),
          onClick: () =>
            setFF({ f: { ...f, time: f.time === "fast" ? null : "fast" } }),
        },
        "Food in 15 min",
      ),
      /* @__PURE__ */ CR.createElement(
        "button",
        {
          className: "chip " + (f.nopkg ? "on" : ""),
          onClick: () => setFF({ f: { ...f, nopkg: !f.nopkg } }),
        },
        "No packaging charges",
      ),
      /* @__PURE__ */ CR.createElement(
        "button",
        {
          className: "chip " + (f.rating === 4 ? "on" : ""),
          onClick: () => setFF({ f: { ...f, rating: f.rating === 4 ? 0 : 4 } }),
        },
        "Rating 4.0+",
      ),
      /* @__PURE__ */ CR.createElement(
        "button",
        {
          className: "chip " + (f.offers.includes("deal") ? "on" : ""),
          onClick: () =>
            setFF({
              f: {
                ...f,
                offers: f.offers.includes("deal")
                  ? f.offers.filter((x) => x !== "deal")
                  : [...f.offers, "deal"],
              },
            }),
        },
        "Deals of the Day",
      ),
    ),
    f.time === "sched"
      ? /* @__PURE__ */ CR.createElement(
          "div",
          { className: "cp-note" },
          "\u{1F4C5}",
          " Scheduled for ",
          f.sched.date,
          " at ",
          f.sched.time,
          ". Showing outlets open then.",
        )
      : null,
    active
      ? /* @__PURE__ */ CR.createElement(
          "div",
          { className: "cp-results" },
          /* @__PURE__ */ CR.createElement(
            "div",
            { className: "between", style: { margin: "4px 14px 10px" } },
            /* @__PURE__ */ CR.createElement(
              "div",
              { className: "b" },
              res.length,
              " ",
              res.length === 1 ? "restaurant" : "restaurants",
            ),
            /* @__PURE__ */ CR.createElement(
              "span",
              { className: "xs muted" },
              "Sorted by ",
              CP_SORTS.find((s) => s[0] === f.sort)[1],
            ),
          ),
          ff.q && res.length
            ? /* @__PURE__ */ CR.createElement(CPDishHits, {
                q: ff.q,
                list: res,
                veg,
              })
            : null,
          res.map((o) =>
            /* @__PURE__ */ CR.createElement(CPOutCard, {
              key: o.id,
              o,
              onOpen: open,
              wide: true,
            }),
          ),
          !res.length
            ? /* @__PURE__ */ CR.createElement(CPEmpty, {
                emoji: "\u{1F50D}",
                t: "No restaurants match",
                s: "Try removing a filter or searching something else.",
                cta: /* @__PURE__ */ CR.createElement(
                  "button",
                  { className: "btn sm ghost", onClick: clear },
                  "Clear all",
                ),
              })
            : null,
        )
      : /* @__PURE__ */ CR.createElement(
          CR.Fragment,
          null,
          /* @__PURE__ */ CR.createElement(CPRow, {
            title: "Recommended for You",
            list: by(
              (a2, b) => b.rating - a2.rating + (a2.dist - b.dist) * 0.1,
              8,
            ),
            onOpen: open,
            more: () => setFF({ label: "Recommended for You" }),
          }),
          /* @__PURE__ */ CR.createElement(CPRow, {
            title: "Popular Near You",
            sub: "Close to " + c.addr.name,
            list: by((a2, b) => a2.dist - b.dist, 8),
            onOpen: open,
            more: () =>
              setFF({
                label: "Popular Near You",
                f: { ...CP_FF0(), sort: "dist" },
              }),
          }),
          /* @__PURE__ */ CR.createElement(CPRow, {
            title: "Best Rated",
            list: by((a2, b) => b.rating - a2.rating, 8),
            onOpen: open,
            more: () =>
              setFF({
                label: "Best Rated",
                f: { ...CP_FF0(), sort: "rating", rating: 4.5 },
              }),
          }),
          /* @__PURE__ */ CR.createElement(CPRow, {
            title: "Pocket-Friendly Meals",
            list: by((a2, b) => a2.cost1 - b.cost1, 8),
            onOpen: open,
            more: () =>
              setFF({
                label: "Pocket-Friendly Meals",
                f: { ...CP_FF0(), sort: "c1a" },
              }),
          }),
          /* @__PURE__ */ CR.createElement(CPRow, {
            title: "Under \u20B9100",
            list: outlets.filter((o) =>
              o.items.some((i) => i.price < 100 && cpDietOk(i, veg)),
            ),
            onOpen: open,
            more: () =>
              setFF({
                label: "Under \u20B9100",
                f: { ...CP_FF0(), maxPrice: 99 },
              }),
          }),
          /* @__PURE__ */ CR.createElement(CPRow, {
            title: "Recently Ordered",
            list: recent,
            onOpen: open,
          }),
          /* @__PURE__ */ CR.createElement(CPRow, {
            title: "New on Campus",
            list: ["k8", "k9", "k11", "k12"].map(cpOutlet),
            onOpen: open,
          }),
          /* @__PURE__ */ CR.createElement("div", { style: { height: 8 } }),
        ),
    /* @__PURE__ */ CR.createElement(CPCartBar, null),
    showF
      ? /* @__PURE__ */ CR.createElement(CPFilterSheet, {
          f,
          onApply: (nf) => setFF({ f: nf, label: ff.label || "" }),
          onClose: () => setShowF(false),
        })
      : null,
  );
}
function CPDishHits({ q, list, veg }) {
  const ql = q.trim().toLowerCase();
  const hits = [];
  for (const o of list)
    for (const i of o.items)
      if (cpDietOk(i, veg) && i.name.toLowerCase().includes(ql))
        hits.push({ o, i });
  if (!hits.length) return null;
  return /* @__PURE__ */ CR.createElement(
    "div",
    { style: { marginBottom: 10 } },
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "cp-sec-t", style: { margin: "0 14px 6px" } },
      "Dishes",
    ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "hscroll cp-hs" },
      hits
        .slice(0, 8)
        .map(({ o, i }) =>
          /* @__PURE__ */ CR.createElement(
            "button",
            {
              key: i.id,
              className: "cp-dish",
              onClick: () => cpGo("rest", { id: o.id, hl: i.id }),
            },
            /* @__PURE__ */ CR.createElement(
              "span",
              { className: "cp-dish-e" },
              i.emoji,
            ),
            /* @__PURE__ */ CR.createElement("b", null, i.name),
            /* @__PURE__ */ CR.createElement(
              "span",
              { className: "xs muted" },
              o.name,
            ),
            /* @__PURE__ */ CR.createElement(
              "span",
              { className: "b" },
              cpRs(i.price),
            ),
          ),
        ),
    ),
  );
}
function CPCartBar({ student }) {
  const cart = useCP((c) => c.cart);
  const n = cart.lines.reduce((a2, l) => a2 + l.qty, 0);
  if (!n) return null;
  const o = cpOutlet(cart.rid);
  const sub = cart.lines.reduce((a2, l) => a2 + l.qty * l.price, 0);
  return /* @__PURE__ */ CR.createElement(
    "button",
    {
      className: "cp-cartbar " + (student ? "stu" : ""),
      onClick: () => cpGo("cart"),
    },
    /* @__PURE__ */ CR.createElement(
      "span",
      null,
      /* @__PURE__ */ CR.createElement("b", null, n, " item", n > 1 ? "s" : ""),
      " ",
      "\u2022",
      " ",
      o ? o.name : "",
    ),
    /* @__PURE__ */ CR.createElement(
      "span",
      { className: "b" },
      cpRs(sub),
      " ",
      "\u203A",
      " View cart",
    ),
  );
}
function CPQty({ o, it }) {
  const q = useCP((c) =>
    c.cart.rid === o.id
      ? c.cart.lines.find((l) => l.id === it.id)?.qty || 0
      : 0,
  );
  const open = cpIsOpen(o);
  const f = k().campus?.cart;
  if (!q)
    return /* @__PURE__ */ CR.createElement(
      "button",
      {
        className: "cp-add",
        disabled: !open && false,
        onClick: () => {
          const cc = cpS(k()).cart;
          if (
            cc.rid &&
            cc.rid !== o.id &&
            cc.lines.length &&
            !confirm(
              "Your cart has items from another restaurant. Start a new cart?",
            )
          )
            return;
          cpCartAdd(o, it, 1);
        },
      },
      "ADD",
    );
  return /* @__PURE__ */ CR.createElement(
    "div",
    { className: "cp-step" },
    /* @__PURE__ */ CR.createElement(
      "button",
      {
        onClick: () => cpCartAdd(o, it, -1),
        "aria-label": "Remove one " + it.name,
      },
      "\u2212",
    ),
    /* @__PURE__ */ CR.createElement("b", null, q),
    /* @__PURE__ */ CR.createElement(
      "button",
      {
        onClick: () => cpCartAdd(o, it, 1),
        "aria-label": "Add one " + it.name,
      },
      "+",
    ),
  );
}
function FoodRestaurant({ id, hl, student }) {
  cf();
  const o = cpOutlet(id);
  const veg = useCP((c) => c.veg);
  const [only, setOnly] = useS(veg);
  const [cat, setCat] = useS("All");
  if (!o)
    return /* @__PURE__ */ CR.createElement(
      "div",
      { className: "screen" },
      /* @__PURE__ */ CR.createElement(CPTop, {
        title: "Restaurant not found",
      }),
    );
  const items = o.items.filter((i) => cpDietOk(i, only));
  const cats = ["All", ...Array.from(new Set(items.map((i) => i.cat)))];
  const shown = items.filter((i) => cat === "All" || i.cat === cat);
  const open = cpIsOpen(o);
  return /* @__PURE__ */ CR.createElement(
    "div",
    { className: "screen cp-screen " + (student ? "cp-stu" : "") },
    /* @__PURE__ */ CR.createElement(CPTop, {
      title: o.name,
      sub: o.cuisines.join(", "),
    }),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "cp-rhero", style: { "--h": o.hue } },
      /* @__PURE__ */ CR.createElement(
        "span",
        { className: "cp-emo big" },
        o.emoji,
      ),
      /* @__PURE__ */ CR.createElement(
        "div",
        { className: "cp-rh-badges" },
        /* @__PURE__ */ CR.createElement(CPStar, { v: o.rating }),
        /* @__PURE__ */ CR.createElement("span", null, o.ratings, " ratings"),
      ),
    ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "cardp cp-rinfo" },
      /* @__PURE__ */ CR.createElement(
        "div",
        { className: "row", style: { gap: 14, flexWrap: "wrap" } },
        /* @__PURE__ */ CR.createElement(
          "span",
          null,
          "\u23F1",
          " ",
          /* @__PURE__ */ CR.createElement(
            "b",
            null,
            o.mins,
            "\\u2013",
            o.mins + 5,
            " mins",
          ),
        ),
        /* @__PURE__ */ CR.createElement(
          "span",
          null,
          "\u{1F4CD}",
          " ",
          o.dist,
          " km",
        ),
        /* @__PURE__ */ CR.createElement(
          "span",
          null,
          cpRs(o.cost1),
          " for one",
        ),
        /* @__PURE__ */ CR.createElement(
          "span",
          { className: open ? "cp-ok" : "cp-bad" },
          cpOpenLabel(o),
        ),
      ),
      /* @__PURE__ */ CR.createElement(
        "div",
        { className: "xs muted", style: { marginTop: 6 } },
        o.blurb,
      ),
      /* @__PURE__ */ CR.createElement(
        "div",
        { className: "cp-rc-tags", style: { marginTop: 8 } },
        /* @__PURE__ */ CR.createElement(
          "span",
          { className: "cp-offer" },
          "\u{1F3F7}",
          " ",
          o.offerLabel,
        ),
        o.tags.includes("hygiene")
          ? /* @__PURE__ */ CR.createElement(
              "span",
              { className: "cp-ver" },
              "High hygiene (demo)",
            )
          : null,
        o.tags.includes("verified")
          ? /* @__PURE__ */ CR.createElement(
              "span",
              { className: "cp-ver" },
              "Verified",
            )
          : null,
      ),
    ),
    !open
      ? /* @__PURE__ */ CR.createElement(
          "div",
          { className: "toast info" },
          /* @__PURE__ */ CR.createElement("span", null, "\u{1F552}"),
          "This outlet is closed right now. You can still add dishes and schedule delivery for later.",
        )
      : null,
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "between", style: { margin: "12px 14px 4px" } },
      /* @__PURE__ */ CR.createElement(
        "div",
        { className: "b", style: { fontSize: 16 } },
        "Menu",
      ),
      /* @__PURE__ */ CR.createElement(
        "label",
        { className: "cp-veg-toggle sm" },
        /* @__PURE__ */ CR.createElement("span", null, "VEG"),
        /* @__PURE__ */ CR.createElement("input", {
          type: "checkbox",
          checked: only,
          onChange: (e) => setOnly(e.target.checked),
          "aria-label": "Veg only menu",
        }),
        /* @__PURE__ */ CR.createElement("i", null),
      ),
    ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "hscroll cp-tabs2" },
      cats.map((x) =>
        /* @__PURE__ */ CR.createElement(
          "button",
          {
            key: x,
            className: "chip " + (cat === x ? "on" : ""),
            onClick: () => setCat(x),
          },
          x,
        ),
      ),
    ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "cp-menu" },
      shown.map((i) =>
        /* @__PURE__ */ CR.createElement(
          "div",
          { key: i.id, className: "cp-item " + (hl === i.id ? "hl" : "") },
          /* @__PURE__ */ CR.createElement(
            "div",
            { style: { flex: 1, minWidth: 0 } },
            /* @__PURE__ */ CR.createElement(
              "div",
              { className: "row", style: { gap: 6 } },
              /* @__PURE__ */ CR.createElement(CPVeg, { d: i.diet }),
              i.home
                ? /* @__PURE__ */ CR.createElement(
                    "span",
                    { className: "cp-pill-h" },
                    "Homemade-style",
                  )
                : null,
              i.student
                ? /* @__PURE__ */ CR.createElement(
                    "span",
                    { className: "cp-pill-s" },
                    "Student price",
                  )
                : null,
            ),
            /* @__PURE__ */ CR.createElement(
              "div",
              { className: "b", style: { fontSize: 15, marginTop: 3 } },
              i.name,
            ),
            /* @__PURE__ */ CR.createElement(
              "div",
              { className: "b", style: { fontSize: 14 } },
              cpRs(i.price),
            ),
            /* @__PURE__ */ CR.createElement(
              "div",
              { className: "xs muted", style: { marginTop: 2 } },
              i.desc,
              " ",
              "\u2022",
              " ~",
              i.prep,
              " min prep",
            ),
          ),
          /* @__PURE__ */ CR.createElement(
            "div",
            { className: "cp-item-r" },
            /* @__PURE__ */ CR.createElement(
              "div",
              { className: "cp-item-img" },
              i.emoji,
            ),
            /* @__PURE__ */ CR.createElement(CPQty, { o, it: i }),
          ),
        ),
      ),
      !shown.length
        ? /* @__PURE__ */ CR.createElement(CPEmpty, {
            emoji: "\u{1F957}",
            t: "No dishes match",
            s: "Turn off the veg filter or pick another category.",
          })
        : null,
    ),
    /* @__PURE__ */ CR.createElement(CPCartBar, { student }),
  );
}
function FoodCart({ student }) {
  cf();
  const cart = useCP((c) => c.cart);
  const addr = useCP((c) => c.addr);
  const budget = useCP((c) => c.budget);
  const expenses = useCP((c) => c.expenses);
  const o = cpOutlet(cart.rid);
  const [when, setWhen] = useS("asap");
  const [sch, setSch] = useS({
    date: /* @__PURE__ */ new Date().toISOString().slice(0, 10),
    time: "13:00",
  });
  const [pay, setPay] = useS("upi");
  const [upi, setUpi] = useS("aarav@upi");
  const [gold, setGold] = useS(false);
  const [det, setDet] = useS(false);
  const [loc, setLoc] = useS(false);
  const [note, setNote] = useS("");
  if (!o || !cart.lines.length)
    return /* @__PURE__ */ CR.createElement(
      "div",
      { className: "screen cp-screen" },
      /* @__PURE__ */ CR.createElement(CPTop, { title: "Cart" }),
      /* @__PURE__ */ CR.createElement(CPEmpty, {
        emoji: "\u{1F6D2}",
        t: "Your cart is empty",
        s: "Add something tasty from a restaurant.",
        cta: /* @__PURE__ */ CR.createElement(
          "button",
          { className: "btn sm", onClick: () => cpTab("food") },
          "Browse restaurants",
        ),
      }),
    );
  const price = cpPrice(o, cart.lines, { gold });
  const schMin = (() => {
    const [h, m] = sch.time.split(":").map(Number);
    return h * 60 + m;
  })();
  const openAt = when === "asap" ? cpIsOpen(o) : cpOpenAt(o.hours, schMin);
  const st = budget ? cpBudgetStats(budget, expenses, Date.now()) : null;
  const after = st ? ((st.spent + price.total) / budget.amount) * 100 : 0;
  const place = () => {
    const id = cpPlaceOrder({
      kind: student ? "student" : "delivery",
      cat: student ? "Student meal" : "Delivery order",
      rid: o.id,
      rest: o.name,
      lines: cart.lines,
      price,
      addr,
      when: when === "asap" ? "asap" : sch.date + " " + sch.time,
      pay:
        pay === "upi"
          ? "UPI " + upi + " (simulated)"
          : pay === "wallet"
            ? "Swiggy Money (simulated)"
            : "Cash on delivery",
      note,
    });
    cpReplace("track", { id });
  };
  const edit = (l, d) => cpCartAdd(o, l, d);
  return /* @__PURE__ */ CR.createElement(
    "div",
    { className: "screen cp-screen " + (student ? "cp-stu" : "") },
    /* @__PURE__ */ CR.createElement(CPTop, {
      title: "Your cart",
      sub: o.name,
    }),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "cardp", style: { margin: 14 } },
      cart.lines.map((l) =>
        /* @__PURE__ */ CR.createElement(
          "div",
          { key: l.id, className: "cp-cl" },
          /* @__PURE__ */ CR.createElement(CPVeg, { d: l.diet }),
          /* @__PURE__ */ CR.createElement(
            "span",
            { style: { flex: 1 } },
            l.name,
          ),
          /* @__PURE__ */ CR.createElement(
            "div",
            { className: "cp-step" },
            /* @__PURE__ */ CR.createElement(
              "button",
              {
                onClick: () => edit(l, -1),
                "aria-label": "Remove one " + l.name,
              },
              "\u2212",
            ),
            /* @__PURE__ */ CR.createElement("b", null, l.qty),
            /* @__PURE__ */ CR.createElement(
              "button",
              { onClick: () => edit(l, 1), "aria-label": "Add one " + l.name },
              "+",
            ),
          ),
          /* @__PURE__ */ CR.createElement(
            "b",
            { className: "tnum", style: { minWidth: 54, textAlign: "right" } },
            cpRs(l.price * l.qty),
          ),
        ),
      ),
      /* @__PURE__ */ CR.createElement("input", {
        className: "cp-input",
        style: { marginTop: 8 },
        placeholder: "Cooking instructions (optional)",
        value: note,
        onChange: (e) => setNote(e.target.value),
      }),
    ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "cardp", style: { margin: "0 14px 12px" } },
      /* @__PURE__ */ CR.createElement(
        "div",
        { className: "between" },
        /* @__PURE__ */ CR.createElement(
          "div",
          null,
          /* @__PURE__ */ CR.createElement(
            "div",
            { className: "b" },
            "Deliver to ",
            addr.name,
          ),
          /* @__PURE__ */ CR.createElement(
            "div",
            { className: "xs muted" },
            addr.area,
          ),
        ),
        /* @__PURE__ */ CR.createElement(
          "button",
          { className: "btn sm soft", onClick: () => setLoc(true) },
          "Change",
        ),
      ),
      /* @__PURE__ */ CR.createElement(
        "div",
        { className: "cp-fh", style: { marginTop: 12 } },
        "Delivery time",
      ),
      /* @__PURE__ */ CR.createElement(
        "div",
        { className: "cp-chips" },
        /* @__PURE__ */ CR.createElement(
          "button",
          {
            className: "chip " + (when === "asap" ? "on" : ""),
            onClick: () => setWhen("asap"),
          },
          "Now (",
          o.mins,
          "\\u2013",
          o.mins + 5,
          " min)",
        ),
        /* @__PURE__ */ CR.createElement(
          "button",
          {
            className: "chip " + (when === "sch" ? "on" : ""),
            onClick: () => setWhen("sch"),
          },
          "Schedule",
        ),
      ),
      when === "sch"
        ? /* @__PURE__ */ CR.createElement(
            "div",
            { className: "row", style: { gap: 8, marginTop: 8 } },
            /* @__PURE__ */ CR.createElement("input", {
              type: "date",
              className: "cp-input",
              value: sch.date,
              onChange: (e) => setSch({ ...sch, date: e.target.value }),
            }),
            /* @__PURE__ */ CR.createElement("input", {
              type: "time",
              className: "cp-input",
              value: sch.time,
              onChange: (e) => setSch({ ...sch, time: e.target.value }),
            }),
          )
        : null,
      !openAt
        ? /* @__PURE__ */ CR.createElement(
            "div",
            { className: "cp-warn" },
            o.name,
            " is closed ",
            when === "asap" ? "right now" : "at that time",
            " (",
            cpOpenLabel(o),
            "). Pick another time.",
          )
        : null,
    ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "cardp", style: { margin: "0 14px 12px" } },
      /* @__PURE__ */ CR.createElement(
        "div",
        { className: "cp-fh" },
        "Payment (simulated)",
      ),
      [
        ["upi", "UPI"],
        ["wallet", "Swiggy Money"],
        ["cod", "Cash on delivery"],
      ].map(([id, l]) =>
        /* @__PURE__ */ CR.createElement(
          CPCheck,
          { key: id, type: "radio", on: pay === id, onClick: () => setPay(id) },
          l,
        ),
      ),
      pay === "upi"
        ? /* @__PURE__ */ CR.createElement("input", {
            className: "cp-input",
            style: { marginTop: 6 },
            value: upi,
            onChange: (e) => setUpi(e.target.value),
            "aria-label": "UPI ID",
          })
        : null,
      /* @__PURE__ */ CR.createElement(
        "label",
        { className: "between", style: { marginTop: 10 } },
        /* @__PURE__ */ CR.createElement(
          "span",
          { className: "small" },
          /* @__PURE__ */ CR.createElement("b", null, "Gold delivery benefit"),
          " ",
          /* @__PURE__ */ CR.createElement(
            "span",
            { className: "muted xs" },
            "(demo)",
          ),
        ),
        /* @__PURE__ */ CR.createElement("input", {
          type: "checkbox",
          checked: gold,
          onChange: (e) => setGold(e.target.checked),
        }),
      ),
    ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "cardp", style: { margin: "0 14px 12px" } },
      /* @__PURE__ */ CR.createElement(
        "div",
        { className: "kv" },
        /* @__PURE__ */ CR.createElement("span", null, "Item total"),
        /* @__PURE__ */ CR.createElement(
          "span",
          { className: "tnum" },
          cpRs(price.sub),
        ),
      ),
      price.disc
        ? /* @__PURE__ */ CR.createElement(
            "div",
            { className: "kv", style: { color: "var(--green)" } },
            /* @__PURE__ */ CR.createElement("span", null, o.offerLabel),
            /* @__PURE__ */ CR.createElement(
              "span",
              { className: "tnum" },
              "\u2212",
              cpRs(price.disc),
            ),
          )
        : null,
      /* @__PURE__ */ CR.createElement(
        "div",
        { className: "kv" },
        /* @__PURE__ */ CR.createElement("span", null, "Delivery"),
        /* @__PURE__ */ CR.createElement(
          "span",
          { className: "tnum" },
          price.delivery - price.gold === 0
            ? "FREE"
            : cpRs(price.delivery - price.gold),
        ),
      ),
      /* @__PURE__ */ CR.createElement(
        "div",
        { className: "kv" },
        /* @__PURE__ */ CR.createElement("span", null, "Packaging"),
        /* @__PURE__ */ CR.createElement(
          "span",
          { className: "tnum" },
          price.pkg ? cpRs(price.pkg) : "None",
        ),
      ),
      /* @__PURE__ */ CR.createElement(
        "button",
        { className: "cp-link", onClick: () => setDet(!det) },
        det ? "Hide" : "Show",
        " taxes",
      ),
      det
        ? /* @__PURE__ */ CR.createElement(
            "div",
            { className: "kv" },
            /* @__PURE__ */ CR.createElement("span", null, "GST @5%"),
            /* @__PURE__ */ CR.createElement(
              "span",
              { className: "tnum" },
              cpRs(price.gst),
            ),
          )
        : null,
      /* @__PURE__ */ CR.createElement(
        "div",
        { className: "kv total" },
        /* @__PURE__ */ CR.createElement("span", null, "To pay"),
        /* @__PURE__ */ CR.createElement(
          "span",
          { className: "tnum" },
          cpRs(price.total),
        ),
      ),
    ),
    st && after > 80
      ? /* @__PURE__ */ CR.createElement(
          "div",
          { className: "toast " + (after > 100 ? "bad" : "info") },
          /* @__PURE__ */ CR.createElement("span", null, "\u{1F4B0}"),
          "This order takes you to ",
          Math.round(after),
          "% of your ",
          budget.period,
          " food budget.",
        )
      : null,
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "pad", style: { paddingBottom: 90 } },
      /* @__PURE__ */ CR.createElement(
        "button",
        { className: "btn block", disabled: !openAt, onClick: place },
        "Place order ",
        "\u2022",
        " ",
        cpRs(price.total),
      ),
      /* @__PURE__ */ CR.createElement(
        "div",
        { className: "xs muted", style: { textAlign: "center", marginTop: 8 } },
        "Simulated checkout. No payment is taken and nothing is delivered.",
      ),
    ),
    loc
      ? /* @__PURE__ */ CR.createElement(CPLocation, {
          onClose: () => setLoc(false),
        })
      : null,
  );
}
function CPStepper({ o }) {
  if (o.status === "rejected")
    return /* @__PURE__ */ CR.createElement(
      "div",
      { className: "cp-warn", style: { margin: 0 } },
      CP_STEP_LABEL.rejected,
      ". ",
      o.rejectReason || "",
      " Your payment has been marked refunded.",
    );
  const idx = CP_STEPS.indexOf(o.status);
  return /* @__PURE__ */ CR.createElement(
    "div",
    { className: "cp-stepper" },
    CP_STEPS.map((s, i) =>
      /* @__PURE__ */ CR.createElement(
        "div",
        {
          key: s,
          className: "cp-st " + (i < idx ? "done" : i === idx ? "cur" : ""),
        },
        /* @__PURE__ */ CR.createElement("i", null, i < idx ? "\u2713" : i + 1),
        /* @__PURE__ */ CR.createElement("span", null, CP_STEP_LABEL[s]),
        o.t[s]
          ? /* @__PURE__ */ CR.createElement(
              "em",
              null,
              new Date(o.t[s]).toLocaleTimeString("en-IN", {
                hour: "2-digit",
                minute: "2-digit",
              }),
            )
          : null,
      ),
    ),
  );
}
function FoodTrack({ id, student }) {
  const o = useCP((c) => c.orders.find((x) => x.id === id));
  const auto = useCP((c) => c.autoKitchen);
  useTick(1e3);
  if (!o)
    return /* @__PURE__ */ CR.createElement(
      "div",
      { className: "screen" },
      /* @__PURE__ */ CR.createElement(CPTop, { title: "Order" }),
    );
  const left = ["delivered", "rejected"].includes(o.status)
    ? null
    : Math.max(
        1,
        Math.round(o.prepMin + 8 - ((Date.now() - o.placedAt) / 6e4) * 6),
      );
  return /* @__PURE__ */ CR.createElement(
    "div",
    { className: "screen cp-screen " + (student ? "cp-stu" : "") },
    /* @__PURE__ */ CR.createElement(CPTop, {
      title:
        o.status === "delivered"
          ? "Delivered"
          : o.status === "rejected"
            ? "Order declined"
            : "Order on its way",
      sub: o.id + " \u2022 " + o.rest,
      onBack: () => cpTab(student ? "student" : "food"),
    }),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "cardp", style: { margin: 14 } },
      left
        ? /* @__PURE__ */ CR.createElement(
            "div",
            { className: "cp-eta" },
            "Arriving in about ",
            /* @__PURE__ */ CR.createElement("b", null, left, " min"),
            " ",
            /* @__PURE__ */ CR.createElement(
              "span",
              { className: "xs muted" },
              "(simulated)",
            ),
          )
        : null,
      /* @__PURE__ */ CR.createElement(CPStepper, { o }),
      /* @__PURE__ */ CR.createElement(
        "div",
        { className: "cp-sync" },
        "Restaurant console shows this same order. Changes there appear here instantly.",
      ),
    ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "cardp", style: { margin: "0 14px 12px" } },
      /* @__PURE__ */ CR.createElement(
        "div",
        { className: "b", style: { marginBottom: 6 } },
        "Order details",
      ),
      o.lines.map((l) =>
        /* @__PURE__ */ CR.createElement(
          "div",
          { key: l.id, className: "kv" },
          /* @__PURE__ */ CR.createElement(
            "span",
            null,
            l.qty,
            " ",
            "\xD7",
            " ",
            l.name,
          ),
          /* @__PURE__ */ CR.createElement(
            "span",
            { className: "tnum" },
            cpRs(l.price * l.qty),
          ),
        ),
      ),
      /* @__PURE__ */ CR.createElement(
        "div",
        { className: "kv total" },
        /* @__PURE__ */ CR.createElement("span", null, "Paid (", o.pay, ")"),
        /* @__PURE__ */ CR.createElement(
          "span",
          { className: "tnum" },
          cpRs(o.price.total),
        ),
      ),
      /* @__PURE__ */ CR.createElement(
        "div",
        { className: "xs muted" },
        "Deliver to ",
        o.addr.name,
        ", ",
        o.addr.area,
        " ",
        "\u2022",
        " ",
        o.when === "asap" ? "ASAP" : "Scheduled " + o.when,
      ),
    ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "cardp", style: { margin: "0 14px 12px" } },
      /* @__PURE__ */ CR.createElement(
        "label",
        { className: "between" },
        /* @__PURE__ */ CR.createElement(
          "span",
          { className: "small" },
          /* @__PURE__ */ CR.createElement(
            "b",
            null,
            "Simulated kitchen staff",
          ),
          /* @__PURE__ */ CR.createElement("br", null),
          /* @__PURE__ */ CR.createElement(
            "span",
            { className: "xs muted" },
            "Moves the order along automatically. Turn off to control it from the partner console.",
          ),
        ),
        /* @__PURE__ */ CR.createElement("input", {
          type: "checkbox",
          checked: auto,
          onChange: (e) => cpSet({ autoKitchen: e.target.checked }),
        }),
      ),
    ),
    /* @__PURE__ */ CR.createElement(
      "div",
      {
        className: "pad row",
        style: { gap: 8, flexWrap: "wrap", paddingBottom: 90 },
      },
      o.status === "placed"
        ? /* @__PURE__ */ CR.createElement(
            "button",
            {
              className: "btn ghost",
              onClick: () =>
                cpSetStatus(o.id, "rejected", {
                  rejectReason: "Cancelled by you.",
                }),
            },
            "Cancel order",
          )
        : null,
      /* @__PURE__ */ CR.createElement(
        "button",
        { className: "btn soft", onClick: () => cpTab("mess", "budget") },
        "See in my budget",
      ),
      /* @__PURE__ */ CR.createElement(
        "button",
        {
          className: "btn",
          onClick: () => cpTab(student ? "student" : "food"),
        },
        "Back to home",
      ),
    ),
  );
}
function FoodOrders({ student }) {
  const orders = useCP((c) => c.orders);
  return /* @__PURE__ */ CR.createElement(
    "div",
    { className: "screen cp-screen" },
    /* @__PURE__ */ CR.createElement(CPTop, {
      title: "My orders",
      sub: "Placed in this prototype",
      onBack: () => cpTab(student ? "student" : "food"),
    }),
    /* @__PURE__ */ CR.createElement(
      "div",
      { style: { padding: 14, paddingBottom: 90 } },
      !orders.length
        ? /* @__PURE__ */ CR.createElement(CPEmpty, {
            emoji: "\u{1F9FE}",
            t: "No orders yet",
            s: "Order something and it will show up here.",
          })
        : null,
      orders.map((o) =>
        /* @__PURE__ */ CR.createElement(
          "button",
          {
            key: o.id,
            className: "cardp cp-ordc",
            onClick: () => cpGo("track", { id: o.id }),
          },
          /* @__PURE__ */ CR.createElement(
            "div",
            { className: "between" },
            /* @__PURE__ */ CR.createElement("b", null, o.rest),
            /* @__PURE__ */ CR.createElement(
              "span",
              { className: "cp-chipst " + o.status },
              CP_STEP_LABEL[o.status],
            ),
          ),
          /* @__PURE__ */ CR.createElement(
            "div",
            { className: "xs muted" },
            o.id,
            " ",
            "\u2022",
            " ",
            o.lines.map((l) => l.qty + "\xD7 " + l.name).join(", "),
          ),
          /* @__PURE__ */ CR.createElement(
            "div",
            { className: "b", style: { marginTop: 4 } },
            cpRs(o.price.total),
          ),
        ),
      ),
    ),
  );
}
function cpAllItems(veg) {
  const out = [];
  for (const o of cpOutlets())
    for (const i of o.items) if (cpDietOk(i, veg)) out.push({ o, i });
  return out;
}
function CPMealCard({ o, i, onOpen }) {
  const open = cpIsOpen(o);
  return /* @__PURE__ */ CR.createElement(
    "div",
    { className: "cp-meal " + (open ? "" : "closed") },
    /* @__PURE__ */ CR.createElement(
      "button",
      {
        className: "cp-meal-b",
        onClick: () => onOpen({ o, i }),
        "aria-label": "View " + i.name,
      },
      /* @__PURE__ */ CR.createElement(
        "span",
        { className: "cp-meal-e" },
        i.emoji,
      ),
      /* @__PURE__ */ CR.createElement(
        "span",
        { className: "row", style: { gap: 5 } },
        /* @__PURE__ */ CR.createElement(CPVeg, { d: i.diet }),
        /* @__PURE__ */ CR.createElement(
          "b",
          { className: "cp-meal-n" },
          i.name,
        ),
      ),
      /* @__PURE__ */ CR.createElement(
        "span",
        { className: "xs muted cp-ell" },
        o.name,
      ),
      /* @__PURE__ */ CR.createElement(
        "span",
        { className: "b", style: { fontSize: 16 } },
        cpRs(i.price),
      ),
    ),
    /* @__PURE__ */ CR.createElement(CPQty, { o, it: i }),
  );
}
function CPMealSheet({ o, i, onClose, student }) {
  const [q, setQ] = useS(1);
  const open = cpIsOpen(o);
  const order = () => {
    const cc = cpS(k()).cart;
    if (cc.rid && cc.rid !== o.id) cpCartClear();
    cpCartAdd(o, i, q);
    onClose();
    cpGo("cart");
  };
  return /* @__PURE__ */ CR.createElement(
    CPSheet,
    {
      title: i.name,
      onClose,
      foot: /* @__PURE__ */ CR.createElement(
        "button",
        { className: "btn block", onClick: order },
        "Order now ",
        "\u2022",
        " ",
        cpRs(i.price * q),
      ),
    },
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "cp-meal-big" },
      i.emoji,
    ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "row", style: { gap: 6 } },
      /* @__PURE__ */ CR.createElement(CPVeg, { d: i.diet }),
      /* @__PURE__ */ CR.createElement("span", { className: "small" }, o.name),
      /* @__PURE__ */ CR.createElement(CPStar, { v: o.rating }),
    ),
    /* @__PURE__ */ CR.createElement(
      "p",
      { className: "small", style: { margin: "8px 0" } },
      i.desc,
      ". Ready in about ",
      i.prep,
      " min.",
    ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "cp-rc-tags" },
      i.home
        ? /* @__PURE__ */ CR.createElement(
            "span",
            { className: "cp-pill-h" },
            "Homemade-style",
          )
        : null,
      i.healthy
        ? /* @__PURE__ */ CR.createElement(
            "span",
            { className: "cp-ver" },
            "Healthy everyday",
          )
        : null,
      i.student
        ? /* @__PURE__ */ CR.createElement(
            "span",
            { className: "cp-pill-s" },
            "Student price",
          )
        : null,
      !open
        ? /* @__PURE__ */ CR.createElement(
            "span",
            { className: "cp-closed" },
            cpOpenLabel(o),
          )
        : null,
    ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "between", style: { marginTop: 12 } },
      /* @__PURE__ */ CR.createElement("span", { className: "b" }, "Quantity"),
      /* @__PURE__ */ CR.createElement(
        "div",
        { className: "cp-step lg" },
        /* @__PURE__ */ CR.createElement(
          "button",
          { onClick: () => setQ(Math.max(1, q - 1)), "aria-label": "Decrease" },
          "\u2212",
        ),
        /* @__PURE__ */ CR.createElement("b", null, q),
        /* @__PURE__ */ CR.createElement(
          "button",
          { onClick: () => setQ(q + 1), "aria-label": "Increase" },
          "+",
        ),
      ),
    ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "xs muted", style: { marginTop: 8 } },
      "Demo price. Delivery and taxes are added at checkout.",
    ),
  );
}
function CPMealRow({ title, sub, entries, onOpen, more }) {
  if (!entries.length) return null;
  return /* @__PURE__ */ CR.createElement(
    "div",
    null,
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "cp-sec" },
      /* @__PURE__ */ CR.createElement(
        "div",
        null,
        /* @__PURE__ */ CR.createElement(
          "div",
          { className: "cp-sec-t" },
          title,
        ),
        sub
          ? /* @__PURE__ */ CR.createElement(
              "div",
              { className: "xs muted" },
              sub,
            )
          : null,
      ),
      more
        ? /* @__PURE__ */ CR.createElement(
            "button",
            { className: "cp-more", onClick: more },
            "See all ",
            "\u203A",
          )
        : null,
    ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "hscroll cp-hs" },
      entries.map(({ o, i }) =>
        /* @__PURE__ */ CR.createElement(CPMealCard, {
          key: i.id,
          o,
          i,
          onOpen,
        }),
      ),
    ),
  );
}
function CPDabbaCard({ p, compact }) {
  const mo = cpDabbaPrice(p, "lunch", "monthly", "veg");
  const open = cpOpenAt(p.hours, cpNowMin());
  return /* @__PURE__ */ CR.createElement(
    "button",
    { className: "cp-dabba", onClick: () => cpGo("dabba", { id: p.id }) },
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "between" },
      /* @__PURE__ */ CR.createElement(
        "div",
        { className: "row", style: { gap: 8 } },
        /* @__PURE__ */ CR.createElement(
          "span",
          { className: "cp-dabba-e" },
          p.emoji,
        ),
        /* @__PURE__ */ CR.createElement(
          "div",
          { style: { textAlign: "left" } },
          /* @__PURE__ */ CR.createElement("div", { className: "b" }, p.name),
          /* @__PURE__ */ CR.createElement(
            "div",
            { className: "xs muted" },
            p.area,
            " ",
            "\u2022",
            " ",
            /* @__PURE__ */ CR.createElement(CPStar, { v: p.rating }),
            " (",
            p.ratings,
            ")",
          ),
        ),
      ),
      /* @__PURE__ */ CR.createElement(
        "span",
        { className: "pill " + (p.diet === "veg" ? "cp-pg" : "cp-pa") },
        p.diet === "veg" ? "Pure veg" : "Veg + Non-veg",
      ),
    ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "small", style: { margin: "8px 0 4px", textAlign: "left" } },
      "\u{1F37D}\uFE0F",
      " ",
      p.sample,
    ),
    !compact
      ? /* @__PURE__ */ CR.createElement(
          "div",
          { className: "xs muted", style: { textAlign: "left" } },
          "Lunch ",
          p.lunchT,
          " ",
          "\u2022",
          " Dinner ",
          p.dinnerT,
          /* @__PURE__ */ CR.createElement("br", null),
          p.delivery,
        )
      : null,
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "between", style: { marginTop: 8 } },
      /* @__PURE__ */ CR.createElement(
        "span",
        null,
        /* @__PURE__ */ CR.createElement("b", null, cpRs(p.lunch)),
        " ",
        /* @__PURE__ */ CR.createElement(
          "span",
          { className: "xs muted" },
          "per lunch",
        ),
        " ",
        "\u2022",
        " ",
        /* @__PURE__ */ CR.createElement("b", null, cpRs(mo.total)),
        " ",
        /* @__PURE__ */ CR.createElement(
          "span",
          { className: "xs muted" },
          "/ month",
        ),
      ),
      /* @__PURE__ */ CR.createElement(
        "span",
        { className: "cp-chev" },
        "Plans ",
        "\u203A",
      ),
    ),
    !open
      ? /* @__PURE__ */ CR.createElement(
          "div",
          {
            className: "xs",
            style: { color: "var(--red)", textAlign: "left", marginTop: 4 },
          },
          "Not taking new orders now. Subscriptions start from the date you pick.",
        )
      : null,
  );
}
function StudentHome() {
  cf();
  const c = useCP((c2) => c2);
  const [q, setQ] = useS("");
  const [sheet, setSheet] = useS(null);
  const veg = c.veg;
  const items = useM(() => cpAllItems(veg), [veg]);
  const isMeal = ({ i }) =>
    !["Beverages", "Desserts", "Ice Cream"].includes(i.cat);
  const byP = (fn) =>
    items
      .filter((e) => isMeal(e) && fn(e))
      .sort((a2, b) => a2.i.price - b.i.price);
  const st = c.budget ? cpBudgetStats(c.budget, c.expenses, Date.now()) : null;
  const near = cpOutlets()
    .filter((o) => o.kind !== "restaurant" || o.near.length)
    .sort(
      (a2, b) =>
        (b.near.includes(c.addr.name) ? 1 : 0) -
          (a2.near.includes(c.addr.name) ? 1 : 0) || a2.dist - b.dist,
    )
    .slice(0, 8);
  const hits = q.trim()
    ? items.filter(({ o, i }) =>
        (i.name + " " + o.name + " " + i.cat)
          .toLowerCase()
          .includes(q.trim().toLowerCase()),
      )
    : null;
  const list = (title, entries) =>
    cpGo("slist", { title, ids: entries.map((e) => e.i.id) });
  const sec = {
    u60: byP(({ i }) => i.price <= 60),
    u90: byP(({ i }) => i.price <= 90),
    b50: byP(({ i }) => i.cat === "Breakfast" && i.price <= 50),
    home: items.filter(({ i }) => i.home),
    health: items.filter(({ i }) => i.healthy),
    combo: items.filter(({ i }) => i.cat === "Combo" || /combo/i.test(i.name)),
    late: items.filter(
      ({ o, i }) =>
        (i.cat === "Snacks" || i.cat === "Beverages" || i.cat === "Rolls") &&
        (o.hours.h24 || cpCloseLateH(o.hours) >= 1),
    ),
  };
  return /* @__PURE__ */ CR.createElement(
    "div",
    { className: "screen cp-screen cp-stu cp-home" },
    /* @__PURE__ */ CR.createElement(CPHead, {
      q,
      setQ,
      placeholder: "Search meals, kitchens, tiffins",
      theme: "stu",
    }),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "cp-welcome" },
      /* @__PURE__ */ CR.createElement(
        "div",
        { className: "cp-welcome-t" },
        "Welcome to IIT Bombay!",
      ),
      /* @__PURE__ */ CR.createElement(
        "div",
        { className: "cp-welcome-s" },
        "Affordable everyday meals, campus favourites and food that fits your budget.",
      ),
    ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "cp-quick" },
      /* @__PURE__ */ CR.createElement(
        "button",
        { onClick: () => cpTab("mess", "budget") },
        /* @__PURE__ */ CR.createElement("span", null, "\u{1F4B0}"),
        /* @__PURE__ */ CR.createElement("b", null, "My Food Budget"),
        /* @__PURE__ */ CR.createElement(
          "small",
          null,
          st ? Math.round(st.pct) + "% used" : "Set up",
        ),
      ),
      /* @__PURE__ */ CR.createElement(
        "button",
        { onClick: () => cpGo("dabbaList") },
        /* @__PURE__ */ CR.createElement("span", null, "\u{1F962}"),
        /* @__PURE__ */ CR.createElement("b", null, "Dabba & Tiffin"),
        /* @__PURE__ */ CR.createElement("small", null, "Daily plans"),
      ),
      /* @__PURE__ */ CR.createElement(
        "button",
        { onClick: () => cpGo("orders") },
        /* @__PURE__ */ CR.createElement("span", null, "\u{1F9FE}"),
        /* @__PURE__ */ CR.createElement("b", null, "My orders"),
        /* @__PURE__ */ CR.createElement(
          "small",
          null,
          c.orders.length,
          " placed",
        ),
      ),
    ),
    hits
      ? /* @__PURE__ */ CR.createElement(
          "div",
          { style: { padding: "0 14px 90px" } },
          /* @__PURE__ */ CR.createElement(
            "div",
            { className: "b", style: { margin: "4px 0 8px" } },
            hits.length,
            " meal",
            hits.length === 1 ? "" : "s",
            " found",
          ),
          /* @__PURE__ */ CR.createElement(
            "div",
            { className: "cp-grid" },
            hits.map(({ o, i }) =>
              /* @__PURE__ */ CR.createElement(CPMealCard, {
                key: i.id,
                o,
                i,
                onOpen: setSheet,
              }),
            ),
          ),
          !hits.length
            ? /* @__PURE__ */ CR.createElement(CPEmpty, {
                emoji: "\u{1F50D}",
                t: "Nothing found",
                s: "Try \\u201Cdal\\u201D, \\u201Cpoha\\u201D or \\u201Cthali\\u201D.",
              })
            : null,
        )
      : /* @__PURE__ */ CR.createElement(
          CR.Fragment,
          null,
          /* @__PURE__ */ CR.createElement(CPMealRow, {
            title: "Meals Under \u20B960",
            sub: "Illustrative demo prices",
            entries: sec.u60,
            onOpen: setSheet,
            more: () => list("Meals Under \u20B960", sec.u60),
          }),
          /* @__PURE__ */ CR.createElement(CPMealRow, {
            title: "Meals Under \u20B990",
            entries: sec.u90,
            onOpen: setSheet,
            more: () => list("Meals Under \u20B990", sec.u90),
          }),
          /* @__PURE__ */ CR.createElement(CPMealRow, {
            title: "Breakfast Under \u20B950",
            entries: sec.b50,
            onOpen: setSheet,
            more: () => list("Breakfast Under \u20B950", sec.b50),
          }),
          /* @__PURE__ */ CR.createElement(
            "div",
            { className: "cp-sec" },
            /* @__PURE__ */ CR.createElement(
              "div",
              null,
              /* @__PURE__ */ CR.createElement(
                "div",
                { className: "cp-sec-t" },
                "Daily Dabba & Tiffin Services",
              ),
              /* @__PURE__ */ CR.createElement(
                "div",
                { className: "xs muted" },
                "Lunch, dinner and monthly plans from Mumbai tiffin kitchens",
              ),
            ),
            /* @__PURE__ */ CR.createElement(
              "button",
              { className: "cp-more", onClick: () => cpGo("dabbaList") },
              "See all ",
              "\u203A",
            ),
          ),
          /* @__PURE__ */ CR.createElement(
            "div",
            { className: "hscroll cp-hs" },
            CP_DABBA.slice(0, 4).map((p) =>
              /* @__PURE__ */ CR.createElement(
                "div",
                { key: p.id, style: { width: 280, flex: "none" } },
                /* @__PURE__ */ CR.createElement(CPDabbaCard, {
                  p,
                  compact: true,
                }),
              ),
            ),
          ),
          /* @__PURE__ */ CR.createElement(CPMealRow, {
            title: "Homemade-Style Meals",
            entries: sec.home,
            onOpen: setSheet,
            more: () => list("Homemade-Style Meals", sec.home),
          }),
          /* @__PURE__ */ CR.createElement(CPMealRow, {
            title: "Healthy Everyday Meals",
            entries: sec.health,
            onOpen: setSheet,
            more: () => list("Healthy Everyday Meals", sec.health),
          }),
          /* @__PURE__ */ CR.createElement(CPMealRow, {
            title: "Student Combos",
            entries: sec.combo,
            onOpen: setSheet,
            more: () => list("Student Combos", sec.combo),
          }),
          /* @__PURE__ */ CR.createElement(CPMealRow, {
            title: "Late Night Snacks",
            sub: "From outlets open late",
            entries: sec.late,
            onOpen: setSheet,
            more: () => list("Late Night Snacks", sec.late),
          }),
          /* @__PURE__ */ CR.createElement(CPRow, {
            title: "Popular Around Your Hostel",
            sub: "Near " + c.addr.name,
            list: near,
            onOpen: (o) => cpGo("rest", { id: o.id }),
          }),
          /* @__PURE__ */ CR.createElement("div", { style: { height: 14 } }),
        ),
    /* @__PURE__ */ CR.createElement(CPCartBar, { student: true }),
    sheet
      ? /* @__PURE__ */ CR.createElement(CPMealSheet, {
          o: sheet.o,
          i: sheet.i,
          onClose: () => setSheet(null),
          student: true,
        })
      : null,
  );
}
function StudentList({ title, ids }) {
  const veg = useCP((c) => c.veg);
  const [sheet, setSheet] = useS(null);
  const entries = cpAllItems(veg).filter(({ i }) => ids.includes(i.id));
  return /* @__PURE__ */ CR.createElement(
    "div",
    { className: "screen cp-screen cp-stu" },
    /* @__PURE__ */ CR.createElement(CPTop, {
      title,
      sub: entries.length + " meals",
    }),
    /* @__PURE__ */ CR.createElement(
      "div",
      { style: { padding: "4px 14px 90px" }, className: "cp-grid" },
      entries.map(({ o, i }) =>
        /* @__PURE__ */ CR.createElement(CPMealCard, {
          key: i.id,
          o,
          i,
          onOpen: setSheet,
        }),
      ),
    ),
    !entries.length
      ? /* @__PURE__ */ CR.createElement(CPEmpty, {
          emoji: "\u{1F957}",
          t: "No meals to show",
          s: "Turn off the veg toggle to see more.",
        })
      : null,
    /* @__PURE__ */ CR.createElement(CPCartBar, { student: true }),
    sheet
      ? /* @__PURE__ */ CR.createElement(CPMealSheet, {
          o: sheet.o,
          i: sheet.i,
          onClose: () => setSheet(null),
          student: true,
        })
      : null,
  );
}
function DabbaList() {
  cf();
  const [f, setF] = useS({
    veg: false,
    lunch: false,
    dinner: false,
    u75: false,
    sort: "rating",
  });
  const veg = useCP((c) => c.veg);
  const list = CP_DABBA.filter(
    (p) =>
      (!(f.veg || veg) || p.diet === "veg") &&
      (!f.u75 || Math.min(p.lunch, p.dinner) <= 75),
  ).sort((a2, b) =>
    f.sort === "price" ? a2.lunch - b.lunch : b.rating - a2.rating,
  );
  const T = ({ k2, l }) =>
    /* @__PURE__ */ CR.createElement(
      "button",
      {
        className: "chip " + (f[k2] ? "on" : ""),
        onClick: () => setF({ ...f, [k2]: !f[k2] }),
      },
      l,
    );
  return /* @__PURE__ */ CR.createElement(
    "div",
    { className: "screen cp-screen cp-stu" },
    /* @__PURE__ */ CR.createElement(CPTop, {
      title: "Daily Dabba & Tiffin Services",
      sub: "Regular, weekly and monthly meal plans",
    }),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "hscroll cp-filterbar" },
      /* @__PURE__ */ CR.createElement(T, { k2: "veg", l: "Pure veg" }),
      /* @__PURE__ */ CR.createElement(T, {
        k2: "u75",
        l: "Under \u20B975 / meal",
      }),
      /* @__PURE__ */ CR.createElement(
        "button",
        {
          className: "chip " + (f.sort === "price" ? "on" : ""),
          onClick: () =>
            setF({ ...f, sort: f.sort === "price" ? "rating" : "price" }),
        },
        f.sort === "price" ? "Price: low to high" : "Top rated",
      ),
    ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { style: { padding: "6px 14px 90px", display: "grid", gap: 12 } },
      list.map((p) =>
        /* @__PURE__ */ CR.createElement(CPDabbaCard, { key: p.id, p }),
      ),
      !list.length
        ? /* @__PURE__ */ CR.createElement(CPEmpty, {
            emoji: "\u{1F962}",
            t: "No providers match",
            s: "Try removing a filter.",
          })
        : null,
    ),
    /* @__PURE__ */ CR.createElement(
      "button",
      { className: "cp-cartbar stu", onClick: () => cpGo("subs") },
      /* @__PURE__ */ CR.createElement("span", null, "My subscriptions"),
      /* @__PURE__ */ CR.createElement(
        "span",
        { className: "b" },
        "View ",
        "\u203A",
      ),
    ),
  );
}
function DabbaDetail({ id }) {
  const p = CP_DABBA.find((x) => x.id === id);
  const [tab, setTab] = useS("plans");
  if (!p) return null;
  const rows = [
    ["lunch", "Lunch"],
    ["dinner", "Dinner"],
    ["both", "Lunch + Dinner"],
  ];
  return /* @__PURE__ */ CR.createElement(
    "div",
    { className: "screen cp-screen cp-stu" },
    /* @__PURE__ */ CR.createElement(CPTop, {
      title: p.name,
      sub: p.area + " \u2022 " + p.ratings + " ratings",
    }),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "cardp", style: { margin: 14 } },
      /* @__PURE__ */ CR.createElement(
        "div",
        { className: "row", style: { gap: 10 } },
        /* @__PURE__ */ CR.createElement(
          "span",
          { className: "cp-dabba-e lg" },
          p.emoji,
        ),
        /* @__PURE__ */ CR.createElement(
          "div",
          null,
          /* @__PURE__ */ CR.createElement(CPStar, { v: p.rating }),
          " ",
          /* @__PURE__ */ CR.createElement(
            "span",
            { className: "pill " + (p.diet === "veg" ? "cp-pg" : "cp-pa") },
            p.diet === "veg" ? "Pure veg" : "Veg + Non-veg options",
          ),
          /* @__PURE__ */ CR.createElement(
            "div",
            { className: "small", style: { marginTop: 4 } },
            p.sample,
          ),
        ),
      ),
      /* @__PURE__ */ CR.createElement(
        "div",
        { className: "cp-kvs" },
        /* @__PURE__ */ CR.createElement(
          "div",
          null,
          /* @__PURE__ */ CR.createElement("span", null, "Lunch"),
          /* @__PURE__ */ CR.createElement("b", null, p.lunchT),
        ),
        /* @__PURE__ */ CR.createElement(
          "div",
          null,
          /* @__PURE__ */ CR.createElement("span", null, "Dinner"),
          /* @__PURE__ */ CR.createElement("b", null, p.dinnerT),
        ),
        /* @__PURE__ */ CR.createElement(
          "div",
          null,
          /* @__PURE__ */ CR.createElement("span", null, "Delivery"),
          /* @__PURE__ */ CR.createElement("b", null, p.delivery),
        ),
      ),
      p.nv
        ? /* @__PURE__ */ CR.createElement(
            "div",
            { className: "xs muted" },
            "\u{1F357}",
            " ",
            p.nv,
          )
        : null,
    ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "hscroll cp-filterbar" },
      /* @__PURE__ */ CR.createElement(
        "button",
        {
          className: "chip " + (tab === "plans" ? "on" : ""),
          onClick: () => setTab("plans"),
        },
        "Plans & prices",
      ),
      /* @__PURE__ */ CR.createElement(
        "button",
        {
          className: "chip " + (tab === "menu" ? "on" : ""),
          onClick: () => setTab("menu"),
        },
        "This week",
        "\u2019",
        "s menu",
      ),
    ),
    tab === "plans"
      ? /* @__PURE__ */ CR.createElement(
          "div",
          { className: "cardp", style: { margin: "0 14px 12px" } },
          /* @__PURE__ */ CR.createElement(
            "table",
            { className: "cp-table" },
            /* @__PURE__ */ CR.createElement(
              "thead",
              null,
              /* @__PURE__ */ CR.createElement(
                "tr",
                null,
                /* @__PURE__ */ CR.createElement("th", null, "Plan"),
                /* @__PURE__ */ CR.createElement("th", null, "Per meal"),
                /* @__PURE__ */ CR.createElement("th", null, "Weekly (6 days)"),
                /* @__PURE__ */ CR.createElement(
                  "th",
                  null,
                  "Monthly (26 days)",
                ),
              ),
            ),
            /* @__PURE__ */ CR.createElement(
              "tbody",
              null,
              rows.map(([m, l]) => {
                const w1 = cpDabbaPrice(p, m, "weekly", "veg"),
                  m1 = cpDabbaPrice(p, m, "monthly", "veg");
                return /* @__PURE__ */ CR.createElement(
                  "tr",
                  { key: m },
                  /* @__PURE__ */ CR.createElement("td", null, l),
                  /* @__PURE__ */ CR.createElement(
                    "td",
                    null,
                    cpRs(m1.perMeal),
                  ),
                  /* @__PURE__ */ CR.createElement("td", null, cpRs(w1.total)),
                  /* @__PURE__ */ CR.createElement("td", null, cpRs(m1.total)),
                );
              }),
            ),
          ),
          /* @__PURE__ */ CR.createElement(
            "div",
            { className: "xs muted", style: { marginTop: 6 } },
            "Weekly plans save ~3% and monthly plans ~8%. Prices are illustrative demo prices.",
          ),
        )
      : /* @__PURE__ */ CR.createElement(
          "div",
          { className: "cardp", style: { margin: "0 14px 12px" } },
          p.menu.map(([d, m]) =>
            /* @__PURE__ */ CR.createElement(
              "div",
              { key: d, className: "kv" },
              /* @__PURE__ */ CR.createElement(
                "b",
                { style: { width: 38 } },
                d,
              ),
              /* @__PURE__ */ CR.createElement(
                "span",
                { style: { flex: 1, textAlign: "right" } },
                m,
              ),
            ),
          ),
        ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "pad", style: { paddingBottom: 90 } },
      /* @__PURE__ */ CR.createElement(
        "button",
        { className: "btn block", onClick: () => cpGo("sub", { id: p.id }) },
        "Choose a subscription",
      ),
    ),
  );
}
function SubWizard({ id }) {
  const [pid, setPid] = useS(id);
  const p = CP_DABBA.find((x) => x.id === pid);
  const tomorrow = new Date(Date.now() + cpDay).toISOString().slice(0, 10);
  const [s, setS] = useS({
    step: 1,
    meal: "lunch",
    dur: "monthly",
    diet: "veg",
    start: tomorrow,
  });
  const price = cpDabbaPrice(p, s.meal, s.dur, s.diet);
  const steps = [
    "Provider",
    "Meals",
    "Plan",
    "Diet",
    "Start date",
    "Review",
    "Confirm",
  ];
  const end = new Date(
    new Date(s.start).getTime() + (s.dur === "weekly" ? 7 : 30) * cpDay,
  )
    .toISOString()
    .slice(0, 10);
  const next = () => setS({ ...s, step: Math.min(7, s.step + 1) });
  const prev = () =>
    s.step === 1 ? cpBack() : setS({ ...s, step: s.step - 1 });
  const confirm2 = () => {
    cpSubscribe({
      pid: p.id,
      name: p.name,
      meal: s.meal,
      dur: s.dur,
      diet: s.diet,
      start: s.start,
      end,
      price,
    });
    cpReplace("subs", { fresh: true });
  };
  const Opt = ({ on, onClick, t, sub }) =>
    /* @__PURE__ */ CR.createElement(
      CPCheck,
      { type: "radio", on, onClick },
      /* @__PURE__ */ CR.createElement(
        "span",
        null,
        /* @__PURE__ */ CR.createElement("b", null, t),
        sub
          ? /* @__PURE__ */ CR.createElement(
              CR.Fragment,
              null,
              /* @__PURE__ */ CR.createElement("br", null),
              /* @__PURE__ */ CR.createElement(
                "span",
                { className: "xs muted" },
                sub,
              ),
            )
          : null,
      ),
    );
  return /* @__PURE__ */ CR.createElement(
    "div",
    { className: "screen cp-screen cp-stu" },
    /* @__PURE__ */ CR.createElement(CPTop, {
      title: "Start a subscription",
      sub: "Step " + s.step + " of 7 \u2022 " + steps[s.step - 1],
      onBack: prev,
    }),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "cp-prog" },
      /* @__PURE__ */ CR.createElement("i", {
        style: { width: (s.step / 7) * 100 + "%" },
      }),
    ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "cardp", style: { margin: 14 } },
      s.step === 1
        ? /* @__PURE__ */ CR.createElement(
            CR.Fragment,
            null,
            /* @__PURE__ */ CR.createElement(
              "div",
              { className: "b", style: { marginBottom: 6 } },
              "Select a provider",
            ),
            CP_DABBA.map((x) =>
              /* @__PURE__ */ CR.createElement(Opt, {
                key: x.id,
                on: pid === x.id,
                onClick: () => {
                  setPid(x.id);
                  if (x.diet === "veg") setS({ ...s, diet: "veg" });
                },
                t: x.name,
                sub:
                  x.area +
                  " \u2022 " +
                  x.rating +
                  " \u2605 \u2022 from " +
                  cpRs(Math.min(x.lunch, x.dinner)) +
                  "/meal",
              }),
            ),
          )
        : null,
      s.step === 2
        ? /* @__PURE__ */ CR.createElement(
            CR.Fragment,
            null,
            /* @__PURE__ */ CR.createElement(
              "div",
              { className: "b", style: { marginBottom: 6 } },
              "Which meals?",
            ),
            /* @__PURE__ */ CR.createElement(Opt, {
              on: s.meal === "lunch",
              onClick: () => setS({ ...s, meal: "lunch" }),
              t: "Lunch",
              sub: p.lunchT + " \u2022 " + cpRs(p.lunch) + " per meal",
            }),
            /* @__PURE__ */ CR.createElement(Opt, {
              on: s.meal === "dinner",
              onClick: () => setS({ ...s, meal: "dinner" }),
              t: "Dinner",
              sub: p.dinnerT + " \u2022 " + cpRs(p.dinner) + " per meal",
            }),
            /* @__PURE__ */ CR.createElement(Opt, {
              on: s.meal === "both",
              onClick: () => setS({ ...s, meal: "both" }),
              t: "Lunch + Dinner",
              sub: "Package price, about 7% cheaper than buying separately",
            }),
          )
        : null,
      s.step === 3
        ? /* @__PURE__ */ CR.createElement(
            CR.Fragment,
            null,
            /* @__PURE__ */ CR.createElement(
              "div",
              { className: "b", style: { marginBottom: 6 } },
              "Weekly or monthly?",
            ),
            /* @__PURE__ */ CR.createElement(Opt, {
              on: s.dur === "weekly",
              onClick: () => setS({ ...s, dur: "weekly" }),
              t: "Weekly plan",
              sub:
                "6 days \u2022 about 3% off \u2022 " +
                cpRs(cpDabbaPrice(p, s.meal, "weekly", s.diet).total),
            }),
            /* @__PURE__ */ CR.createElement(Opt, {
              on: s.dur === "monthly",
              onClick: () => setS({ ...s, dur: "monthly" }),
              t: "Monthly plan",
              sub:
                "26 days \u2022 about 8% off \u2022 " +
                cpRs(cpDabbaPrice(p, s.meal, "monthly", s.diet).total),
            }),
          )
        : null,
      s.step === 4
        ? /* @__PURE__ */ CR.createElement(
            CR.Fragment,
            null,
            /* @__PURE__ */ CR.createElement(
              "div",
              { className: "b", style: { marginBottom: 6 } },
              "Dietary preference",
            ),
            /* @__PURE__ */ CR.createElement(Opt, {
              on: s.diet === "veg",
              onClick: () => setS({ ...s, diet: "veg" }),
              t: "Vegetarian",
            }),
            /* @__PURE__ */ CR.createElement(
              "div",
              { style: { opacity: p.diet === "veg" ? 0.45 : 1 } },
              /* @__PURE__ */ CR.createElement(Opt, {
                on: s.diet === "nonveg",
                onClick: () =>
                  p.diet !== "veg" && setS({ ...s, diet: "nonveg" }),
                t: "Veg + Non-veg days",
                sub: p.diet === "veg" ? "Not offered by this provider" : p.nv,
              }),
            ),
          )
        : null,
      s.step === 5
        ? /* @__PURE__ */ CR.createElement(
            CR.Fragment,
            null,
            /* @__PURE__ */ CR.createElement(
              "div",
              { className: "b", style: { marginBottom: 6 } },
              "When should it start?",
            ),
            /* @__PURE__ */ CR.createElement("input", {
              type: "date",
              className: "cp-input",
              value: s.start,
              min: /* @__PURE__ */ new Date().toISOString().slice(0, 10),
              onChange: (e) => setS({ ...s, start: e.target.value }),
              "aria-label": "Start date",
            }),
            /* @__PURE__ */ CR.createElement(
              "div",
              { className: "chip-row cp-chips", style: { marginTop: 8 } },
              [
                ["Tomorrow", 1],
                ["In 3 days", 3],
                [
                  "Next Monday",
                  (8 - /* @__PURE__ */ new Date().getDay()) % 7 || 7,
                ],
              ].map(([l, d]) =>
                /* @__PURE__ */ CR.createElement(
                  "button",
                  {
                    key: l,
                    className: "chip",
                    onClick: () =>
                      setS({
                        ...s,
                        start: new Date(Date.now() + d * cpDay)
                          .toISOString()
                          .slice(0, 10),
                      }),
                  },
                  l,
                ),
              ),
            ),
          )
        : null,
      s.step >= 6
        ? /* @__PURE__ */ CR.createElement(
            CR.Fragment,
            null,
            /* @__PURE__ */ CR.createElement(
              "div",
              { className: "b", style: { marginBottom: 6 } },
              s.step === 6 ? "Review your plan" : "Confirm subscription",
            ),
            /* @__PURE__ */ CR.createElement(
              "div",
              { className: "kv" },
              /* @__PURE__ */ CR.createElement("span", null, "Provider"),
              /* @__PURE__ */ CR.createElement("b", null, p.name),
            ),
            /* @__PURE__ */ CR.createElement(
              "div",
              { className: "kv" },
              /* @__PURE__ */ CR.createElement("span", null, "Meals"),
              /* @__PURE__ */ CR.createElement(
                "b",
                null,
                s.meal === "both"
                  ? "Lunch + Dinner"
                  : s.meal === "lunch"
                    ? "Lunch"
                    : "Dinner",
              ),
            ),
            /* @__PURE__ */ CR.createElement(
              "div",
              { className: "kv" },
              /* @__PURE__ */ CR.createElement("span", null, "Plan"),
              /* @__PURE__ */ CR.createElement(
                "b",
                null,
                s.dur === "weekly" ? "Weekly (6 days)" : "Monthly (26 days)",
              ),
            ),
            /* @__PURE__ */ CR.createElement(
              "div",
              { className: "kv" },
              /* @__PURE__ */ CR.createElement("span", null, "Diet"),
              /* @__PURE__ */ CR.createElement(
                "b",
                null,
                s.diet === "veg" ? "Vegetarian" : "Veg + Non-veg",
              ),
            ),
            /* @__PURE__ */ CR.createElement(
              "div",
              { className: "kv" },
              /* @__PURE__ */ CR.createElement("span", null, "Starts"),
              /* @__PURE__ */ CR.createElement("b", null, s.start),
            ),
            /* @__PURE__ */ CR.createElement(
              "div",
              { className: "kv" },
              /* @__PURE__ */ CR.createElement("span", null, "Ends"),
              /* @__PURE__ */ CR.createElement("b", null, end),
            ),
            /* @__PURE__ */ CR.createElement("div", { className: "divider" }),
            /* @__PURE__ */ CR.createElement(
              "div",
              { className: "kv" },
              /* @__PURE__ */ CR.createElement(
                "span",
                null,
                price.meals,
                " meals ",
                "\xD7",
                " ",
                cpRs(price.perMeal),
              ),
              /* @__PURE__ */ CR.createElement(
                "span",
                { className: "tnum" },
                cpRs(price.total),
              ),
            ),
            price.save > 0
              ? /* @__PURE__ */ CR.createElement(
                  "div",
                  { className: "kv", style: { color: "var(--green)" } },
                  /* @__PURE__ */ CR.createElement(
                    "span",
                    null,
                    "You save vs paying daily",
                  ),
                  /* @__PURE__ */ CR.createElement("b", null, cpRs(price.save)),
                )
              : null,
            /* @__PURE__ */ CR.createElement(
              "div",
              { className: "kv total" },
              /* @__PURE__ */ CR.createElement("span", null, "Total"),
              /* @__PURE__ */ CR.createElement(
                "span",
                { className: "tnum" },
                cpRs(price.total),
              ),
            ),
            s.step === 7
              ? /* @__PURE__ */ CR.createElement(
                  "div",
                  { className: "xs muted" },
                  "Simulated payment. Your budget tracker will record ",
                  cpRs(price.total),
                  " under Dabba subscription.",
                )
              : null,
          )
        : null,
    ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "pad row", style: { gap: 8, paddingBottom: 90 } },
      /* @__PURE__ */ CR.createElement(
        "button",
        { className: "btn ghost", style: { flex: 1 }, onClick: prev },
        "Back",
      ),
      s.step < 7
        ? /* @__PURE__ */ CR.createElement(
            "button",
            {
              className: "btn",
              style: { flex: 2 },
              onClick: next,
              disabled: s.step === 5 && !s.start,
            },
            "Continue",
          )
        : /* @__PURE__ */ CR.createElement(
            "button",
            { className: "btn", style: { flex: 2 }, onClick: confirm2 },
            "Confirm subscription",
          ),
    ),
  );
}
function SubsList({ fresh }) {
  const subs = useCP((c) => c.subs);
  return /* @__PURE__ */ CR.createElement(
    "div",
    { className: "screen cp-screen cp-stu" },
    /* @__PURE__ */ CR.createElement(CPTop, {
      title: "My subscriptions",
      sub: "Dabba and tiffin plans",
      onBack: () => cpTab("mess"),
    }),
    fresh
      ? /* @__PURE__ */ CR.createElement(
          "div",
          { className: "toast ok" },
          /* @__PURE__ */ CR.createElement("span", null, "\u2705"),
          "Subscription confirmed (simulated). It now counts in your food budget.",
        )
      : null,
    /* @__PURE__ */ CR.createElement(
      "div",
      { style: { padding: 14, paddingBottom: 90, display: "grid", gap: 12 } },
      !subs.length
        ? /* @__PURE__ */ CR.createElement(CPEmpty, {
            emoji: "\u{1F962}",
            t: "No subscriptions yet",
            s: "Pick a tiffin service for daily lunch or dinner.",
            cta: /* @__PURE__ */ CR.createElement(
              "button",
              { className: "btn sm", onClick: () => cpGo("dabbaList") },
              "Browse tiffin services",
            ),
          })
        : null,
      subs.map((s) =>
        /* @__PURE__ */ CR.createElement(
          "div",
          { key: s.id, className: "cardp" },
          /* @__PURE__ */ CR.createElement(
            "div",
            { className: "between" },
            /* @__PURE__ */ CR.createElement("b", null, s.name),
            /* @__PURE__ */ CR.createElement(
              "span",
              {
                className:
                  "pill " + (s.status === "active" ? "cp-pg" : "cp-pa"),
              },
              s.status,
            ),
          ),
          /* @__PURE__ */ CR.createElement(
            "div",
            { className: "small muted" },
            s.meal === "both" ? "Lunch + Dinner" : s.meal,
            " ",
            "\u2022",
            " ",
            s.dur,
            " ",
            "\u2022",
            " ",
            s.diet === "veg" ? "Veg" : "Veg + Non-veg",
          ),
          /* @__PURE__ */ CR.createElement(
            "div",
            { className: "small" },
            s.start,
            " ",
            "\u2192",
            " ",
            s.end,
          ),
          /* @__PURE__ */ CR.createElement(
            "div",
            { className: "between", style: { marginTop: 6 } },
            /* @__PURE__ */ CR.createElement("b", null, cpRs(s.price.total)),
            s.status === "active"
              ? /* @__PURE__ */ CR.createElement(
                  "button",
                  {
                    className: "btn sm ghost",
                    onClick: () => cpCancelSub(s.id),
                  },
                  "Cancel plan",
                )
              : null,
          ),
        ),
      ),
    ),
  );
}
function CPBar({ pct }) {
  const p = Math.min(100, pct);
  const col =
    pct >= 100
      ? "var(--red)"
      : pct >= 80
        ? "#e8590c"
        : pct >= 50
          ? "var(--amber)"
          : "var(--green)";
  return /* @__PURE__ */ CR.createElement(
    "div",
    {
      className: "cp-bar",
      role: "progressbar",
      "aria-valuenow": Math.round(pct),
      "aria-valuemin": "0",
      "aria-valuemax": "100",
    },
    /* @__PURE__ */ CR.createElement("i", {
      style: { width: p + "%", background: col },
    }),
  );
}
function CPBudgetSetup({ initial, onDone, edit }) {
  const [period, setPeriod] = useS(initial?.period || "monthly");
  const [amt, setAmt] = useS(String(initial?.amount || ""));
  const [sample, setSample] = useS(!edit);
  const ex =
    period === "weekly"
      ? CP_BUDGET_EXAMPLES.map((x) => x / 10)
      : CP_BUDGET_EXAMPLES;
  const n = Number(amt);
  const ok = n >= 100 && n <= 2e5;
  return /* @__PURE__ */ CR.createElement(
    "div",
    null,
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "b", style: { fontSize: 17 } },
      "How much do you want to spend on food?",
    ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "cp-seg", style: { margin: "12px 0" } },
      /* @__PURE__ */ CR.createElement(
        "button",
        {
          className: period === "weekly" ? "on" : "",
          onClick: () => {
            setPeriod("weekly");
            if (!edit && !initial) setAmt("");
          },
        },
        "Weekly budget",
      ),
      /* @__PURE__ */ CR.createElement(
        "button",
        {
          className: period === "monthly" ? "on" : "",
          onClick: () => setPeriod("monthly"),
        },
        "Monthly budget",
      ),
    ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "cp-amt" },
      /* @__PURE__ */ CR.createElement("span", null, "\u20B9"),
      /* @__PURE__ */ CR.createElement("input", {
        inputMode: "numeric",
        value: amt,
        onChange: (e) => setAmt(e.target.value.replace(/[^0-9]/g, "")),
        placeholder: period === "weekly" ? "e.g. 1500" : "e.g. 12000",
        "aria-label": "Budget amount",
      }),
    ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "cp-chips", style: { marginTop: 8 } },
      ex.map((x) =>
        /* @__PURE__ */ CR.createElement(
          "button",
          {
            key: x,
            className: "chip " + (n === x ? "on" : ""),
            onClick: () => setAmt(String(x)),
          },
          cpRs(x),
        ),
      ),
    ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "xs muted", style: { margin: "8px 0" } },
      "These are only examples. You decide the amount, and you can edit it any time.",
    ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "cp-ref" },
      /* @__PURE__ */ CR.createElement("b", null, "Reference only:"),
      " the institute mess fee is about ",
      "\u20B9",
      "22,500 and about ",
      "\u20B9",
      "15,000",
      "\u2013",
      "\u20B9",
      "16,000 may be refunded on opt-out (varies). That refund is not automatically your food budget.",
    ),
    !edit
      ? /* @__PURE__ */ CR.createElement(
          "label",
          { className: "between", style: { margin: "10px 0" } },
          /* @__PURE__ */ CR.createElement(
            "span",
            { className: "small" },
            "Start with sample past expenses (demo data)",
          ),
          /* @__PURE__ */ CR.createElement("input", {
            type: "checkbox",
            checked: sample,
            onChange: (e) => setSample(e.target.checked),
          }),
        )
      : null,
    /* @__PURE__ */ CR.createElement(
      "button",
      {
        className: "btn block",
        disabled: !ok,
        onClick: () => onDone({ period, amount: n }, sample),
      },
      edit ? "Save budget" : "Start tracking",
    ),
    !ok && amt
      ? /* @__PURE__ */ CR.createElement(
          "div",
          { className: "xs", style: { color: "var(--red)", marginTop: 4 } },
          "Enter an amount between ",
          "\u20B9",
          "100 and ",
          "\u20B9",
          "2,00,000.",
        )
      : null,
  );
}
function CPBarChart({ bars, max, fmt }) {
  const m = Math.max(max || 0, ...bars.map((b) => b.v), 1);
  const W = 320,
    H = 130,
    bw = W / bars.length;
  return /* @__PURE__ */ CR.createElement(
    "svg",
    {
      viewBox: `0 0 ${W} ${H + 24}`,
      width: "100%",
      role: "img",
      "aria-label": "Spending chart",
    },
    /* @__PURE__ */ CR.createElement("line", {
      x1: "0",
      y1: H,
      x2: W,
      y2: H,
      stroke: "#e9e9eb",
    }),
    bars.map((b, i) => {
      const h = Math.round((b.v / m) * (H - 18));
      return /* @__PURE__ */ CR.createElement(
        "g",
        { key: i },
        /* @__PURE__ */ CR.createElement("rect", {
          x: i * bw + bw * 0.18,
          y: H - h,
          width: bw * 0.64,
          height: Math.max(h, b.v ? 2 : 0),
          rx: "4",
          fill: b.v ? "#fc8019" : "#eee",
        }),
        /* @__PURE__ */ CR.createElement(
          "text",
          {
            x: i * bw + bw / 2,
            y: H + 15,
            textAnchor: "middle",
            fontSize: "10",
            fill: "#686b78",
          },
          b.label,
        ),
        b.v
          ? /* @__PURE__ */ CR.createElement(
              "text",
              {
                x: i * bw + bw / 2,
                y: H - h - 4,
                textAnchor: "middle",
                fontSize: "9",
                fill: "#3d4152",
              },
              fmt ? fmt(b.v) : cpRs(b.v),
            )
          : null,
      );
    }),
  );
}
function CPExpRow({ e }) {
  return /* @__PURE__ */ CR.createElement(
    "div",
    { className: "cp-exp" },
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "cp-exp-e" },
      e.cat.startsWith("Manual")
        ? "\u270D\uFE0F"
        : e.cat === "Dabba subscription"
          ? "\u{1F962}"
          : e.cat === "Dineout"
            ? "\u{1F37D}\uFE0F"
            : "\u{1F6F5}",
    ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { style: { flex: 1, minWidth: 0 } },
      /* @__PURE__ */ CR.createElement(
        "div",
        { className: "b cp-ell" },
        e.place,
      ),
      /* @__PURE__ */ CR.createElement(
        "div",
        { className: "xs muted" },
        new Date(e.at).toLocaleDateString("en-IN", {
          day: "numeric",
          month: "short",
        }),
        " ",
        "\u2022",
        " ",
        e.cat,
        " ",
        "\u2022",
        " ",
        /* @__PURE__ */ CR.createElement(
          "span",
          {
            style: {
              color: e.status === "Refunded" ? "var(--red)" : "var(--green)",
            },
          },
          e.status,
        ),
      ),
    ),
    /* @__PURE__ */ CR.createElement(
      "b",
      {
        className: "tnum",
        style: {
          textDecoration: e.status === "Refunded" ? "line-through" : "none",
        },
      },
      cpRs(e.amount),
    ),
  );
}
function CPAddExpense({ onClose }) {
  const [v, setV] = useS({
    amount: "",
    place: "",
    cat: "Manual: Canteen",
    date: /* @__PURE__ */ new Date().toISOString().slice(0, 10),
  });
  const ok = Number(v.amount) > 0 && v.place.trim();
  return /* @__PURE__ */ CR.createElement(
    CPSheet,
    {
      title: "Add a food expense",
      onClose,
      foot: /* @__PURE__ */ CR.createElement(
        "button",
        {
          className: "btn block",
          disabled: !ok,
          onClick: () => {
            cpAddExpense({
              amount: Number(v.amount),
              place: v.place.trim(),
              cat: v.cat,
              manual: true,
              at: /* @__PURE__ */ new Date(v.date + "T12:00:00").getTime(),
            });
            onClose();
          },
        },
        "Add expense",
      ),
    },
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "small muted", style: { marginBottom: 8 } },
      "For meals you did not order through Swiggy, like canteen, mess guest passes or a friend",
      "\u2019",
      "s treat.",
    ),
    /* @__PURE__ */ CR.createElement(
      "label",
      { className: "cp-lbl" },
      "Amount (",
      "\u20B9",
      ")",
      /* @__PURE__ */ CR.createElement("input", {
        className: "cp-input",
        inputMode: "numeric",
        value: v.amount,
        onChange: (e) =>
          setV({ ...v, amount: e.target.value.replace(/[^0-9]/g, "") }),
        "aria-label": "Expense amount",
      }),
    ),
    /* @__PURE__ */ CR.createElement(
      "label",
      { className: "cp-lbl" },
      "Where",
      /* @__PURE__ */ CR.createElement("input", {
        className: "cp-input",
        value: v.place,
        onChange: (e) => setV({ ...v, place: e.target.value }),
        placeholder: "e.g. Hostel canteen",
        "aria-label": "Expense place",
      }),
    ),
    /* @__PURE__ */ CR.createElement(
      "label",
      { className: "cp-lbl" },
      "Category",
      /* @__PURE__ */ CR.createElement(
        "select",
        {
          className: "cp-input",
          value: v.cat,
          onChange: (e) => setV({ ...v, cat: e.target.value }),
        },
        [
          "Manual: Canteen",
          "Manual: Mess",
          "Manual: Snacks",
          "Manual: Groceries",
          "Manual: Other",
        ].map((x) => /* @__PURE__ */ CR.createElement("option", { key: x }, x)),
      ),
    ),
    /* @__PURE__ */ CR.createElement(
      "label",
      { className: "cp-lbl" },
      "Date",
      /* @__PURE__ */ CR.createElement("input", {
        type: "date",
        className: "cp-input",
        value: v.date,
        max: /* @__PURE__ */ new Date().toISOString().slice(0, 10),
        onChange: (e) => setV({ ...v, date: e.target.value }),
      }),
    ),
  );
}
function BudgetScreen() {
  const c = useCP((c2) => c2);
  const [edit, setEdit] = useS(false),
    [add, setAdd] = useS(false),
    [flt, setFlt] = useS("all"),
    [chart, setChart] = useS("days");
  const now = Date.now();
  if (!c.budget)
    return /* @__PURE__ */ CR.createElement(
      "div",
      { className: "screen cp-screen cp-stu" },
      /* @__PURE__ */ CR.createElement(CPTop, {
        title: "My Food Budget",
        sub: "For students who opted out of the mess",
        onBack: () => cpTab("mess"),
      }),
      /* @__PURE__ */ CR.createElement(
        "div",
        { className: "cardp", style: { margin: 14 } },
        /* @__PURE__ */ CR.createElement(CPBudgetSetup, {
          onDone: (b, s) => cpSetBudget(b, s),
        }),
      ),
    );
  const st = cpBudgetStats(c.budget, c.expenses, now);
  const bars =
    chart === "days"
      ? cpDailyBars(c.expenses, now, 7)
      : cpWeekBars(c.expenses, now, 4);
  const txs = c.expenses
    .filter((e) =>
      flt === "all" ? true : flt === "manual" ? e.manual : !e.manual,
    )
    .slice(0, 40);
  return /* @__PURE__ */ CR.createElement(
    "div",
    { className: "screen cp-screen cp-stu" },
    /* @__PURE__ */ CR.createElement(CPTop, {
      title: "My Food Budget",
      sub: "Your food, your budget, your choice",
      onBack: () => cpTab("mess"),
      right: /* @__PURE__ */ CR.createElement(
        "button",
        { className: "btn sm soft", onClick: () => setEdit(true) },
        "Edit",
      ),
    }),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "cardp cp-bcard", style: { margin: 14 } },
      /* @__PURE__ */ CR.createElement(
        "div",
        { className: "xs muted" },
        c.budget.period === "weekly" ? "Weekly" : "Monthly",
        " Budget ",
        "\u2022",
        " ",
        st.per.label.toLowerCase(),
      ),
      /* @__PURE__ */ CR.createElement(
        "div",
        { className: "cp-big" },
        cpRs(c.budget.amount),
      ),
      /* @__PURE__ */ CR.createElement(CPBar, { pct: st.pct }),
      /* @__PURE__ */ CR.createElement(
        "div",
        { className: "between small", style: { marginTop: 6 } },
        /* @__PURE__ */ CR.createElement("span", null, "Budget utilisation"),
        /* @__PURE__ */ CR.createElement("b", null, Math.round(st.pct), "%"),
      ),
      /* @__PURE__ */ CR.createElement(
        "div",
        { className: "cp-3" },
        /* @__PURE__ */ CR.createElement(
          "div",
          null,
          /* @__PURE__ */ CR.createElement("span", null, "Spent"),
          /* @__PURE__ */ CR.createElement("b", null, cpRs(st.spent)),
        ),
        /* @__PURE__ */ CR.createElement(
          "div",
          null,
          /* @__PURE__ */ CR.createElement("span", null, "Remaining"),
          /* @__PURE__ */ CR.createElement(
            "b",
            { style: { color: st.remaining < 0 ? "var(--red)" : "inherit" } },
            st.remaining < 0
              ? "\u2212" + cpRs(-st.remaining)
              : cpRs(st.remaining),
          ),
        ),
        /* @__PURE__ */ CR.createElement(
          "div",
          null,
          /* @__PURE__ */ CR.createElement("span", null, "Used"),
          /* @__PURE__ */ CR.createElement("b", null, Math.round(st.pct), "%"),
        ),
      ),
      /* @__PURE__ */ CR.createElement(
        "div",
        { className: "cp-3 two" },
        /* @__PURE__ */ CR.createElement(
          "div",
          null,
          /* @__PURE__ */ CR.createElement("span", null, "Average per day"),
          /* @__PURE__ */ CR.createElement("b", null, cpRs(st.avgDaily)),
        ),
        /* @__PURE__ */ CR.createElement(
          "div",
          null,
          /* @__PURE__ */ CR.createElement(
            "span",
            null,
            "Projected ",
            c.budget.period === "weekly" ? "weekly" : "monthly",
          ),
          /* @__PURE__ */ CR.createElement("b", null, cpRs(st.projected)),
        ),
      ),
      /* @__PURE__ */ CR.createElement(
        "div",
        { className: "xs muted", style: { marginTop: 6 } },
        "You can spend about ",
        cpRs(st.perDayLeft),
        " per day for the remaining ",
        st.daysLeft,
        " day",
        st.daysLeft > 1 ? "s" : "",
        ".",
      ),
    ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { style: { margin: "0 14px" } },
      st.alerts.map((a2, i) =>
        /* @__PURE__ */ CR.createElement(
          "div",
          { key: i, className: "cp-alert " + a2.tone },
          a2.tone === "green"
            ? "\u2705"
            : a2.tone === "amber"
              ? "\u26A0\uFE0F"
              : "\u{1F6A8}",
          " ",
          a2.text,
        ),
      ),
    ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "cardp", style: { margin: 14 } },
      /* @__PURE__ */ CR.createElement(
        "div",
        { className: "between" },
        /* @__PURE__ */ CR.createElement("div", { className: "b" }, "Spending"),
        /* @__PURE__ */ CR.createElement(
          "div",
          { className: "cp-seg sm" },
          /* @__PURE__ */ CR.createElement(
            "button",
            {
              className: chart === "days" ? "on" : "",
              onClick: () => setChart("days"),
            },
            "Daily",
          ),
          /* @__PURE__ */ CR.createElement(
            "button",
            {
              className: chart === "weeks" ? "on" : "",
              onClick: () => setChart("weeks"),
            },
            "Weekly",
          ),
        ),
      ),
      /* @__PURE__ */ CR.createElement(CPBarChart, { bars }),
    ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "between", style: { margin: "14px 14px 6px" } },
      /* @__PURE__ */ CR.createElement(
        "div",
        { className: "cp-sec-t", style: { margin: 0 } },
        "Transactions",
      ),
      /* @__PURE__ */ CR.createElement(
        "button",
        { className: "btn sm", onClick: () => setAdd(true) },
        "+ Add expense",
      ),
    ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "hscroll cp-filterbar" },
      [
        ["all", "All"],
        ["swiggy", "Via Swiggy"],
        ["manual", "Added by me"],
      ].map(([id, l]) =>
        /* @__PURE__ */ CR.createElement(
          "button",
          {
            key: id,
            className: "chip " + (flt === id ? "on" : ""),
            onClick: () => setFlt(id),
          },
          l,
        ),
      ),
    ),
    /* @__PURE__ */ CR.createElement(
      "div",
      {
        className: "cardp",
        style: { margin: "0 14px 90px", padding: "4px 12px" },
      },
      !txs.length
        ? /* @__PURE__ */ CR.createElement(CPEmpty, {
            emoji: "\u{1F9FE}",
            t: "No expenses yet",
            s: "Order food or add a manual expense.",
          })
        : null,
      txs.map((e) =>
        /* @__PURE__ */ CR.createElement(
          "div",
          { key: e.id, className: "cp-exprow" },
          /* @__PURE__ */ CR.createElement(CPExpRow, { e }),
          e.manual && !e.ref
            ? /* @__PURE__ */ CR.createElement(
                "button",
                {
                  className: "cp-del",
                  onClick: () => cpDelExpense(e.id),
                  "aria-label": "Delete " + e.place,
                },
                "\u2715",
              )
            : null,
        ),
      ),
    ),
    add
      ? /* @__PURE__ */ CR.createElement(CPAddExpense, {
          onClose: () => setAdd(false),
        })
      : null,
    edit
      ? /* @__PURE__ */ CR.createElement(
          CPSheet,
          { title: "Edit budget", onClose: () => setEdit(false) },
          /* @__PURE__ */ CR.createElement(CPBudgetSetup, {
            edit: true,
            initial: c.budget,
            onDone: (b) => {
              cpSetBudget(b, false);
              setEdit(false);
            },
          }),
        )
      : null,
  );
}
function MessHome() {
  cf();
  const c = useCP((c2) => c2);
  const [sheet, setSheet] = useS(null);
  const now = Date.now();
  const st = c.budget ? cpBudgetStats(c.budget, c.expenses, now) : null;
  const items = cpAllItems(c.veg).filter(({ o }) => cpIsOpen(o));
  const cap = st ? Math.max(40, Math.round(st.perDayLeft / 3)) : 90;
  const today = items
    .filter(
      ({ i }) =>
        i.price <= 90 &&
        (i.cat === "Meals" || i.cat === "Breakfast" || i.cat === "Combo"),
    )
    .sort((a2, b) => a2.i.price - b.i.price)
    .slice(0, 8);
  const fit = items
    .filter(
      ({ i }) =>
        i.price <= cap && (i.cat === "Meals" || i.cat === "Combo" || i.healthy),
    )
    .sort((a2, b) => b.o.rating - a2.o.rating)
    .slice(0, 8);
  const active = c.subs.filter((s) => s.status === "active");
  return /* @__PURE__ */ CR.createElement(
    "div",
    { className: "screen cp-screen cp-stu cp-home" },
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "cp-mess-hero" },
      /* @__PURE__ */ CR.createElement(
        "div",
        { className: "cp-mess-k" },
        "Mess Opt-Out",
      ),
      /* @__PURE__ */ CR.createElement(
        "div",
        { className: "cp-mess-t" },
        "Your food, your budget, your choice.",
      ),
      /* @__PURE__ */ CR.createElement(
        "div",
        { className: "xs", style: { opacity: 0.9 } },
        "Everyday meals, tiffin plans and a budget that is yours to set.",
      ),
    ),
    st
      ? /* @__PURE__ */ CR.createElement(
          "button",
          { className: "cardp cp-bsum", onClick: () => cpGo("budget") },
          /* @__PURE__ */ CR.createElement(
            "div",
            { className: "between" },
            /* @__PURE__ */ CR.createElement(
              "b",
              null,
              c.budget.period === "weekly" ? "Weekly" : "Monthly",
              " budget ",
              cpRs(c.budget.amount),
            ),
            /* @__PURE__ */ CR.createElement(
              "span",
              { className: "cp-chev" },
              "Details ",
              "\u203A",
            ),
          ),
          /* @__PURE__ */ CR.createElement(CPBar, { pct: st.pct }),
          /* @__PURE__ */ CR.createElement(
            "div",
            { className: "between small", style: { marginTop: 6 } },
            /* @__PURE__ */ CR.createElement(
              "span",
              null,
              "Spent ",
              cpRs(st.spent),
            ),
            /* @__PURE__ */ CR.createElement(
              "span",
              null,
              "Remaining ",
              st.remaining < 0
                ? "\u2212" + cpRs(-st.remaining)
                : cpRs(st.remaining),
            ),
            /* @__PURE__ */ CR.createElement(
              "b",
              null,
              Math.round(st.pct),
              "%",
            ),
          ),
          /* @__PURE__ */ CR.createElement(
            "div",
            {
              className: "cp-alert " + st.alerts[0].tone,
              style: { marginTop: 8 },
            },
            st.alerts[0].text,
          ),
        )
      : /* @__PURE__ */ CR.createElement(
          "button",
          { className: "cardp cp-bsum", onClick: () => cpGo("budget") },
          /* @__PURE__ */ CR.createElement(
            "div",
            { className: "b" },
            "Set your food budget",
          ),
          /* @__PURE__ */ CR.createElement(
            "div",
            { className: "small muted" },
            "Weekly or monthly, any amount you choose. Every order is tracked automatically.",
          ),
          /* @__PURE__ */ CR.createElement(
            "span",
            { className: "btn sm", style: { marginTop: 8 } },
            "Set budget ",
            "\u203A",
          ),
        ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "cp-quick" },
      /* @__PURE__ */ CR.createElement(
        "button",
        { onClick: () => cpTab("student") },
        /* @__PURE__ */ CR.createElement("span", null, "\u{1F392}"),
        /* @__PURE__ */ CR.createElement("b", null, "IITB Student"),
        /* @__PURE__ */ CR.createElement("small", null, "Cheap meals"),
      ),
      /* @__PURE__ */ CR.createElement(
        "button",
        { onClick: () => cpGo("dabbaList") },
        /* @__PURE__ */ CR.createElement("span", null, "\u{1F962}"),
        /* @__PURE__ */ CR.createElement("b", null, "Dabba plans"),
        /* @__PURE__ */ CR.createElement("small", null, "Daily tiffin"),
      ),
      /* @__PURE__ */ CR.createElement(
        "button",
        { onClick: () => cpGo("orders") },
        /* @__PURE__ */ CR.createElement("span", null, "\u{1F9FE}"),
        /* @__PURE__ */ CR.createElement("b", null, "My orders"),
        /* @__PURE__ */ CR.createElement("small", null, c.orders.length),
      ),
    ),
    /* @__PURE__ */ CR.createElement(CPMealRow, {
      title: "Affordable meals available today",
      sub: "From kitchens open at the demo time (" + CP_NOW_TXT(sf(k())) + ")",
      entries: today,
      onOpen: setSheet,
    }),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "cp-sec" },
      /* @__PURE__ */ CR.createElement(
        "div",
        null,
        /* @__PURE__ */ CR.createElement(
          "div",
          { className: "cp-sec-t" },
          "Daily tiffin options",
        ),
        /* @__PURE__ */ CR.createElement(
          "div",
          { className: "xs muted" },
          "Lunch and dinner delivered to your hostel",
        ),
      ),
      /* @__PURE__ */ CR.createElement(
        "button",
        { className: "cp-more", onClick: () => cpGo("dabbaList") },
        "See all ",
        "\u203A",
      ),
    ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "hscroll cp-hs" },
      CP_DABBA.map((p) =>
        /* @__PURE__ */ CR.createElement(
          "div",
          { key: p.id, style: { width: 280, flex: "none" } },
          /* @__PURE__ */ CR.createElement(CPDabbaCard, { p, compact: true }),
        ),
      ),
    ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "cp-sec" },
      /* @__PURE__ */ CR.createElement(
        "div",
        null,
        /* @__PURE__ */ CR.createElement(
          "div",
          { className: "cp-sec-t" },
          "Monthly subscriptions",
        ),
      ),
      /* @__PURE__ */ CR.createElement(
        "button",
        { className: "cp-more", onClick: () => cpGo("subs") },
        "Manage ",
        "\u203A",
      ),
    ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { style: { margin: "0 14px" } },
      active.length
        ? active
            .slice(0, 3)
            .map((s) =>
              /* @__PURE__ */ CR.createElement(
                "div",
                { key: s.id, className: "cardp", style: { marginBottom: 8 } },
                /* @__PURE__ */ CR.createElement(
                  "div",
                  { className: "between" },
                  /* @__PURE__ */ CR.createElement("b", null, s.name),
                  /* @__PURE__ */ CR.createElement(
                    "span",
                    { className: "pill cp-pg" },
                    "active",
                  ),
                ),
                /* @__PURE__ */ CR.createElement(
                  "div",
                  { className: "xs muted" },
                  s.meal === "both" ? "Lunch + Dinner" : s.meal,
                  " ",
                  "\u2022",
                  " ",
                  s.dur,
                  " ",
                  "\u2022",
                  " from ",
                  s.start,
                ),
              ),
            )
        : /* @__PURE__ */ CR.createElement(
            "div",
            { className: "cardp small muted" },
            "No active plan. A monthly tiffin often costs less per meal than ordering daily.",
            /* @__PURE__ */ CR.createElement("br", null),
            /* @__PURE__ */ CR.createElement(
              "button",
              {
                className: "btn sm",
                style: { marginTop: 8 },
                onClick: () => cpGo("dabbaList"),
              },
              "Find a tiffin plan",
            ),
          ),
    ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "cp-sec" },
      /* @__PURE__ */ CR.createElement(
        "div",
        null,
        /* @__PURE__ */ CR.createElement(
          "div",
          { className: "cp-sec-t" },
          "Recent expenses",
        ),
      ),
      /* @__PURE__ */ CR.createElement(
        "button",
        { className: "cp-more", onClick: () => cpGo("budget") },
        "View all ",
        "\u203A",
      ),
    ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "cardp", style: { margin: "0 14px", padding: "4px 12px" } },
      c.expenses
        .slice(0, 4)
        .map((e) =>
          /* @__PURE__ */ CR.createElement(CPExpRow, { key: e.id, e }),
        ),
      !c.expenses.length
        ? /* @__PURE__ */ CR.createElement(
            "div",
            { className: "small muted", style: { padding: 10 } },
            "Nothing yet. Orders show up here automatically.",
          )
        : null,
    ),
    /* @__PURE__ */ CR.createElement(CPMealRow, {
      title: "Recommended within your budget",
      sub: st
        ? "About " +
          cpRs(cap) +
          " per meal fits your remaining " +
          cpRs(Math.max(0, st.remaining))
        : "Set a budget to personalise this",
      entries: fit,
      onOpen: setSheet,
    }),
    /* @__PURE__ */ CR.createElement("div", { style: { height: 14 } }),
    /* @__PURE__ */ CR.createElement(CPCartBar, { student: true }),
    sheet
      ? /* @__PURE__ */ CR.createElement(CPMealSheet, {
          o: sheet.o,
          i: sheet.i,
          onClose: () => setSheet(null),
          student: true,
        })
      : null,
  );
}
function CampusRouter() {
  const c = useCP((c2) => ({
    tab: c2.tab,
    top: c2.stack[c2.stack.length - 1],
  }));
  useKitchenTicker();
  const { tab, top } = c;
  const stu = tab !== "food";
  const p = top.p || {};
  const E =
    {
      home:
        tab === "main"
          ? /* @__PURE__ */ CR.createElement(AppHome, null)
          : tab === "insta"
            ? /* @__PURE__ */ CR.createElement(InstaHome, null)
            : tab === "scenes"
              ? /* @__PURE__ */ CR.createElement(ScenesHome, null)
              : tab === "food"
                ? /* @__PURE__ */ CR.createElement(FoodHome, null)
                : tab === "student"
                  ? /* @__PURE__ */ CR.createElement(StudentHome, null)
                  : /* @__PURE__ */ CR.createElement(MessHome, null),
      rest: /* @__PURE__ */ CR.createElement(FoodRestaurant, {
        id: p.id,
        hl: p.hl,
        student: stu,
      }),
      cart: /* @__PURE__ */ CR.createElement(FoodCart, { student: stu }),
      track: /* @__PURE__ */ CR.createElement(FoodTrack, {
        id: p.id,
        student: stu,
      }),
      orders: /* @__PURE__ */ CR.createElement(FoodOrders, { student: stu }),
      slist: /* @__PURE__ */ CR.createElement(StudentList, {
        title: p.title,
        ids: p.ids,
      }),
      dabbaList: /* @__PURE__ */ CR.createElement(DabbaList, null),
      dabba: /* @__PURE__ */ CR.createElement(DabbaDetail, { id: p.id }),
      sub: /* @__PURE__ */ CR.createElement(SubWizard, { id: p.id }),
      subs: /* @__PURE__ */ CR.createElement(SubsList, { fresh: p.fresh }),
      budget: /* @__PURE__ */ CR.createElement(BudgetScreen, null),
    }[top.n] || /* @__PURE__ */ CR.createElement(FoodHome, null);
  return /* @__PURE__ */ CR.createElement(
    "div",
    { key: tab + top.n + (p.id || ""), className: "cp-fade" },
    E,
  );
}
function CPNavGate() {
  const g = A((s) => ({
    screen: s.screen,
    tab: cpS(s).tab,
    depth: cpS(s).stack.length,
  }));
  useE(() => {
    if (!window.__cpBoot) {
      window.__cpBoot = 1;
      cpTab("main");
    }
  }, []);
  const show = g.screen === "home" || (g.screen === "campus" && g.depth === 1);
  if (!show) return null;
  const cur =
    g.screen === "home"
      ? "dine"
      : g.tab === "student" || g.tab === "mess"
        ? "main"
        : g.tab;
  const T = [
    ["main", "\u{1F3E0}", "Home"],
    ["food", "\u{1F6F5}", "Food"],
    ["insta", "\u{1F6D2}", "Instamart"],
    ["dine", "\u{1F37D}\uFE0F", "Dineout"],
    ["scenes", "\u{1F3AD}", "Scenes"],
  ];
  return /* @__PURE__ */ CR.createElement(
    "nav",
    { className: "cp-nav", "aria-label": "Main navigation" },
    T.map(([id, e, l]) =>
      /* @__PURE__ */ CR.createElement(
        "button",
        {
          key: id,
          className: cur === id ? "on" : "",
          onClick: () => cpTab(id),
          "aria-current": cur === id ? "page" : void 0,
        },
        /* @__PURE__ */ CR.createElement("span", null, e),
        l,
      ),
    ),
  );
}
const CP_SERVICES = [
  {
    id: "food",
    name: "Food",
    sub: "Order from campus kitchens & restaurants",
    e: "\u{1F35C}",
    c1: "#fc8019",
    c2: "#f5a000",
  },
  {
    id: "insta",
    name: "Instamart",
    sub: "Groceries & hostel essentials in minutes",
    e: "\u{1F6D2}",
    c1: "#7a2bd1",
    c2: "#a259e6",
  },
  {
    id: "dine",
    name: "Dineout",
    sub: "Book tables, plan together, split bills",
    e: "\u{1F37D}\uFE0F",
    c1: "#3b2a7a",
    c2: "#6a4bd0",
  },
  {
    id: "scenes",
    name: "Scenes",
    sub: "Events, experiences & things to do",
    e: "\u{1F3AD}",
    c1: "#d6336c",
    c2: "#ff7a9c",
  },
];
function AppHome() {
  const [q, setQ] = useS("");
  const go = (id) => cpTab(id);
  const submit = (e) => {
    e && e.preventDefault && e.preventDefault();
    const t = q.trim();
    if (!t) return;
    cpSet((x) => ({
      ...x,
      ff: {
        ...(x.ff || { cat: null, label: "", f: CP_FF0() }),
        q: t,
        label: "",
      },
    }));
    cpTab("food");
  };
  return /* @__PURE__ */ CR.createElement(
    "div",
    { className: "screen cp-screen cp-apphome", style: { paddingBottom: 96 } },
    /* @__PURE__ */ CR.createElement(
      "form",
      { onSubmit: submit },
      /* @__PURE__ */ CR.createElement(CPHead, {
        q,
        setQ,
        placeholder: 'Search "biryani", "milk", "comedy night"\u2026',
        theme: "",
        hideVeg: true,
      }),
    ),
    q.trim()
      ? /* @__PURE__ */ CR.createElement(
          "div",
          { className: "pad", style: { paddingTop: 0 } },
          /* @__PURE__ */ CR.createElement(
            "button",
            { className: "btn block sm", onClick: submit },
            "Search ",
            "\u201C",
            q.trim(),
            "\u201D",
            " in Food",
          ),
        )
      : null,
    /* @__PURE__ */ CR.createElement(
      "div",
      {
        className: "cp-svc-grid",
        role: "list",
        "aria-label": "Swiggy services",
      },
      CP_SERVICES.map((s) =>
        /* @__PURE__ */ CR.createElement(
          "button",
          {
            key: s.id,
            role: "listitem",
            className: "cp-svc",
            style: {
              background: "linear-gradient(140deg," + s.c1 + "," + s.c2 + ")",
            },
            onClick: () => go(s.id),
            "aria-label": "Open " + s.name,
          },
          /* @__PURE__ */ CR.createElement(
            "span",
            { className: "cp-svc-e" },
            s.e,
          ),
          /* @__PURE__ */ CR.createElement(
            "span",
            { className: "cp-svc-n" },
            s.name,
          ),
          /* @__PURE__ */ CR.createElement(
            "span",
            { className: "cp-svc-s" },
            s.sub,
          ),
          /* @__PURE__ */ CR.createElement(
            "span",
            { className: "cp-svc-go" },
            "\u203A",
          ),
        ),
      ),
    ),
    /* @__PURE__ */ CR.createElement(
      "button",
      { className: "cp-iitb", onClick: () => cpTab("student") },
      /* @__PURE__ */ CR.createElement(
        "div",
        null,
        /* @__PURE__ */ CR.createElement(
          "div",
          { className: "cp-iitb-k" },
          "IITB STUDENT",
        ),
        /* @__PURE__ */ CR.createElement(
          "div",
          { className: "cp-iitb-t" },
          "Meals from ",
          "\u20B9",
          "40, dabba plans and a food budget that is yours.",
        ),
        /* @__PURE__ */ CR.createElement(
          "span",
          { className: "cp-iitb-go" },
          "Enter campus mode ",
          "\u203A",
        ),
      ),
      /* @__PURE__ */ CR.createElement(
        "span",
        { className: "cp-iitb-e" },
        "\u{1F35B}",
      ),
    ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "cp-sec" },
      /* @__PURE__ */ CR.createElement(
        "div",
        { className: "cp-sec-t" },
        "Quick picks for you",
      ),
    ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "hscroll pad-x cp-quick" },
      /* @__PURE__ */ CR.createElement(
        "button",
        { onClick: () => cpTab("mess") },
        /* @__PURE__ */ CR.createElement("span", null, "\u{1F4B0}"),
        /* @__PURE__ */ CR.createElement("b", null, "Mess Opt-Out"),
        /* @__PURE__ */ CR.createElement("i", null, "Your food, your budget"),
      ),
      /* @__PURE__ */ CR.createElement(
        "button",
        { onClick: () => cpTab("food") },
        /* @__PURE__ */ CR.createElement("span", null, "\u{1F35B}"),
        /* @__PURE__ */ CR.createElement(
          "b",
          null,
          "Meals under ",
          "\u20B9",
          "250",
        ),
        /* @__PURE__ */ CR.createElement("i", null, "Food"),
      ),
      /* @__PURE__ */ CR.createElement(
        "button",
        { onClick: () => j.go("late") },
        /* @__PURE__ */ CR.createElement("span", null, "\u{1F319}"),
        /* @__PURE__ */ CR.createElement("b", null, "Late-night dining"),
        /* @__PURE__ */ CR.createElement("i", null, "Dineout"),
      ),
      /* @__PURE__ */ CR.createElement(
        "button",
        { onClick: () => cpTab("insta") },
        /* @__PURE__ */ CR.createElement("span", null, "\u{1F95B}"),
        /* @__PURE__ */ CR.createElement("b", null, "Milk & bread, 10 min"),
        /* @__PURE__ */ CR.createElement("i", null, "Instamart"),
      ),
      /* @__PURE__ */ CR.createElement(
        "button",
        { onClick: () => cpTab("scenes") },
        /* @__PURE__ */ CR.createElement("span", null, "\u{1F3B5}"),
        /* @__PURE__ */ CR.createElement("b", null, "This weekend"),
        /* @__PURE__ */ CR.createElement("i", null, "Scenes"),
      ),
    ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "cp-note" },
      "Prototype for the Swiggy ",
      "\u201C",
      "Food for Thought",
      "\u201D",
      " challenge ",
      "\u2022",
      " all restaurants, offers, prices and events are fictional demo data.",
    ),
  );
}
const CP_ICATS = [
  ["fruit", "\u{1F34E}", "Fruits & Veg"],
  ["dairy", "\u{1F95B}", "Dairy & Eggs"],
  ["snack", "\u{1F36B}", "Snacks"],
  ["bev", "\u{1F964}", "Beverages"],
  ["inst", "\u{1F35C}", "Instant Food"],
  ["bread", "\u{1F35E}", "Bread & Breakfast"],
  ["hostel", "\u{1F4DA}", "Hostel Essentials"],
  ["care", "\u{1F9F4}", "Personal Care"],
];
const CP_IPROD = [
  ["i1", "Bananas", "6 pcs", 42, 48, "fruit", "\u{1F34C}"],
  ["i2", "Tomatoes", "500 g", 29, 35, "fruit", "\u{1F345}"],
  ["i3", "Onions", "1 kg", 39, 46, "fruit", "\u{1F9C5}"],
  ["i4", "Apples (Shimla)", "4 pcs", 119, 140, "fruit", "\u{1F34E}"],
  ["i5", "Full Cream Milk", "500 ml", 33, 33, "dairy", "\u{1F95B}"],
  ["i6", "Farm Eggs", "6 pcs", 54, 60, "dairy", "\u{1F95A}"],
  ["i7", "Fresh Paneer", "200 g", 84, 95, "dairy", "\u{1F9C0}"],
  ["i8", "Thick Curd", "400 g", 45, 50, "dairy", "\u{1F95B}"],
  ["i9", "Masala Chips", "90 g", 20, 20, "snack", "\u{1F35F}"],
  ["i10", "Dark Chocolate", "50 g", 75, 90, "snack", "\u{1F36B}"],
  ["i11", "Roasted Makhana", "60 g", 79, 99, "snack", "\u{1F37F}"],
  ["i12", "Peanut Chikki", "100 g", 40, 45, "snack", "\u{1F95C}"],
  ["i13", "Cold Coffee Can", "200 ml", 65, 75, "bev", "\u2615"],
  ["i14", "Orange Juice", "1 L", 110, 125, "bev", "\u{1F9C3}"],
  ["i15", "Soda Water", "750 ml", 20, 20, "bev", "\u{1F964}"],
  ["i16", "Electrolyte Drink", "500 ml", 35, 40, "bev", "\u{1F4A7}"],
  ["i17", "Instant Noodles", "4-pack", 56, 64, "inst", "\u{1F35C}"],
  ["i18", "Poha Ready Mix", "200 g", 48, 55, "inst", "\u{1F35B}"],
  ["i19", "Cup Pasta", "70 g", 60, 70, "inst", "\u{1F35D}"],
  ["i20", "Oats Cup", "45 g", 45, 50, "inst", "\u{1F963}"],
  ["i21", "Sandwich Bread", "400 g", 45, 50, "bread", "\u{1F35E}"],
  ["i22", "Peanut Butter", "340 g", 175, 210, "bread", "\u{1F95C}"],
  ["i23", "Corn Flakes", "250 g", 125, 150, "bread", "\u{1F963}"],
  ["i24", "Fruit Jam", "200 g", 95, 110, "bread", "\u{1F353}"],
  ["i25", "Ruled Notebook (pack of 3)", "", 120, 150, "hostel", "\u{1F4D3}"],
  ["i26", "Gel Pens (pack of 5)", "", 50, 60, "hostel", "\u{1F58A}\uFE0F"],
  ["i27", "Extension Board", "4 socket", 349, 449, "hostel", "\u{1F50C}"],
  ["i28", "Laundry Detergent", "500 g", 99, 120, "hostel", "\u{1F9FA}"],
  ["i29", "Face Wash", "100 ml", 129, 150, "care", "\u{1F9F4}"],
  ["i30", "Toothpaste", "150 g", 89, 99, "care", "\u{1FAA5}"],
  ["i31", "Hand Sanitiser", "200 ml", 85, 100, "care", "\u{1F9FC}"],
  ["i32", "Mosquito Repellent", "45 ml", 75, 80, "care", "\u{1F99F}"],
].map(([id, name, unit, price, mrp, cat, e]) => ({
  id,
  name,
  unit,
  price,
  mrp,
  cat,
  e,
}));
function cpInstaTotals(bag) {
  const lines = Object.entries(bag || {})
    .map(([id, qty]) => ({ p: CP_IPROD.find((x) => x.id === id), qty }))
    .filter((l) => l.p && l.qty > 0);
  const items = lines.reduce((s, l) => s + l.p.price * l.qty, 0);
  const mrp = lines.reduce((s, l) => s + l.p.mrp * l.qty, 0);
  const fee = !lines.length ? 0 : items >= 199 ? 0 : 25;
  return {
    lines,
    items,
    saved: mrp - items,
    fee,
    total: items + fee,
    count: lines.reduce((s, l) => s + l.qty, 0),
  };
}
function InstaHome() {
  const c = useCP((c2) => c2);
  const bag = c.insta?.bag || {};
  const [cat, setCat] = useS(null);
  const [q, setQ] = useS("");
  const [sheet, setSheet] = useS(null);
  const t = cpInstaTotals(bag);
  const setQty = (id, n) =>
    cpSet((x) => {
      const b = { ...(x.insta?.bag || {}) };
      if (n <= 0) delete b[id];
      else b[id] = n;
      return { ...x, insta: { ...(x.insta || {}), bag: b } };
    });
  const list = CP_IPROD.filter(
    (p) =>
      (!cat || p.cat === cat) &&
      (!q || p.name.toLowerCase().includes(q.toLowerCase())) &&
      (!c.veg || !/egg/i.test(p.name)),
  );
  const place = () => {
    const ref = "IM-" + (2e3 + Math.floor(Math.random() * 7e3));
    cpSet((x) => ({
      ...x,
      insta: {
        ...(x.insta || {}),
        bag: {},
        orders: [
          { ref, total: t.total, count: t.count, at: cpNow() },
          ...(x.insta?.orders || []),
        ],
      },
      expenses: [
        {
          id: "im" + Date.now().toString(36),
          at: cpNow(),
          place: "Instamart",
          amount: t.total,
          cat: "Groceries",
          status: "Paid (simulated)",
          ref,
        },
        ...x.expenses,
      ],
    }));
    setSheet({ done: { ref, total: t.total, count: t.count } });
  };
  const Add = ({ p }) => {
    const n = bag[p.id] || 0;
    return n
      ? /* @__PURE__ */ CR.createElement(
          "div",
          { className: "cp-step" },
          /* @__PURE__ */ CR.createElement(
            "button",
            {
              onClick: () => setQty(p.id, n - 1),
              "aria-label": "Remove one " + p.name,
            },
            "\u2212",
          ),
          /* @__PURE__ */ CR.createElement("b", null, n),
          /* @__PURE__ */ CR.createElement(
            "button",
            {
              onClick: () => setQty(p.id, n + 1),
              "aria-label": "Add one " + p.name,
            },
            "+",
          ),
        )
      : /* @__PURE__ */ CR.createElement(
          "button",
          { className: "cp-add", onClick: () => setQty(p.id, 1) },
          "ADD",
        );
  };
  return /* @__PURE__ */ CR.createElement(
    "div",
    { className: "screen cp-screen cp-insta", style: { paddingBottom: 150 } },
    /* @__PURE__ */ CR.createElement(CPHead, {
      q,
      setQ,
      placeholder: 'Search "milk", "noodles", "notebook"\u2026',
      theme: "insta",
    }),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "cp-insta-hero" },
      /* @__PURE__ */ CR.createElement(
        "div",
        null,
        /* @__PURE__ */ CR.createElement(
          "div",
          { className: "cp-insta-k" },
          "INSTAMART",
        ),
        /* @__PURE__ */ CR.createElement(
          "div",
          { className: "cp-insta-t" },
          "Delivery in ~10 mins to ",
          c.addr.name,
        ),
        /* @__PURE__ */ CR.createElement(
          "div",
          { className: "small", style: { opacity: 0.9 } },
          "Free delivery above ",
          "\u20B9",
          "199 ",
          "\u2022",
          " simulated demo",
        ),
      ),
      /* @__PURE__ */ CR.createElement("span", null, "\u26A1"),
    ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "hscroll pad-x cp-ioffers" },
      [
        ["Fresh & Healthy", "Up to 25% off fruits & dairy", "#16a34a", "fruit"],
        ["Midnight Munchies", "Snacks from \u20B920", "#7c3aed", "snack"],
        [
          "Hostel Essentials",
          "Stationery & laundry deals",
          "#0ea5e9",
          "hostel",
        ],
        ["Quick Breakfast", "Poha, oats, bread & more", "#f59e0b", "bread"],
      ].map(([t2, s, col, k2]) =>
        /* @__PURE__ */ CR.createElement(
          "button",
          { key: t2, style: { background: col }, onClick: () => setCat(k2) },
          /* @__PURE__ */ CR.createElement("b", null, t2),
          /* @__PURE__ */ CR.createElement("span", null, s),
        ),
      ),
    ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "cp-sec" },
      /* @__PURE__ */ CR.createElement(
        "div",
        { className: "cp-sec-t" },
        "Shop by category",
      ),
    ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "cp-icats" },
      CP_ICATS.map(([id, e, l]) =>
        /* @__PURE__ */ CR.createElement(
          "button",
          {
            key: id,
            className: cat === id ? "on" : "",
            onClick: () => setCat(cat === id ? null : id),
            "aria-pressed": cat === id,
          },
          /* @__PURE__ */ CR.createElement("span", null, e),
          l,
        ),
      ),
    ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "cp-sec" },
      /* @__PURE__ */ CR.createElement(
        "div",
        { className: "cp-sec-t" },
        cat
          ? CP_ICATS.find((x) => x[0] === cat)[2]
          : q
            ? "Results"
            : "Popular right now",
      ),
      cat || q
        ? /* @__PURE__ */ CR.createElement(
            "button",
            {
              className: "cp-link",
              onClick: () => {
                setCat(null);
                setQ("");
              },
            },
            "Clear",
          )
        : null,
    ),
    !list.length
      ? /* @__PURE__ */ CR.createElement(CPEmpty, {
          emoji: "\u{1F6D2}",
          t: "Nothing found",
          s: "Try a different search or category.",
        })
      : null,
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "cp-igrid" },
      list
        .slice(0, cat || q ? 40 : 12)
        .map((p) =>
          /* @__PURE__ */ CR.createElement(
            "div",
            { key: p.id, className: "cp-iprod" },
            /* @__PURE__ */ CR.createElement(
              "div",
              { className: "cp-iprod-e" },
              p.e,
            ),
            /* @__PURE__ */ CR.createElement(
              "div",
              { className: "cp-iprod-n" },
              p.name,
            ),
            /* @__PURE__ */ CR.createElement(
              "div",
              { className: "xs muted" },
              p.unit || "\xA0",
            ),
            /* @__PURE__ */ CR.createElement(
              "div",
              { className: "between", style: { marginTop: 6 } },
              /* @__PURE__ */ CR.createElement(
                "div",
                null,
                /* @__PURE__ */ CR.createElement("b", null, cpRs(p.price)),
                p.mrp > p.price
                  ? /* @__PURE__ */ CR.createElement(
                      "s",
                      { className: "xs muted", style: { marginLeft: 4 } },
                      cpRs(p.mrp),
                    )
                  : null,
              ),
              /* @__PURE__ */ CR.createElement(Add, { p }),
            ),
          ),
        ),
    ),
    t.count
      ? /* @__PURE__ */ CR.createElement(
          "button",
          { className: "cp-bagbar", onClick: () => setSheet("bag") },
          /* @__PURE__ */ CR.createElement(
            "span",
            null,
            t.count,
            " item",
            t.count > 1 ? "s" : "",
            " ",
            "\u2022",
            " ",
            cpRs(t.items),
          ),
          /* @__PURE__ */ CR.createElement("b", null, "View bag ", "\u203A"),
        )
      : null,
    sheet === "bag"
      ? /* @__PURE__ */ CR.createElement(
          CPSheet,
          {
            title: "Your Instamart bag",
            onClose: () => setSheet(null),
            tall: true,
            foot: /* @__PURE__ */ CR.createElement(
              "button",
              { className: "btn block", onClick: place, disabled: !t.count },
              "Place order ",
              "\u2022",
              " ",
              cpRs(t.total),
              " (demo)",
            ),
          },
          !t.lines.length
            ? /* @__PURE__ */ CR.createElement(CPEmpty, {
                emoji: "\u{1F6D2}",
                t: "Your bag is empty",
                s: "Add something from the shelves.",
              })
            : t.lines.map((l) =>
                /* @__PURE__ */ CR.createElement(
                  "div",
                  { key: l.p.id, className: "between cp-bagrow" },
                  /* @__PURE__ */ CR.createElement(
                    "div",
                    null,
                    /* @__PURE__ */ CR.createElement("b", null, l.p.name),
                    /* @__PURE__ */ CR.createElement(
                      "div",
                      { className: "xs muted" },
                      l.p.unit,
                    ),
                  ),
                  /* @__PURE__ */ CR.createElement(
                    "div",
                    { className: "row", style: { gap: 10 } },
                    /* @__PURE__ */ CR.createElement(Add, { p: l.p }),
                    /* @__PURE__ */ CR.createElement(
                      "b",
                      { style: { minWidth: 48, textAlign: "right" } },
                      cpRs(l.p.price * l.qty),
                    ),
                  ),
                ),
              ),
          /* @__PURE__ */ CR.createElement(
            "div",
            { className: "cp-bill" },
            /* @__PURE__ */ CR.createElement(
              "div",
              { className: "between" },
              /* @__PURE__ */ CR.createElement("span", null, "Item total"),
              /* @__PURE__ */ CR.createElement("span", null, cpRs(t.items)),
            ),
            /* @__PURE__ */ CR.createElement(
              "div",
              { className: "between" },
              /* @__PURE__ */ CR.createElement("span", null, "Delivery"),
              /* @__PURE__ */ CR.createElement(
                "span",
                null,
                t.fee ? cpRs(t.fee) : "FREE",
              ),
            ),
            t.saved > 0
              ? /* @__PURE__ */ CR.createElement(
                  "div",
                  { className: "between", style: { color: "var(--green)" } },
                  /* @__PURE__ */ CR.createElement("span", null, "You save"),
                  /* @__PURE__ */ CR.createElement("span", null, cpRs(t.saved)),
                )
              : null,
            /* @__PURE__ */ CR.createElement(
              "div",
              { className: "between b" },
              /* @__PURE__ */ CR.createElement("span", null, "To pay"),
              /* @__PURE__ */ CR.createElement("span", null, cpRs(t.total)),
            ),
          ),
          /* @__PURE__ */ CR.createElement(
            "div",
            { className: "xs muted" },
            "Payment is simulated. The amount is added to your food budget under Groceries.",
          ),
        )
      : null,
    sheet && sheet.done
      ? /* @__PURE__ */ CR.createElement(
          CPSheet,
          {
            title: "Order placed",
            onClose: () => setSheet(null),
            foot: /* @__PURE__ */ CR.createElement(
              "button",
              { className: "btn block", onClick: () => setSheet(null) },
              "Continue shopping",
            ),
          },
          /* @__PURE__ */ CR.createElement(
            "div",
            { style: { textAlign: "center", padding: 10 } },
            /* @__PURE__ */ CR.createElement(
              "div",
              { style: { fontSize: 44 } },
              "\u2705",
            ),
            /* @__PURE__ */ CR.createElement(
              "div",
              { className: "b", style: { fontSize: 17 } },
              "Arriving in about 10 minutes",
            ),
            /* @__PURE__ */ CR.createElement(
              "div",
              { className: "small muted" },
              sheet.done.count,
              " items ",
              "\u2022",
              " ",
              cpRs(sheet.done.total),
              " ",
              "\u2022",
              " ",
              sheet.done.ref,
            ),
            /* @__PURE__ */ CR.createElement(
              "div",
              { className: "xs muted", style: { marginTop: 6 } },
              "Demo order ",
              "\u2022",
              " nothing was charged or delivered.",
            ),
          ),
        )
      : null,
  );
}
const CP_SCENE_TYPES = [
  "All",
  "Music",
  "Comedy",
  "Sports",
  "Workshops",
  "Food Fests",
  "Campus",
];
const CP_SCENES = [
  {
    id: "s1",
    t: "Indie Night at the Amphitheatre",
    type: "Music",
    place: "Open Air Theatre, IIT Bombay",
    d: 0,
    time: "7:30 PM",
    price: 299,
    e: "\u{1F3B8}",
    tag: "Filling fast",
    desc: "Three student bands, one stage under the stars. Bring a jacket.",
  },
  {
    id: "s2",
    t: "Stand-up: Laughs After Lectures",
    type: "Comedy",
    place: "Convocation Hall",
    d: 1,
    time: "8:00 PM",
    price: 249,
    e: "\u{1F3A4}",
    tag: "Student special",
    desc: "An open-mic evening of campus humour and two guest comics.",
  },
  {
    id: "s3",
    t: "Powai Lake Sunrise Run (5K)",
    type: "Sports",
    place: "Powai Lake Promenade",
    d: 2,
    time: "6:00 AM",
    price: 0,
    e: "\u{1F3C3}",
    tag: "Free",
    desc: "A relaxed 5K with chai and breakfast at the finish.",
  },
  {
    id: "s4",
    t: "Pottery & Chai Workshop",
    type: "Workshops",
    place: "The Studio, Hiranandani",
    d: 2,
    time: "4:00 PM",
    price: 899,
    e: "\u{1F3FA}",
    tag: "Small batch",
    desc: "Make a cup on the wheel, glaze it, sip chai from someone else\u2019s.",
  },
  {
    id: "s5",
    t: "Street Food Carnival",
    type: "Food Fests",
    place: "Powai Plaza Grounds",
    d: 3,
    time: "5:00 PM",
    price: 99,
    e: "\u{1F962}",
    tag: "Weekend pick",
    desc: "30 stalls, live music and a dessert alley. Entry covers one tasting token.",
  },
  {
    id: "s6",
    t: "Inter-Hostel Football Finals",
    type: "Campus",
    place: "Main Ground, IIT Bombay",
    d: 3,
    time: "4:30 PM",
    price: 0,
    e: "\u26BD",
    tag: "Free",
    desc: "Hostel 4 vs Hostel 9. Come shout.",
  },
  {
    id: "s7",
    t: "Photography Walk: Old Powai",
    type: "Workshops",
    place: "Meeting at Main Gate",
    d: 4,
    time: "5:30 PM",
    price: 399,
    e: "\u{1F4F7}",
    tag: "Golden hour",
    desc: "A guided golden-hour walk with a working photographer.",
  },
  {
    id: "s8",
    t: "Acoustic Sunday Brunch",
    type: "Music",
    place: "Skyline Rooftop Lounge",
    d: 4,
    time: "11:30 AM",
    price: 599,
    e: "\u{1F3B7}",
    tag: "Includes brunch",
    desc: "Live acoustic set with a three-course brunch.",
  },
  {
    id: "s9",
    t: "Board Games & Biryani Night",
    type: "Campus",
    place: "Student Activity Centre",
    d: 1,
    time: "9:00 PM",
    price: 149,
    e: "\u{1F3B2}",
    tag: "Late night",
    desc: "Bring your group, we bring the games and the dum biryani.",
  },
  {
    id: "s10",
    t: "Beginner Salsa Social",
    type: "Workshops",
    place: "Dance Studio, Powai",
    d: 5,
    time: "7:00 PM",
    price: 349,
    e: "\u{1F483}",
    tag: "No partner needed",
    desc: "One-hour lesson followed by a social dance floor.",
  },
];
const cpDayLabel = (off) => {
  const d = new Date(sf(k()));
  d.setDate(d.getDate() + off);
  return off === 0
    ? "Today"
    : off === 1
      ? "Tomorrow"
      : d.toLocaleDateString("en-IN", {
          weekday: "short",
          day: "numeric",
          month: "short",
        });
};
function cpAfterTime(ev) {
  const m = /(\d+):(\d+)\s*(AM|PM)/i.exec(ev.time || "");
  if (!m) return "9:30 PM";
  let t = ((+m[1] % 12) + (m[3].toUpperCase() === "PM" ? 12 : 0)) * 60 + +m[2] + 120;
  t = Math.ceil(t / 15) * 15;
  const h = Math.floor(t / 60) % 24, mm = t % 60;
  return ((h + 11) % 12) + 1 + ":" + String(mm).padStart(2, "0") + (h >= 12 ? " PM" : " AM");
}
function cpDinnerAfter(ev, n) {
  bg("Dinner for " + Math.max(2, n) + " after " + ev.t + " — we can reach by " + cpAfterTime(ev) + ", near IIT Bombay, around ₹500 each");
}
function ScenesHome() {
  cf();
  const c = useCP((c2) => c2);
  const tickets = c.scenes?.tickets || [];
  const [type, setType] = useS("All");
  const [q, setQ] = useS("");
  const [free, setFree] = useS(false);
  const [mine, setMine] = useS(false);
  const [ev, setEv] = useS(null);
  const [n, setN] = useS(1);
  const [done, setDone] = useS(null);
  const list = CP_SCENES.filter(
    (x) =>
      (type === "All" || x.type === type) &&
      (!q ||
        (x.t + x.place + x.type).toLowerCase().includes(q.toLowerCase())) &&
      (!free || x.price === 0),
  );
  const book = () => {
    const total = ev.price * n;
    const ref = "SC-" + (3e3 + Math.floor(Math.random() * 6e3));
    const tk = {
      ref,
      id: ev.id,
      t: ev.t,
      d: ev.d,
      time: ev.time,
      place: ev.place,
      n,
      total,
      at: cpNow(),
    };
    cpSet((x) => ({
      ...x,
      scenes: {
        ...(x.scenes || {}),
        tickets: [tk, ...(x.scenes?.tickets || [])],
      },
      expenses: total
        ? [
            {
              id: "sc" + Date.now().toString(36),
              at: cpNow(),
              place: "Scenes: " + ev.t,
              amount: total,
              cat: "Entertainment",
              status: "Paid (simulated)",
              ref,
            },
            ...x.expenses,
          ]
        : x.expenses,
    }));
    setDone(tk);
    setEv(null);
    setN(1);
  };
  return /* @__PURE__ */ CR.createElement(
    "div",
    { className: "screen cp-screen cp-scenes", style: { paddingBottom: 96 } },
    /* @__PURE__ */ CR.createElement(CPHead, {
      q,
      setQ,
      placeholder: "Search events, venues, artists\u2026",
      theme: "scenes",
      hideVeg: true,
    }),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "cp-scene-hero" },
      /* @__PURE__ */ CR.createElement(
        "div",
        null,
        /* @__PURE__ */ CR.createElement(
          "div",
          { className: "cp-insta-k" },
          "SCENES",
        ),
        /* @__PURE__ */ CR.createElement(
          "div",
          { className: "cp-insta-t" },
          "Things to do around IIT Bombay & Powai",
        ),
        /* @__PURE__ */ CR.createElement(
          "div",
          { className: "small", style: { opacity: 0.9 } },
          "Demo events ",
          "\u2022",
          " tickets are simulated",
        ),
      ),
      /* @__PURE__ */ CR.createElement("span", null, "\u{1F3AD}"),
    ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "hscroll cp-filterbar" },
      CP_SCENE_TYPES.map((t2) =>
        /* @__PURE__ */ CR.createElement(
          "button",
          {
            key: t2,
            className: "chip " + (!mine && type === t2 ? "on" : ""),
            onClick: () => {
              setMine(false);
              setType(t2);
            },
          },
          t2,
        ),
      ),
      /* @__PURE__ */ CR.createElement(
        "button",
        {
          className: "chip " + (free ? "on" : ""),
          onClick: () => setFree(!free),
        },
        "Free only",
      ),
      /* @__PURE__ */ CR.createElement(
        "button",
        {
          className: "chip " + (mine ? "on" : ""),
          onClick: () => setMine(!mine),
        },
        "My tickets",
        tickets.length ? " \u2022 " + tickets.length : "",
      ),
    ),
    mine
      ? tickets.length
        ? tickets.map((tk) =>
            /* @__PURE__ */ CR.createElement(
              "div",
              { key: tk.ref, className: "cardp cp-ticket" },
              /* @__PURE__ */ CR.createElement(
                "div",
                { className: "between" },
                /* @__PURE__ */ CR.createElement("b", null, tk.t),
                /* @__PURE__ */ CR.createElement(
                  "span",
                  {
                    className: "pill",
                    style: { background: "#e7f7ee", color: "#157347" },
                  },
                  "Confirmed (demo)",
                ),
              ),
              /* @__PURE__ */ CR.createElement(
                "div",
                { className: "small muted" },
                cpDayLabel(tk.d),
                " ",
                "\u2022",
                " ",
                tk.time,
                " ",
                "\u2022",
                " ",
                tk.place,
              ),
              /* @__PURE__ */ CR.createElement(
                "div",
                { className: "between", style: { marginTop: 6 } },
                /* @__PURE__ */ CR.createElement(
                  "span",
                  { className: "small" },
                  tk.n,
                  " ticket",
                  tk.n > 1 ? "s" : "",
                  " ",
                  "\u2022",
                  " ",
                  tk.total ? cpRs(tk.total) : "Free",
                ),
                /* @__PURE__ */ CR.createElement(
                  "span",
                  { className: "cp-ref" },
                  tk.ref,
                ),
              ),
            ),
          )
        : /* @__PURE__ */ CR.createElement(CPEmpty, {
            emoji: "\u{1F39F}\uFE0F",
            t: "No tickets yet",
            s: "Book an event and it will show up here.",
          })
      : /* @__PURE__ */ CR.createElement(
          CR.Fragment,
          null,
          !list.length
            ? /* @__PURE__ */ CR.createElement(CPEmpty, {
                emoji: "\u{1F3AD}",
                t: "No events match",
                s: "Try another category or clear the search.",
              })
            : null,
          list.map((x) =>
            /* @__PURE__ */ CR.createElement(
              "button",
              {
                key: x.id,
                className: "cp-event",
                onClick: () => {
                  setEv(x);
                  setN(1);
                },
              },
              /* @__PURE__ */ CR.createElement(
                "span",
                { className: "cp-event-e" },
                x.e,
              ),
              /* @__PURE__ */ CR.createElement(
                "div",
                { style: { minWidth: 0, flex: 1 } },
                /* @__PURE__ */ CR.createElement(
                  "div",
                  { className: "cp-event-tag" },
                  x.tag,
                ),
                /* @__PURE__ */ CR.createElement(
                  "div",
                  { className: "b" },
                  x.t,
                ),
                /* @__PURE__ */ CR.createElement(
                  "div",
                  { className: "small muted" },
                  cpDayLabel(x.d),
                  " ",
                  "\u2022",
                  " ",
                  x.time,
                ),
                /* @__PURE__ */ CR.createElement(
                  "div",
                  { className: "small muted" },
                  x.place,
                ),
              ),
              /* @__PURE__ */ CR.createElement(
                "b",
                { className: "cp-event-p" },
                x.price ? cpRs(x.price) : "Free",
              ),
            ),
          ),
        ),
    ev
      ? /* @__PURE__ */ CR.createElement(
          CPSheet,
          {
            title: ev.t,
            onClose: () => setEv(null),
            foot: /* @__PURE__ */ CR.createElement(
              "button",
              { className: "btn block", onClick: book },
              ev.price
                ? "Book " +
                    n +
                    " ticket" +
                    (n > 1 ? "s" : "") +
                    " \u2022 " +
                    cpRs(ev.price * n) +
                    " (demo)"
                : "Reserve " + n + " spot" + (n > 1 ? "s" : "") + " (free)",
            ),
          },
          /* @__PURE__ */ CR.createElement(
            "div",
            { style: { fontSize: 40 } },
            ev.e,
          ),
          /* @__PURE__ */ CR.createElement(
            "div",
            { className: "small muted" },
            cpDayLabel(ev.d),
            " ",
            "\u2022",
            " ",
            ev.time,
            " ",
            "\u2022",
            " ",
            ev.place,
          ),
          /* @__PURE__ */ CR.createElement(
            "p",
            { className: "small", style: { margin: "8px 0" } },
            ev.desc,
          ),
          // v4: Scenes → Dineout. A simple bridge, not a ticketing product.
          /* @__PURE__ */ CR.createElement(
            "div",
            { className: "cp-after" },
            /* @__PURE__ */ CR.createElement("div", { className: "b small" }, "Going with friends? Plan dinner afterwards"),
            /* @__PURE__ */ CR.createElement("div", { className: "xs muted" }, "Swiggy AI finds tables near IIT Bombay for ", n, n > 1 ? " people" : " person", " from about ", cpAfterTime(ev), " (assumes ~2 h events)."),
            /* @__PURE__ */ CR.createElement("button", { className: "btn sm soft", style: { marginTop: 6 }, onClick: () => { setEv(null); cpDinnerAfter(ev, n); } }, "Plan dinner after this event"),
          ),
          /* @__PURE__ */ CR.createElement(
            "div",
            { className: "between" },
            /* @__PURE__ */ CR.createElement("b", null, "Tickets"),
            /* @__PURE__ */ CR.createElement(
              "div",
              { className: "cp-step lg" },
              /* @__PURE__ */ CR.createElement(
                "button",
                {
                  onClick: () => setN(Math.max(1, n - 1)),
                  "aria-label": "Fewer tickets",
                },
                "\u2212",
              ),
              /* @__PURE__ */ CR.createElement("b", null, n),
              /* @__PURE__ */ CR.createElement(
                "button",
                {
                  onClick: () => setN(Math.min(10, n + 1)),
                  "aria-label": "More tickets",
                },
                "+",
              ),
            ),
          ),
          /* @__PURE__ */ CR.createElement(
            "div",
            { className: "xs muted", style: { marginTop: 8 } },
            "Demo only. No real tickets are issued and nothing is charged. Paid events are added to your food budget under Entertainment.",
          ),
        )
      : null,
    done
      ? /* @__PURE__ */ CR.createElement(
          CPSheet,
          {
            title: "You're in!",
            onClose: () => setDone(null),
            foot: /* @__PURE__ */ CR.createElement(
              "button",
              {
                className: "btn block",
                onClick: () => {
                  setDone(null);
                  setMine(true);
                },
              },
              "View my tickets",
            ),
          },
          /* @__PURE__ */ CR.createElement(
            "div",
            { style: { textAlign: "center", padding: 8 } },
            /* @__PURE__ */ CR.createElement(
              "div",
              { style: { fontSize: 44 } },
              "\u{1F389}",
            ),
            /* @__PURE__ */ CR.createElement("div", { className: "b" }, done.t),
            /* @__PURE__ */ CR.createElement(
              "div",
              { className: "small muted" },
              cpDayLabel(done.d),
              " ",
              "\u2022",
              " ",
              done.time,
            ),
            /* @__PURE__ */ CR.createElement(
              "div",
              { className: "cp-ref", style: { marginTop: 8 } },
              done.ref,
            ),
          ),
        )
      : null,
  );
}
function campusExtendData() {
  if (D.__cp) return;
  D.__cp = true;
  for (const r of CP_NEW_DINE) {
    D.push(r.base);
    const tpl =
      CP_DINE_MENUS[r.tpl] || (r.tpl === "Su" ? Su : r.tpl === "wu" ? wu : Cu);
    Tu[r.base.id] = hu(r.base.id, tpl, r.adj, !!r.veg);
  }
  for (const r of D)
    r.cp = CP_DINE_META[r.id] ||
      (CP_NEW_DINE.find((x) => x.base.id === r.id) || {}).meta || {
        h: { open: "11:00", close: r.closesAt },
        moods: [],
        fac: [],
        acc: [],
        inc: [],
        amb: [],
        diet: [],
        offers: [],
        pop: 70,
        women: 4,
      };
}
const cpDmin = (ms) => {
  const d = new Date(ms);
  return d.getHours() * 60 + d.getMinutes();
};
const cpTravel = (r) => Math.round(r.distanceKm * 3.2) + 5;
const cpHrs = (r) => r.cp.h;
function cpStatus(r, min) {
  const h = cpHrs(r);
  const open = cpOpenAt(h, min);
  const fmt = (t) => {
    const [a2, b] = t.split(":").map(Number);
    return (
      (a2 % 12 || 12) +
      (b ? ":" + String(b).padStart(2, "0") : "") +
      (a2 >= 12 && a2 < 24 ? " PM" : " AM")
    );
  };
  if (h.h24) return { open: true, text: "Open 24 hours" };
  return open
    ? { open, text: "Open \u2022 closes " + fmt(h.close) }
    : { open, text: "Closed \u2022 opens " + fmt(h.open) };
}
const cpOffHas = (r, id) =>
  r.cp.offers.includes(id) ||
  (id === "o10" && r.offer.pct >= 10) ||
  (id === "o20" && r.offer.pct >= 20) ||
  (id === "o30" && r.offer.pct >= 30);
const cpLit = (r) => (r.cp.lit != null ? r.cp.lit : r.costForTwo >= 900);
const cpPub = (r) => (r.cp.publicSpot != null ? r.cp.publicSpot : true);
// v4: evidence-based. Badge comes from the feedback model (src/engine/womenPref.ts), not a hardcoded score.
const cpWomenPref = (r) => womenPref(r.id, sf(), r.cp && r.cp.women);
const cpWomenOk = (r) => cpWomenPref(r).badge;
const CP_DF0 = () => ({
  sort: "rel",
  cuisines: [],
  rating: 0,
  cost: [],
  offers: [],
  hours: [],
  dist: 0,
  acc: [],
  inc: [],
  diet: [],
  fac: [],
  amb: [],
  moods: [],
  veg: false,
  late: [],
  women: false,
});
const cpDcount = (f) =>
  (f.sort !== "rel" ? 1 : 0) +
  f.cuisines.length +
  (f.rating ? 1 : 0) +
  f.cost.length +
  f.offers.length +
  f.hours.length +
  (f.dist ? 1 : 0) +
  f.acc.length +
  f.inc.length +
  f.diet.length +
  f.fac.length +
  f.amb.length +
  (f.women ? 1 : 0);
function cpDineFilter(list, d, f, min, veg) {
  const q = (d.q || "").trim().toLowerCase();
  const r = list.filter((x) => {
    if (!x.cp) return false;
    if (f.women && !cpWomenOk(x)) return false;
    if (veg && !x.vegFriendly) return false;
    if (
      q &&
      !(
        x.name.toLowerCase().includes(q) ||
        x.cuisines.some((c) => c.toLowerCase().includes(q)) ||
        x.tags.some((t) => t.toLowerCase().includes(q)) ||
        (Tu[x.id] || []).some((it) => it.name.toLowerCase().includes(q))
      )
    )
      return false;
    if (f.cuisines.length && !f.cuisines.some((c) => x.cuisines.includes(c)))
      return false;
    if (f.rating && x.rating < f.rating) return false;
    if (
      f.cost.length &&
      !f.cost.some(
        (i) =>
          x.costForTwo >= CP_DINE_FILTERS.cost[i][1] &&
          x.costForTwo < CP_DINE_FILTERS.cost[i][2],
      )
    )
      return false;
    if (f.offers.length && !f.offers.some((o) => cpOffHas(x, o))) return false;
    if (f.hours.length) {
      const h = cpHrs(x);
      const [oa] = h.open.split(":").map(Number);
      const late = cpCloseLateH(h);
      const ok = f.hours.every((t) =>
        t === "Open Now"
          ? cpOpenAt(h, min)
          : t === "Opens Early"
            ? h.h24 || oa <= 9
            : t === "Open Till Late"
              ? h.h24 || late > 0 || parseInt(h.close) >= 23
              : h.h24 || late >= 0.5,
      );
      if (!ok) return false;
    }
    if (f.dist && x.distanceKm > f.dist) return false;
    if (f.acc.length && !f.acc.every((a2) => x.cp.acc.includes(a2)))
      return false;
    if (f.inc.length && !f.inc.every((a2) => x.cp.inc.includes(a2)))
      return false;
    if (f.diet.length && !f.diet.every((a2) => x.cp.diet.includes(a2)))
      return false;
    if (f.fac.length && !f.fac.every((a2) => x.cp.fac.includes(a2)))
      return false;
    if (f.amb.length && !f.amb.some((a2) => x.cp.amb.includes(a2)))
      return false;
    if (
      f.moods.length &&
      !f.moods.some((m) =>
        m === "Late Night Dining"
          ? cpHrs(x).h24 || cpCloseLateH(cpHrs(x)) >= 0.5
          : x.cp.moods.includes(m) || x.cp.amb.includes(m),
      )
    )
      return false;
    return true;
  });
  const S = {
    rel: (a2, b) =>
      b.rating * 12 +
      b.cp.pop / 10 -
      b.distanceKm -
      (a2.rating * 12 + a2.cp.pop / 10 - a2.distanceKm),
    rating: (a2, b) => b.rating - a2.rating,
    dist: (a2, b) => a2.distanceKm - b.distanceKm,
    cost: (a2, b) => a2.costForTwo - b.costForTwo,
    pop: (a2, b) => b.cp.pop - a2.cp.pop,
  }[f.sort];
  return r.sort(S);
}
/** Opt-in filter, never on by default. Explains the evidence rule in one tap. */
function CPWomenToggle({ on, set }) {
  const [why, setWhy] = useS(false);
  return /* @__PURE__ */ CR.createElement(
    "div",
    { className: "cp-wrow" },
    /* @__PURE__ */ CR.createElement(
      "label",
      { className: "between" },
      /* @__PURE__ */ CR.createElement("span", null, /* @__PURE__ */ CR.createElement("b", null, "\u{1F469} Preferred by Women"), " ", /* @__PURE__ */ CR.createElement("span", { className: "xs muted" }, "(optional)")),
      /* @__PURE__ */ CR.createElement("input", { type: "checkbox", checked: on, onChange: (e) => set(e.target.checked), "aria-label": "Preferred by Women filter" }),
    ),
    /* @__PURE__ */ CR.createElement("button", { className: "link xs", onClick: () => setWhy(!why) }, why ? "Hide how this works" : "How is this decided?"),
    why ? /* @__PURE__ */ CR.createElement(WomenRuleText, null) : null,
  );
}
function CPDineFilterSheet({ f, onApply, onClose, base }) {
  const [w2, setW] = useS(f);
  const [cq, setCq] = useS("");
  const clock = cf();
  const min = cpDmin(clock);
  const veg = useCP((c) => c.veg);
  const count = cpDineFilter(base, { q: "" }, w2, min, veg).length;
  const tog = (key, v) =>
    setW((x) => ({
      ...x,
      [key]: x[key].includes(v)
        ? x[key].filter((y) => y !== v)
        : [...x[key], v],
    }));
  const F = CP_DINE_FILTERS;
  const [op, setOp] = useS("");
  const cnt = {
    "Sort by": w2.sort !== "rel" ? 1 : 0,
    Cuisine: w2.cuisines.length,
    Rating: w2.rating ? 1 : 0,
    "Cost for two": w2.cost.length,
    Offers: w2.offers.length,
    "Operating hours (demo clock)": w2.hours.length,
    "Distance from IIT Bombay": w2.dist ? 1 : 0,
    Accessibility: w2.acc.length,
    Inclusivity: w2.inc.length,
    "Dietary preferences": w2.diet.length,
    Facilities: w2.fac.length,
    Ambience: w2.amb.length,
  };
  const Chips = ({ k2, list }) =>
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "cp-chips" },
      list.map((x) =>
        /* @__PURE__ */ CR.createElement(
          "button",
          {
            key: x,
            className: "chip " + (w2[k2].includes(x) ? "on" : ""),
            onClick: () => tog(k2, x),
          },
          x,
        ),
      ),
    );
  const allC = Array.from(new Set(base.flatMap((r) => r.cuisines)))
    .concat(CP_FOOD_CUISINES)
    .filter((v, i, a2) => a2.indexOf(v) === i);
  return /* @__PURE__ */ CR.createElement(
    CPSheet,
    {
      title: "Filters",
      onClose,
      tall: true,
      foot: /* @__PURE__ */ CR.createElement(
        "div",
        { className: "row", style: { gap: 8 } },
        /* @__PURE__ */ CR.createElement(
          "button",
          {
            className: "btn ghost",
            style: { flex: 1 },
            onClick: () => setW(CP_DF0()),
          },
          "Clear All",
        ),
        /* @__PURE__ */ CR.createElement(
          "button",
          {
            className: "btn",
            style: { flex: 2 },
            onClick: () => {
              onApply(w2);
              onClose();
            },
          },
          "Show ",
          count,
          " restaurant",
          count === 1 ? "" : "s",
        ),
      ),
    },
    /* @__PURE__ */ CR.createElement(CPWomenToggle, { on: !!w2.women, set: (v) => setW((x) => ({ ...x, women: v })) }),
    /* @__PURE__ */ CR.createElement(
      CPAcc,
      { o: op, setO: setOp, n: cnt["Sort by"], t: "Sort by" },
      F.sort.map(([id, l]) =>
        /* @__PURE__ */ CR.createElement(
          CPCheck,
          {
            key: id,
            type: "radio",
            on: w2.sort === id,
            onClick: () => setW({ ...w2, sort: id }),
          },
          l,
        ),
      ),
    ),
    /* @__PURE__ */ CR.createElement(
      CPAcc,
      { o: op, setO: setOp, n: cnt["Cuisine"], t: "Cuisine" },
      /* @__PURE__ */ CR.createElement("input", {
        className: "cp-input",
        placeholder: "Search cuisines",
        value: cq,
        onChange: (e) => setCq(e.target.value),
      }),
      /* @__PURE__ */ CR.createElement(
        "div",
        { className: "cp-chips", style: { marginTop: 8 } },
        allC
          .filter((x) => x.toLowerCase().includes(cq.toLowerCase()))
          .map((x) =>
            /* @__PURE__ */ CR.createElement(
              "button",
              {
                key: x,
                className: "chip " + (w2.cuisines.includes(x) ? "on" : ""),
                onClick: () => tog("cuisines", x),
              },
              x,
            ),
          ),
      ),
    ),
    /* @__PURE__ */ CR.createElement(
      CPAcc,
      { o: op, setO: setOp, n: cnt["Rating"], t: "Rating" },
      /* @__PURE__ */ CR.createElement(
        "div",
        { className: "cp-chips" },
        F.rating.map((r) =>
          /* @__PURE__ */ CR.createElement(
            "button",
            {
              key: r,
              className: "chip " + (w2.rating === r ? "on" : ""),
              onClick: () => setW({ ...w2, rating: w2.rating === r ? 0 : r }),
            },
            r.toFixed(1),
            "+ ",
            "\u2605",
          ),
        ),
      ),
    ),
    /* @__PURE__ */ CR.createElement(
      CPAcc,
      { o: op, setO: setOp, n: cnt["Cost for two"], t: "Cost for two" },
      /* @__PURE__ */ CR.createElement(
        "div",
        { className: "cp-chips" },
        F.cost.map(([l], i) =>
          /* @__PURE__ */ CR.createElement(
            "button",
            {
              key: l,
              className: "chip " + (w2.cost.includes(i) ? "on" : ""),
              onClick: () => tog("cost", i),
            },
            l,
          ),
        ),
      ),
    ),
    /* @__PURE__ */ CR.createElement(
      CPAcc,
      { o: op, setO: setOp, n: cnt["Offers"], t: "Offers" },
      F.offers.map(([id, l]) =>
        /* @__PURE__ */ CR.createElement(
          CPCheck,
          {
            key: id,
            on: w2.offers.includes(id),
            onClick: () => tog("offers", id),
          },
          l,
        ),
      ),
    ),
    /* @__PURE__ */ CR.createElement(
      CPAcc,
      {
        o: op,
        setO: setOp,
        n: cnt["Operating hours (demo clock)"],
        t: "Operating hours (demo clock)",
      },
      /* @__PURE__ */ CR.createElement(Chips, { k2: "hours", list: F.hours }),
    ),
    /* @__PURE__ */ CR.createElement(
      CPAcc,
      {
        o: op,
        setO: setOp,
        n: cnt["Distance from IIT Bombay"],
        t: "Distance from IIT Bombay",
      },
      /* @__PURE__ */ CR.createElement(
        "div",
        { className: "cp-chips" },
        F.dist.map(([l, v]) =>
          /* @__PURE__ */ CR.createElement(
            "button",
            {
              key: l,
              className: "chip " + (w2.dist === v ? "on" : ""),
              onClick: () => setW({ ...w2, dist: w2.dist === v ? 0 : v }),
            },
            l,
          ),
        ),
      ),
    ),
    /* @__PURE__ */ CR.createElement(
      CPAcc,
      { o: op, setO: setOp, n: cnt["Accessibility"], t: "Accessibility" },
      /* @__PURE__ */ CR.createElement(Chips, { k2: "acc", list: F.acc }),
    ),
    /* @__PURE__ */ CR.createElement(
      CPAcc,
      { o: op, setO: setOp, n: cnt["Inclusivity"], t: "Inclusivity" },
      /* @__PURE__ */ CR.createElement(Chips, { k2: "inc", list: F.inc }),
    ),
    /* @__PURE__ */ CR.createElement(
      CPAcc,
      {
        o: op,
        setO: setOp,
        n: cnt["Dietary preferences"],
        t: "Dietary preferences",
      },
      /* @__PURE__ */ CR.createElement(Chips, { k2: "diet", list: F.diet }),
    ),
    /* @__PURE__ */ CR.createElement(
      CPAcc,
      { o: op, setO: setOp, n: cnt["Facilities"], t: "Facilities" },
      /* @__PURE__ */ CR.createElement(Chips, { k2: "fac", list: F.fac }),
    ),
    /* @__PURE__ */ CR.createElement(
      CPAcc,
      { o: op, setO: setOp, n: cnt["Ambience"], t: "Ambience" },
      /* @__PURE__ */ CR.createElement(Chips, { k2: "amb", list: F.amb }),
    ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "xs muted" },
      "Accessibility, inclusivity and facility tags are simulated demo data.",
    ),
  );
}
function DineHome() {
  const c = useCP((c2) => c2);
  const d = c.dine || { q: "", f: CP_DF0(), label: "" };
  const setD = (p) =>
    cpSet((x) => ({
      ...x,
      dine: { ...(x.dine || { q: "", f: CP_DF0(), label: "" }), ...p },
    }));
  const [showF, setShowF] = useS(false);
  const clock = cf();
  const min = cpDmin(clock);
  const f = d.f || CP_DF0();
  const list = D.filter((r) => r.cp);
  const res = cpDineFilter(list, d, f, min, c.veg);
  const active = !!(
    d.q ||
    d.label ||
    cpDcount(f) ||
    f.moods.length ||
    f.hours.length
  );
  const toggleQuick = (k2, v) =>
    setD({
      f: {
        ...f,
        [k2]: f[k2].includes(v) ? f[k2].filter((x) => x !== v) : [...f[k2], v],
      },
    });
  const clear = () => setD({ q: "", label: "", f: CP_DF0() });
  const banner = (b) =>
    setD({
      q: "",
      label: b.preset.label,
      f: {
        ...CP_DF0(),
        ...b.preset,
        offers: b.preset.offers || [],
        moods: b.preset.moods || [],
      },
    });
  const mood = (m) =>
    m.l === "Late Night Dining"
      ? j.go("late")
      : setD({ q: "", label: m.l, f: { ...CP_DF0(), moods: [m.l] } });
  return /* @__PURE__ */ CR.createElement(
    "div",
    {
      className: "screen home cp-screen cp-dine cp-home",
      style: { paddingBottom: 96 },
    },
    /* @__PURE__ */ CR.createElement(CPHead, {
      q: d.q || "",
      setQ: (q) => setD({ q }),
      placeholder: "Search restaurant or dish",
      theme: "dine",
    }),
    !active
      ? /* @__PURE__ */ CR.createElement(
          CR.Fragment,
          null,
          /* @__PURE__ */ CR.createElement(CPBanners, {
            list: CP_DINE_BANNERS,
            onPick: banner,
          }),
          /* @__PURE__ */ CR.createElement(
            "div",
            { className: "ai-entry", style: { marginTop: 4 } },
            /* @__PURE__ */ CR.createElement(
              "div",
              { className: "row", style: { gap: 10 } },
              /* @__PURE__ */ CR.createElement(
                "span",
                { className: "spark" },
                "\u2728",
              ),
              /* @__PURE__ */ CR.createElement(
                "div",
                { style: { minWidth: 0 } },
                /* @__PURE__ */ CR.createElement(
                  "div",
                  { className: "t" },
                  "Plan with Swiggy AI",
                ),
                /* @__PURE__ */ CR.createElement(
                  "div",
                  { className: "s" },
                  "Your table, travel and food, sorted.",
                ),
              ),
            ),
            /* @__PURE__ */ CR.createElement(
              "button",
              { className: "ai-input", onClick: () => bg() },
              /* @__PURE__ */ CR.createElement(
                "span",
                null,
                "\u201C",
                "4 of us, Italian, ",
                "\u20B9",
                "600 each, reach by 8",
                "\u201D",
              ),
              /* @__PURE__ */ CR.createElement(
                "span",
                { className: "go" },
                "\u2728",
              ),
            ),
            /* @__PURE__ */ CR.createElement(
              "div",
              { className: "hscroll" },
              Tg.map((e) =>
                /* @__PURE__ */ CR.createElement(
                  "button",
                  { key: e, className: "chip", onClick: () => bg(e) },
                  e,
                ),
              ),
            ),
          ),
          /* @__PURE__ */ CR.createElement(
            "button",
            {
              className: "cp-late",
              onClick: () => j.go("late"),
              "aria-label": "Late Night Dining",
            },
            /* @__PURE__ */ CR.createElement(
              "div",
              null,
              /* @__PURE__ */ CR.createElement(
                "div",
                { className: "cp-late-k" },
                "NEW ",
                "\u2022",
                " Late Night Dining",
              ),
              /* @__PURE__ */ CR.createElement(
                "div",
                { className: "cp-late-t" },
                "Hungry after 11 PM? Find places open now, past midnight or till 3 AM.",
              ),
              /* @__PURE__ */ CR.createElement(
                "span",
                { className: "cp-iitb-go" },
                "Open Late Night Concierge ",
                "\u203A",
              ),
            ),
            /* @__PURE__ */ CR.createElement(
              "span",
              { className: "cp-iitb-e" },
              "\u{1F319}",
            ),
          ),
          /* @__PURE__ */ CR.createElement(
            "div",
            { className: "cp-sec" },
            /* @__PURE__ */ CR.createElement(
              "div",
              { className: "cp-sec-t" },
              "What Are You in the Mood For?",
            ),
          ),
          /* @__PURE__ */ CR.createElement(
            "div",
            { className: "cp-moods" },
            CP_MOODS.map((m) =>
              /* @__PURE__ */ CR.createElement(
                "button",
                { key: m.l, onClick: () => mood(m) },
                /* @__PURE__ */ CR.createElement(
                  "span",
                  { style: { background: m.bg } },
                  m.e,
                ),
                m.l,
              ),
            ),
          ),
        )
      : /* @__PURE__ */ CR.createElement(
          "div",
          { className: "cp-chiprow" },
          /* @__PURE__ */ CR.createElement(
            "button",
            {
              className: "cp-back sm",
              onClick: clear,
              "aria-label": "Back to Dineout home",
            },
            "\u2190",
          ),
          /* @__PURE__ */ CR.createElement(
            "div",
            { className: "b", style: { fontSize: 16, flex: 1 } },
            d.label || (d.q ? "\u201C" + d.q + "\u201D" : "Results"),
          ),
        ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "hscroll cp-filterbar" },
      /* @__PURE__ */ CR.createElement(
        "button",
        {
          className: "chip " + (cpDcount(f) ? "on" : ""),
          onClick: () => setShowF(true),
        },
        "\u2699",
        " Filters",
        cpDcount(f) ? " \u2022 " + cpDcount(f) : "",
        " ",
        "\u25BE",
      ),
      /* @__PURE__ */ CR.createElement(
        "button",
        {
          className: "chip " + (f.women ? "on" : min >= 20 * 60 || min < 5 * 60 ? "cp-chip-hi" : ""),
          onClick: () => setD({ f: { ...f, women: !f.women } }),
          "aria-pressed": !!f.women,
        },
        "\u{1F469} Preferred by Women",
      ),
      /* @__PURE__ */ CR.createElement(
        "button",
        {
          className: "chip " + (f.hours.includes("Open Now") ? "on" : ""),
          onClick: () => toggleQuick("hours", "Open Now"),
        },
        "Open now",
      ),
      /* @__PURE__ */ CR.createElement(
        "button",
        {
          className: "chip " + (f.rating === 4 ? "on" : ""),
          onClick: () => setD({ f: { ...f, rating: f.rating === 4 ? 0 : 4 } }),
        },
        "Rating 4.0+",
      ),
      /* @__PURE__ */ CR.createElement(
        "button",
        {
          className: "chip " + (f.offers.includes("o20") ? "on" : ""),
          onClick: () => toggleQuick("offers", "o20"),
        },
        "20% off+",
      ),
      /* @__PURE__ */ CR.createElement(
        "button",
        {
          className: "chip " + (f.amb.includes("Pocket-Friendly") ? "on" : ""),
          onClick: () => toggleQuick("amb", "Pocket-Friendly"),
        },
        "Pocket-friendly",
      ),
      /* @__PURE__ */ CR.createElement(
        "button",
        {
          className: "chip " + (f.dist === 2 ? "on" : ""),
          onClick: () => setD({ f: { ...f, dist: f.dist === 2 ? 0 : 2 } }),
        },
        "Under 2 km",
      ),
      /* @__PURE__ */ CR.createElement(
        "button",
        {
          className: "chip " + (f.sort === "dist" ? "on" : ""),
          onClick: () =>
            setD({ f: { ...f, sort: f.sort === "dist" ? "rel" : "dist" } }),
        },
        "Nearest",
      ),
    ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "between", style: { margin: "4px 14px 12px" } },
      /* @__PURE__ */ CR.createElement(
        "div",
        { className: "b", style: { fontSize: 16, letterSpacing: -0.2 } },
        res.length,
        " restaurant",
        res.length === 1 ? "" : "s",
        " to book near you",
      ),
      /* @__PURE__ */ CR.createElement(
        "span",
        {
          className: "pill",
          style: { background: "var(--or-50)", color: "var(--or-d)" },
        },
        "Demo restaurants",
      ),
    ),
    !res.length
      ? /* @__PURE__ */ CR.createElement(
          "div",
          { className: "cardp", style: { margin: 14, textAlign: "center" } },
          /* @__PURE__ */ CR.createElement(
            "div",
            { className: "b" },
            "No restaurants match",
          ),
          /* @__PURE__ */ CR.createElement(
            "div",
            { className: "small muted" },
            "Try removing a filter.",
          ),
          /* @__PURE__ */ CR.createElement(
            "button",
            {
              className: "btn sm ghost",
              style: { marginTop: 8 },
              onClick: clear,
            },
            "Clear filters",
          ),
        )
      : null,
    res.map((r) => {
      const st = cpStatus(r, min);
      return /* @__PURE__ */ CR.createElement(
        "button",
        { key: r.id, className: "rcard", onClick: () => j.go("detail", r.id) },
        /* @__PURE__ */ CR.createElement(
          CPBh,
          { r, h: 200 },
          r.offer
            ? /* @__PURE__ */ CR.createElement(
                "div",
                { className: "offerband" },
                /* @__PURE__ */ CR.createElement(
                  "div",
                  { className: "big" },
                  r.offer.label.toUpperCase().replace(" ON FOOD BILL", ""),
                ),
                /* @__PURE__ */ CR.createElement(
                  "div",
                  { className: "xs" },
                  r.offer.label.includes("bill")
                    ? "on food bill"
                    : "up to " + cpRs(r.offer.cap),
                ),
              )
            : null,
        ),
        /* @__PURE__ */ CR.createElement(
          "div",
          { className: "body" },
          /* @__PURE__ */ CR.createElement(
            "div",
            { className: "between" },
            /* @__PURE__ */ CR.createElement(
              "div",
              { className: "name" },
              r.name,
            ),
            /* @__PURE__ */ CR.createElement(CPXh, { v: r.rating }),
          ),
          /* @__PURE__ */ CR.createElement(
            "div",
            { className: "meta" },
            r.ratingCount,
            " reviews ",
            "\u2022",
            " ",
            r.cuisines.join(", "),
          ),
          /* @__PURE__ */ CR.createElement(
            "div",
            { className: "meta" },
            cpRs(r.costForTwo),
            " for two ",
            "\u2022",
            " ",
            r.distanceKm,
            " km from IIT Bombay ",
            "\u2022",
            " ~",
            cpTravel(r),
            " min by auto",
          ),
          /* @__PURE__ */ CR.createElement(
            "div",
            { className: "tags" },
            /* @__PURE__ */ CR.createElement(
              "span",
              {
                className: st.open ? "gr" : "",
                style: st.open ? null : { color: "var(--red)" },
              },
              "\u25CF",
              " ",
              st.text,
            ),
            r.preorderEnabled
              ? /* @__PURE__ */ CR.createElement(
                  "span",
                  { className: "or" },
                  "Preorder",
                )
              : null,
            r.pureVeg
              ? /* @__PURE__ */ CR.createElement(
                  "span",
                  { className: "gr" },
                  "Pure veg",
                )
              : null,
            r.cp.offers.includes("gold")
              ? /* @__PURE__ */ CR.createElement(
                  "span",
                  { className: "or" },
                  "Gold",
                )
              : null,
          ),
        ),
      );
    }),
    /* @__PURE__ */ CR.createElement(
      "div",
      {
        className: "xs muted",
        style: { textAlign: "center", padding: "4px 20px 10px" },
      },
      "Restaurant names are fictional. Hours, offers and tags are simulated demo data.",
    ),
    showF
      ? /* @__PURE__ */ CR.createElement(CPDineFilterSheet, {
          f,
          base: list,
          onApply: (nf) => setD({ f: nf }),
          onClose: () => setShowF(false),
        })
      : null,
  );
}
function cpSetDemoTime(hhmm) {
  const [h, m] = hhmm.split(":").map(Number);
  const s = k();
  const base = new Date(sf(s));
  let t = new Date(
    base.getFullYear(),
    base.getMonth(),
    base.getDate(),
    h,
    m,
  ).getTime();
  if (h < 5 && base.getHours() >= 5) t += cpDay;
  else if (h >= 5 && base.getHours() < 5) t -= cpDay;
  Sf.pause();
  Sf.jumpTo(t);
}
const CP_NOW_TXT = (ms) =>
  new Date(ms).toLocaleTimeString("en-IN", {
    hour: "numeric",
    minute: "2-digit",
  });
function CPWomenTags({ r }) {
  const w = cpWomenPref(r);
  return /* @__PURE__ */ CR.createElement(
    "div",
    { className: "cp-wtags" },
    w.badge
      ? /* @__PURE__ */ CR.createElement("button", { className: "cp-wbadge", onClick: (e) => { e.stopPropagation(); window.__womenOpen = r.id; j.go("detail", r.id); } },
          "\u{1F469} Preferred by Women \u2014 ", w.avgComfort, "/5 from ", w.eligible, " eligible reviews", w.demo ? " \u2022 Demo feedback" : "", " \u203A")
      : /* @__PURE__ */ CR.createElement("span", { className: "no" }, "Not enough women\u2019s feedback yet for a badge"),
    cpLit(r) ? /* @__PURE__ */ CR.createElement("span", null, "\u{1F4A1}", " Reported well-lit surroundings (demo)") : null,
    cpPub(r) ? /* @__PURE__ */ CR.createElement("span", null, "\u{1F6E3}\uFE0F", " Publicly accessible location (demo)") : null,
    /* @__PURE__ */ CR.createElement("span", null, "\u{1F552}", " ", cpHrs(r).h24 ? "Open 24 hours" : "Open till " + cpHrs(r).close, " (simulated hours)"),
    /* @__PURE__ */ CR.createElement("span", null, "\u{1F695}", " Ride estimates & hand-off on the restaurant page"),
  );
}
function LateNight() {
  const clock = cf();
  const min = cpDmin(clock);
  const [fl, setFl] = useS({ now: true, mid: false, three: false, h24: false });
  const [women, setWomen] = useS(false);
  const [ai, setAi] = useS(false);
  const veg = useCP((c) => c.veg);
  const list = D.filter((r) => r.cp)
    .filter((r) => {
      const h = cpHrs(r);
      const late = cpCloseLateH(h);
      if (veg && !r.vegFriendly) return false;
      if (fl.now && !cpOpenAt(h, min)) return false;
      if (fl.mid && !(h.h24 || late >= 0.5)) return false;
      if (fl.three && !(h.h24 || late >= 3)) return false;
      if (fl.h24 && !h.h24) return false;
      if (women && !cpWomenOk(r)) return false;
      if (
        !fl.now &&
        !fl.mid &&
        !fl.three &&
        !fl.h24 &&
        !(h.h24 || late >= 0.5 || parseInt(h.close) >= 23)
      )
        return false;
      return true;
    })
    .sort((a2, b) => a2.distanceKm - b.distanceKm);
  const T = ({ k2, l }) =>
    /* @__PURE__ */ CR.createElement(
      "button",
      {
        className: "chip " + (fl[k2] ? "on" : ""),
        onClick: () =>
          setFl({
            ...fl,
            now: false,
            mid: false,
            three: false,
            h24: false,
            [k2]: !fl[k2],
          }),
      },
      l,
    );
  return /* @__PURE__ */ CR.createElement(
    "div",
    { className: "screen cp-screen cp-night" },
    /* @__PURE__ */ CR.createElement(CPTop, {
      title: "Late Night Dining",
      sub:
        "Demo clock " + CP_NOW_TXT(clock) + " \u2022 simulated opening hours",
      onBack: () => j.go("home"),
    }),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "cp-clock" },
      /* @__PURE__ */ CR.createElement("span", null, "Demo time"),
      [
        ["21:38", "9:38 PM"],
        ["23:30", "11:30 PM"],
        ["00:30", "12:30 AM"],
        ["02:15", "2:15 AM"],
      ].map(([v, l]) =>
        /* @__PURE__ */ CR.createElement(
          "button",
          { key: v, className: "chip", onClick: () => cpSetDemoTime(v) },
          l,
        ),
      ),
    ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "hscroll cp-filterbar" },
      /* @__PURE__ */ CR.createElement(T, { k2: "now", l: "Open Now" }),
      /* @__PURE__ */ CR.createElement(T, {
        k2: "mid",
        l: "Open After Midnight",
      }),
      /* @__PURE__ */ CR.createElement(T, { k2: "three", l: "Open Till 3 AM" }),
      /* @__PURE__ */ CR.createElement(T, { k2: "h24", l: "Open 24 Hours" }),
    ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "cp-wrow" },
      /* @__PURE__ */ CR.createElement(
        "label",
        { className: "between" },
        /* @__PURE__ */ CR.createElement(
          "span",
          null,
          /* @__PURE__ */ CR.createElement("b", null, "\u{1F469} Preferred by Women"),
          " ",
          /* @__PURE__ */ CR.createElement(
            "span",
            { className: "xs muted" },
            "(optional)",
          ),
          /* @__PURE__ */ CR.createElement("br", null),
          /* @__PURE__ */ CR.createElement(
            "span",
            { className: "xs muted" },
            "Late-night places that women diners rate highly for feeling comfortable, plus well-lit or public locations. In the pilot this would come from optional ratings by women users, shown only after enough ratings. Demo: scores are synthetic, not real reviews. No venue is guaranteed safe.",
          ),
        ),
        /* @__PURE__ */ CR.createElement("input", {
          type: "checkbox",
          checked: women,
          onChange: (e) => setWomen(e.target.checked),
          "aria-label": "Preferred by Women",
        }),
      ),
    ),
    /* @__PURE__ */ CR.createElement(
      "button",
      { className: "cp-ask", onClick: () => setAi(true) },
      /* @__PURE__ */ CR.createElement("span", null, "\u{1F319}"),
      /* @__PURE__ */ CR.createElement(
        "div",
        { style: { textAlign: "left" } },
        /* @__PURE__ */ CR.createElement("b", null, "Late Night Concierge"),
        /* @__PURE__ */ CR.createElement(
          "div",
          { className: "xs" },
          "Ask: ",
          "\u201C",
          "Where can five of us eat within ",
          "\u20B9",
          "500 each?",
          "\u201D",
        ),
      ),
      /* @__PURE__ */ CR.createElement("span", null, "\u203A"),
    ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "between", style: { margin: "12px 14px 8px" } },
      /* @__PURE__ */ CR.createElement(
        "div",
        { className: "b" },
        list.length,
        " place",
        list.length === 1 ? "" : "s",
      ),
      /* @__PURE__ */ CR.createElement(
        "span",
        { className: "xs muted" },
        "Nearest first",
      ),
    ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { style: { padding: "0 14px 96px", display: "grid", gap: 12 } },
      list.map((r) => {
        const st = cpStatus(r, min);
        return /* @__PURE__ */ CR.createElement(
          "div",
          { key: r.id, className: "cardp" },
          /* @__PURE__ */ CR.createElement(
            "div",
            { className: "between" },
            /* @__PURE__ */ CR.createElement(
              "div",
              null,
              /* @__PURE__ */ CR.createElement(
                "div",
                { className: "b", style: { fontSize: 16 } },
                r.name,
              ),
              /* @__PURE__ */ CR.createElement(
                "div",
                { className: "xs muted" },
                r.cuisines.join(", "),
                " ",
                "\u2022",
                " ",
                cpRs(r.costForTwo),
                " for two ",
                "\u2022",
                " ",
                r.distanceKm,
                " km",
              ),
            ),
            /* @__PURE__ */ CR.createElement(CPXh, { v: r.rating }),
          ),
          /* @__PURE__ */ CR.createElement(
            "div",
            {
              className: "small",
              style: {
                margin: "6px 0",
                color: st.open ? "var(--green)" : "var(--red)",
              },
            },
            "\u25CF",
            " ",
            st.text,
          ),
          women ? /* @__PURE__ */ CR.createElement(CPWomenTags, { r }) : cpWomenOk(r) ? /* @__PURE__ */ CR.createElement("button", { className: "cp-wbadge", onClick: (e) => { e.stopPropagation(); window.__womenOpen = r.id; j.go("detail", r.id); } }, "\u{1F469} Preferred by Women \u2022 ", cpWomenPref(r).eligible, " reviews \u2022 Demo feedback") : null,
          /* @__PURE__ */ CR.createElement(
            "div",
            { className: "row", style: { gap: 8, marginTop: 8 } },
            /* @__PURE__ */ CR.createElement(
              "button",
              {
                className: "btn sm ghost",
                onClick: () => j.go("detail", r.id),
              },
              "View",
            ),
            /* @__PURE__ */ CR.createElement(
              "button",
              {
                className: "btn sm",
                onClick: () => {
                  j.draft({ restaurantId: r.id });
                  j.go("guests", r.id);
                },
              },
              "Plan with friends",
            ),
          ),
        );
      }),
      !list.length
        ? /* @__PURE__ */ CR.createElement(CPEmpty, {
            emoji: "\u{1F319}",
            t: "Nothing matches right now",
            s: "Try another demo time, or switch off a filter.",
          })
        : null,
    ),
    ai
      ? /* @__PURE__ */ CR.createElement(CPConcierge, {
          onClose: () => setAi(false),
          women,
        })
      : null,
  );
}
const CP_NUMW = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
};
function cpParse(text, ctx, minNow) {
  const t = text.toLowerCase();
  const n = { ...ctx };
  const g =
    t.match(
      /\b(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten)\s*(of us|people|persons?|friends|guys|girls|students|pax)\b/,
    ) ||
    t.match(
      /\bfor\s+(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten)\b/,
    );
  if (g) n.size = CP_NUMW[g[1]] || Number(g[1]);
  const b = t.match(
    /(?:\u20B9|rs\.?\s*|inr\s*)?\s*(\d{3,5})\s*(?:per person|a head|each|pp|per head|\/person)?/,
  );
  if (
    b &&
    /(\u20B9|rs|inr|budget|within|under|below|per person|each|a head|pp)/.test(
      t,
    ) &&
    Number(b[1]) >= 100
  )
    n.budget = Number(b[1]);
  if (/\bnon[- ]?veg\b/.test(t)) n.veg = false;
  else if (/\bveg(etarian)?\b|\bpure veg\b|\bjain\b/.test(t)) n.veg = true;
  if (
    /\b(?:after|past|till|until|beyond)\s*(?:1|2)(?::\d\d)?\s*(?:am|a\.m\.)/.test(
      t,
    )
  )
    n.hours = "three";
  else if (
    /\bafter midnight\b|\bpast midnight\b|\bmidnight\b|\bopen late\b|\bpast 12\b/.test(
      t,
    )
  )
    n.hours = "mid";
  else if (/\b3 ?am\b|\buntil 3\b|\btill 3\b/.test(t)) n.hours = "three";
  else if (/\b24 ?(hours|hrs|x7)|\b24x7\b/.test(t)) n.hours = "h24";
  else if (/\bright now\b|\bopen now\b|\bopen\b.*\bnow\b|\bnow\b/.test(t))
    n.hours = "now";
  for (const c2 of [
    "italian",
    "north indian",
    "south indian",
    "chinese",
    "biryani",
    "cafe",
    "pizza",
    "pasta",
    "punjabi",
    "mughlai",
    "american",
    "continental",
    "bbq",
    "street food",
    "healthy",
  ])
    if (t.includes(c2)) n.cuisine = c2;
  if (
    /\bsafe\b|\bwomen\b|\bwoman\b|\bgirls?\b|\bfemale\b|\bfeel secure\b|\bwell[- ]lit\b/.test(
      t,
    )
  )
    n.women = true;
  n.sort = /\bcheap|\bcheapest|\bleast expensive|\blowest\b|\bbudget\b/.test(t)
    ? "cost"
    : /\bclosest|\bnearest|\bnearby|\bnear\b/.test(t)
      ? "dist"
      : g || b || n.cuisine
        ? n.sort
        : n.sort || "score";
  if (/\bcheapest\b|\bcheap\b/.test(t)) n.sort = "cost";
  return n;
}
function cpConcierge(text, ctx, clock, womenFlag) {
  const min = cpDmin(clock);
  const c2 = cpParse(text, ctx, min);
  if (womenFlag) c2.women = true;
  const asksOpen =
    /open|where|restaurant|dinner|eat|food|place|go|cheap|near|closest|veg|midnight|3 ?am|24|safe/i.test(
      text,
    );
  if (!asksOpen && !/\d/.test(text))
    return {
      c: c2,
      msg:
        "I can help you pick a late-night spot. Tell me how many of you are going, your budget per person, any food preference, and I\u2019ll use the demo clock (" +
        CP_NOW_TXT(clock) +
        ") and the opening hours to shortlist.",
      recs: [],
    };
  let pool = D.filter((r) => r.cp);
  const why = [];
  const hrs = c2.hours || "now";
  pool = pool.filter((r) => {
    const h = cpHrs(r);
    const late = cpCloseLateH(h);
    return hrs === "now"
      ? cpOpenAt(h, min)
      : hrs === "mid"
        ? h.h24 || late >= 0.5
        : hrs === "three"
          ? h.h24 || late >= 3
          : h.h24;
  });
  why.push(
    hrs === "now"
      ? "open at " + CP_NOW_TXT(clock)
      : hrs === "mid"
        ? "open after midnight"
        : hrs === "three"
          ? "open till 3 AM"
          : "open 24 hours",
  );
  if (c2.veg) {
    pool = pool.filter((r) => r.vegFriendly);
    why.push("with vegetarian food");
  }
  if (c2.cuisine) {
    const m = pool.filter((r) =>
      (
        r.cuisines.join(" ") +
        " " +
        (Tu[r.id] || []).map((i) => i.name).join(" ")
      )
        .toLowerCase()
        .includes(c2.cuisine),
    );
    if (m.length) {
      pool = m;
      why.push(c2.cuisine);
    }
  }
  const pp = (r) => {
    const base = r.costForTwo / 2;
    const off = r.offer
      ? Math.min(
          (base * r.offer.pct) / 100,
          r.offer.cap / Math.max(c2.size || 2, 1),
        )
      : 0;
    return Math.round((base - off) * 1.05);
  };
  if (c2.budget) {
    pool = pool.filter((r) => pp(r) <= c2.budget);
    why.push("within " + cpRs(c2.budget) + " per person");
  }
  if (c2.women) {
    pool = pool.filter(cpWomenOk);
    why.push("Preferred by Women (synthetic demo rating, not real reviews)");
  }
  const score = (r) =>
    r.rating * 10 +
    r.cp.pop / 20 -
    r.distanceKm * 1.5 +
    (r.offer ? r.offer.pct / 10 : 0) +
    (c2.size > 4 && r.cp.fac.includes("Reservations") ? 1.5 : 0);
  pool.sort(
    c2.sort === "cost"
      ? (a2, b) => pp(a2) - pp(b)
      : c2.sort === "dist"
        ? (a2, b) => a2.distanceKm - b.distanceKm
        : (a2, b) => score(b) - score(a2),
  );
  const recs = pool.slice(0, 3);
  const size = c2.size ? "for " + c2.size : "";
  let msg;
  if (!recs.length)
    msg =
      "I couldn\u2019t find a place that is " +
      why.join(", ") +
      " at " +
      CP_NOW_TXT(clock) +
      ". Try a higher budget, another demo time, or drop a filter.";
  else
    msg =
      "Here " +
      (recs.length === 1
        ? "is the best match"
        : "are the best " + recs.length + " matches") +
      " " +
      size +
      " that are " +
      why.join(", ") +
      (c2.sort === "cost"
        ? ", cheapest first"
        : c2.sort === "dist"
          ? ", closest first"
          : "") +
      ". Estimates are per person after the demo offer and GST, food only.";
  return { c: c2, msg, recs: recs.map((r) => ({ id: r.id, pp: pp(r) })) };
}
function CPConcierge({ onClose, women }) {
  const clock = cf();
  const saved = useCP((c) => c.concierge);
  const msgs = saved?.msgs || [
    {
      r: "ai",
      t:
        "Hi, I\u2019m the Late Night Concierge. It\u2019s " +
        CP_NOW_TXT(clock) +
        " on the demo clock. Tell me who\u2019s going, your budget and any preferences, and I\u2019ll pick from the open restaurants.",
    },
  ];
  const ctx = saved?.ctx || {};
  const [t, setT] = useS("");
  const end = useR(null);
  useE(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [msgs.length]);
  const send = (text) => {
    const x = (text ?? t).trim();
    if (!x) return;
    const out = cpConcierge(x, ctx, cf2(), women);
    cpSet((c) => ({
      ...c,
      concierge: {
        msgs: [
          ...(c.concierge?.msgs || msgs),
          { r: "me", t: x },
          { r: "ai", t: out.msg, recs: out.recs },
        ],
        ctx: out.c,
      },
    }));
    setT("");
  };
  const cf2 = () => sf(k());
  const chips = [
    "What restaurants are open right now?",
    "Where can five of us go for dinner?",
    "Which restaurants are open after midnight?",
    "What is the cheapest option?",
    "Which places have vegetarian food?",
    "Which restaurant is closest?",
    "Where can we go within \u20B9500 per person?",
    "Which places are preferred by women?",
  ];
  return /* @__PURE__ */ CR.createElement(
    CPSheet,
    {
      title: "\u{1F319} Late Night Concierge",
      onClose,
      tall: true,
      foot: /* @__PURE__ */ CR.createElement(
        "div",
        { className: "row", style: { gap: 6 } },
        /* @__PURE__ */ CR.createElement("input", {
          className: "cp-input",
          style: { flex: 1 },
          value: t,
          onChange: (e) => setT(e.target.value),
          onKeyDown: (e) => e.key === "Enter" && send(),
          placeholder: "Ask about late-night food",
          "aria-label": "Message the concierge",
        }),
        /* @__PURE__ */ CR.createElement(
          "button",
          { className: "btn sm", onClick: () => send() },
          "Send",
        ),
      ),
    },
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "cp-chat" },
      msgs.map((m, i) =>
        /* @__PURE__ */ CR.createElement(
          "div",
          { key: i, className: "cp-msg " + m.r },
          /* @__PURE__ */ CR.createElement("div", { className: "cp-bub" }, m.t),
          m.recs
            ? m.recs.map(({ id, pp }) => {
                const r = D.find((x) => x.id === id);
                const st = cpStatus(r, cpDmin(clock));
                return /* @__PURE__ */ CR.createElement(
                  "div",
                  { key: id, className: "cp-rec" },
                  /* @__PURE__ */ CR.createElement(
                    "div",
                    { className: "between" },
                    /* @__PURE__ */ CR.createElement("b", null, r.name),
                    /* @__PURE__ */ CR.createElement(CPXh, { v: r.rating }),
                  ),
                  /* @__PURE__ */ CR.createElement(
                    "div",
                    { className: "xs muted" },
                    r.cuisines.join(", "),
                    " ",
                    "\u2022",
                    " ~",
                    cpRs(pp),
                    " per person ",
                    "\u2022",
                    " ",
                    r.distanceKm,
                    " km",
                  ),
                  /* @__PURE__ */ CR.createElement(
                    "div",
                    {
                      className: "xs",
                      style: { color: st.open ? "var(--green)" : "var(--red)" },
                    },
                    "\u25CF",
                    " ",
                    st.text,
                    r.offer ? " \u2022 " + r.offer.label : "",
                  ),
                  ctx.women || women
                    ? /* @__PURE__ */ CR.createElement(CPWomenTags, { r })
                    : null,
                  /* @__PURE__ */ CR.createElement(
                    "div",
                    { className: "row", style: { gap: 6, marginTop: 6 } },
                    /* @__PURE__ */ CR.createElement(
                      "button",
                      {
                        className: "btn sm ghost",
                        onClick: () => {
                          onClose();
                          j.go("detail", r.id);
                        },
                      },
                      "View",
                    ),
                    /* @__PURE__ */ CR.createElement(
                      "button",
                      {
                        className: "btn sm",
                        onClick: () => {
                          onClose();
                          j.draft({
                            restaurantId: r.id,
                            ...(ctx.size ? { guests: ctx.size } : {}),
                          });
                          cpSet((c) => ({
                            ...c,
                            pendingSize: ctx.size || null,
                          }));
                          j.go("guests", r.id);
                        },
                      },
                      "Start booking",
                    ),
                  ),
                );
              })
            : null,
        ),
      ),
      /* @__PURE__ */ CR.createElement("div", { ref: end }),
    ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "hscroll", style: { marginTop: 8 } },
      chips.map((x) =>
        /* @__PURE__ */ CR.createElement(
          "button",
          { key: x, className: "chip", onClick: () => send(x) },
          x,
        ),
      ),
    ),
  );
}
function CPDepart(lv, def) {
  const now = sf(k());
  if (lv.m === "now") return now;
  if (lv.m === "15") return now + 15 * 6e4;
  if (lv.m === "30") return now + 30 * 6e4;
  if (lv.m === "custom" && lv.t) {
    const [h, m] = lv.t.split(":").map(Number);
    const d = new Date(now);
    let t2 = new Date(
      d.getFullYear(),
      d.getMonth(),
      d.getDate(),
      h,
      m,
    ).getTime();
    if (t2 < now - 6e4) t2 += cpDay;
    return t2;
  }
  return def;
}
function CPLeave({ lv, setLv, ride, depart }) {
  const arrive = ride ? depart + (ride.pickupMin + ride.travelMin) * 6e4 : null;
  return /* @__PURE__ */ CR.createElement(
    "div",
    { className: "cardp cp-leave", style: { margin: "10px 14px" } },
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "b" },
      "When are you leaving?",
    ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "cp-chips", style: { marginTop: 6 } },
      [
        ["now", "Leaving now"],
        ["15", "In 15 minutes"],
        ["30", "In 30 minutes"],
        ["custom", "Custom time"],
      ].map(([id, l]) =>
        /* @__PURE__ */ CR.createElement(
          "button",
          {
            key: id,
            className: "chip " + (lv.m === id ? "on" : ""),
            onClick: () => setLv({ ...lv, m: id }),
          },
          l,
        ),
      ),
    ),
    lv.m === "custom"
      ? /* @__PURE__ */ CR.createElement("input", {
          type: "time",
          className: "cp-input",
          style: { marginTop: 8 },
          value: lv.t,
          onChange: (e) => setLv({ ...lv, t: e.target.value }),
          "aria-label": "Custom departure time",
        })
      : null,
    ride
      ? /* @__PURE__ */ CR.createElement(
          "div",
          { className: "cp-eta2" },
          /* @__PURE__ */ CR.createElement(
            "div",
            null,
            /* @__PURE__ */ CR.createElement("span", null, "Leaving"),
            /* @__PURE__ */ CR.createElement("b", null, w(depart)),
          ),
          /* @__PURE__ */ CR.createElement(
            "div",
            null,
            /* @__PURE__ */ CR.createElement("span", null, "Travel"),
            /* @__PURE__ */ CR.createElement(
              "b",
              null,
              ride.pickupMin + ride.travelMin,
              " min",
            ),
          ),
          /* @__PURE__ */ CR.createElement(
            "div",
            { className: "hi" },
            /* @__PURE__ */ CR.createElement("span", null, "Estimated arrival"),
            /* @__PURE__ */ CR.createElement("b", null, w(arrive)),
          ),
        )
      : /* @__PURE__ */ CR.createElement(
          "div",
          { className: "xs muted", style: { marginTop: 6 } },
          "Pick a ride below to see your arrival time.",
        ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "xs muted", style: { marginTop: 6 } },
      "Simulated demo clock and fare estimates. The restaurant sees this same arrival time.",
    ),
  );
}
const CP_IM = [
  "1574071318508-1cdbab80d002",
  "1598023696416-0193a0bcd302",
  "1645112411341-6c4fd023714a",
  "1555949258-eb67b1ef0ceb",
  "1547496502-affa22d38842",
  "1542367592-8849eb950fd8",
  "1601050690597-df0568f70950",
];
function CPImg(id) {
  const i = CP_NEW_DINE.findIndex((r) => r.base.id === id);
  return i < 0
    ? void 0
    : "https://images.unsplash.com/photo-" +
        CP_IM[i % CP_IM.length] +
        "?auto=format&fit=crop&w=1000&q=70";
}
const CP_DISH_IMG = [
  [/pizza|margherita|pepperoni/i, "1513104890138-7c749659a591"],
  [/pasta|penne|alfredo|arrabbiata|mac &/i, "1621996346565-e3dbc646d9a9"],
  [/risotto/i, "1476124369491-e7addf5db371"],
  [/burger/i, "1568901346375-23c9450c58cd"],
  [/biryani|rice|pulao/i, "1563379091339-03b21ab4a4f8"],
  [/salad|bowl|falafel|hummus/i, "1512621776951-a57141f2eefd"],
  [
    /tiramisu|cheesecake|brownie|pie|dessert|baklava|phirni|jamun|sticky|mousse/i,
    "1571877227200-a0d98ea607e9",
  ],
  [/ice cream|shake|milkshake/i, "1563805042-7684c019e1cb"],
  [/coffee|latte|chai|matcha/i, "1509042239860-f550ce710b93"],
  [
    /lime|soda|lemonade|cooler|juice|mocktail|lassi|chaas/i,
    "1556679343-c7306c1976bc",
  ],
  [
    /wing|chicken tikka|kebab|seekh|skewer|tikka|tandoori|chaap|katsu|shawarma/i,
    "1599487488170-d11ec9c172f0",
  ],
  [
    /paneer|dal |butter chicken|curry|korma|lababdar|laal|thali|baati/i,
    "1631452180519-c014fe946bc7",
  ],
  [
    /noodle|pad thai|gyoza|dumpling|maki|nigiri|sushi/i,
    "1569718212165-3a8278d5f624",
  ],
  [
    /nachos|taco|burrito|fries|bhel|vada pav|pav bhaji|slider/i,
    "1513456852971-30c0b8199d4d",
  ],
  [/naan|bread|pita|wrap|sandwich/i, "1565299624946-b28f40a0ae38"],
  [/soup/i, "1547592166-23ac45744acd"],
];
function CPDish(it) {
  if (!it || !it.name) return void 0;
  for (const [re, id] of CP_DISH_IMG)
    if (re.test(it.name))
      return (
        "https://images.unsplash.com/photo-" +
        id +
        "?auto=format&fit=crop&w=300&q=70"
      );
  return void 0;
}
class CPBoundary extends CR.Component {
  constructor(p) {
    super(p);
    this.state = { err: null };
  }
  static getDerivedStateFromError(err) {
    return { err };
  }
  componentDidCatch(err) {
    try {
      console.error("Screen error:", err);
    } catch (e) {}
  }
  render() {
    if (!this.state.err) return this.props.children;
    return /* @__PURE__ */ CR.createElement(
      "div",
      {
        className: "screen cp-screen",
        style: { padding: 20, textAlign: "center" },
      },
      /* @__PURE__ */ CR.createElement(
        "div",
        { style: { fontSize: 40, marginTop: 40 } },
        "\u{1F6E0}\uFE0F",
      ),
      /* @__PURE__ */ CR.createElement(
        "div",
        { className: "b", style: { fontSize: 18, marginTop: 8 } },
        "Something went wrong on this screen",
      ),
      /* @__PURE__ */ CR.createElement(
        "div",
        { className: "small muted", style: { margin: "6px 0 14px" } },
        "Your booking is safe. You can retry this screen, or go back one step.",
      ),
      /* @__PURE__ */ CR.createElement(
        "div",
        { className: "row", style: { gap: 8, justifyContent: "center" } },
        /* @__PURE__ */ CR.createElement(
          "button",
          { className: "btn sm", onClick: () => this.setState({ err: null }) },
          "Try again",
        ),
        /* @__PURE__ */ CR.createElement(
          "button",
          {
            className: "btn sm soft",
            onClick: () => {
              this.setState({ err: null });
              try {
                j.cart(() => []);
              } catch (e) {}
              j.go("confirmed");
            },
          },
          "Back to booking",
        ),
      ),
      /* @__PURE__ */ CR.createElement(
        "div",
        {
          className: "xs muted",
          style: { marginTop: 12, wordBreak: "break-word" },
        },
        String(
          (this.state.err && this.state.err.message) || this.state.err,
        ).slice(0, 140),
      ),
    );
  }
}
function CPDelCount(s, rid) {
  const c = cpS(s);
  return c.orders.filter(
    (o) =>
      (o.rid === rid || o.rid === "d" + rid) && ["placed"].includes(o.status),
  ).length;
}
function CPOrderCard({ o }) {
  const [why, setWhy] = useS("Kitchen at capacity");
  const t = (ms) =>
    new Date(ms).toLocaleTimeString("en-IN", {
      hour: "numeric",
      minute: "2-digit",
    });
  const A2 = (label, st, cls, extra) =>
    /* @__PURE__ */ CR.createElement(
      "button",
      {
        className: "btn sm " + (cls || ""),
        onClick: () => cpSetStatus(o.id, st, extra),
      },
      label,
    );
  const sched = o.when !== "asap";
  return /* @__PURE__ */ CR.createElement(
    "div",
    { className: "ticket", "data-testid": "kitchen-" + o.id },
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "th" },
      /* @__PURE__ */ CR.createElement(
        "div",
        null,
        /* @__PURE__ */ CR.createElement("b", null, o.id),
        " ",
        /* @__PURE__ */ CR.createElement(
          "span",
          {
            className: "pill",
            style: {
              background: o.kind === "student" ? "#fff0cc" : "var(--blue-50)",
              color: o.kind === "student" ? "#8a5a00" : "var(--blue)",
            },
          },
          o.kind === "student" ? "IITB Student" : "Delivery",
        ),
        /* @__PURE__ */ CR.createElement(
          "div",
          { className: "xs muted" },
          "Aarav S. ",
          "\u2022",
          " ",
          o.addr.name,
          ", IIT Bombay ",
          "\u2022",
          " placed ",
          t(o.placedAt),
          " ",
          "\u2022",
          " ",
          sched ? "Scheduled " + o.when : "ASAP",
        ),
      ),
      /* @__PURE__ */ CR.createElement(
        "span",
        { className: "cp-chipst " + o.status },
        CP_STEP_LABEL[o.status],
      ),
    ),
    o.lines.map((l) =>
      /* @__PURE__ */ CR.createElement(
        "div",
        { key: l.id, className: "titem" },
        /* @__PURE__ */ CR.createElement(
          "div",
          null,
          /* @__PURE__ */ CR.createElement(
            "div",
            { className: "b" },
            l.qty,
            " ",
            "\xD7",
            " ",
            l.name,
          ),
          /* @__PURE__ */ CR.createElement(
            "div",
            { className: "xs muted" },
            "~",
            l.prep || 8,
            " min prep ",
            "\u2022",
            " ",
            l.diet === "nonveg" ? "Non-veg" : l.diet === "egg" ? "Egg" : "Veg",
          ),
        ),
        /* @__PURE__ */ CR.createElement(
          "b",
          { className: "tnum" },
          cpRs(l.price * l.qty),
        ),
      ),
    ),
    o.note
      ? /* @__PURE__ */ CR.createElement(
          "div",
          { className: "xs", style: { margin: "4px 0" } },
          "Note: ",
          o.note,
        )
      : null,
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "between", style: { marginTop: 6 } },
      /* @__PURE__ */ CR.createElement(
        "span",
        { className: "xs muted" },
        "Paid ",
        cpRs(o.price.total),
        " (",
        o.pay,
        ") ",
        "\u2022",
        " expected ready ~",
        t(o.placedAt + (o.prepMin + 2) * 6e4),
      ),
    ),
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "row", style: { gap: 6, marginTop: 8, flexWrap: "wrap" } },
      o.status === "placed"
        ? /* @__PURE__ */ CR.createElement(
            CR.Fragment,
            null,
            /* @__PURE__ */ CR.createElement(
              "button",
              {
                className: "btn sm",
                onClick: () => cpSetStatus(o.id, "accepted"),
              },
              "Accept order",
            ),
            /* @__PURE__ */ CR.createElement(
              "select",
              {
                className: "cp-input sm",
                value: why,
                onChange: (e) => setWhy(e.target.value),
                "aria-label": "Reject reason",
              },
              ["Kitchen at capacity", "Item unavailable", "Closing soon"].map(
                (x) =>
                  /* @__PURE__ */ CR.createElement("option", { key: x }, x),
              ),
            ),
            A2("Reject", "rejected", "ghost", { rejectReason: why + "." }),
          )
        : null,
      o.status === "accepted" ? A2("Start preparation", "preparing") : null,
      o.status === "preparing" ? A2("Mark order ready", "ready") : null,
      o.status === "ready" ? A2("Hand to rider", "out") : null,
      o.status === "out" ? A2("Mark delivered", "delivered") : null,
      ["delivered", "rejected"].includes(o.status)
        ? /* @__PURE__ */ CR.createElement(
            "span",
            { className: "xs muted" },
            o.status === "rejected"
              ? "Declined: " + (o.rejectReason || "")
              : "Completed",
          )
        : null,
    ),
  );
}
function CPKitchenOrders({ rid }) {
  const orders = useCP((c) =>
    c.orders.filter((o) => o.rid === rid || o.rid === "d" + rid),
  );
  const auto = useCP((c) => c.autoKitchen);
  useKitchenTicker();
  return /* @__PURE__ */ CR.createElement(
    "div",
    { className: "col", style: { gap: 12 } },
    /* @__PURE__ */ CR.createElement(
      "label",
      { className: "cardp between" },
      /* @__PURE__ */ CR.createElement(
        "span",
        { className: "small" },
        /* @__PURE__ */ CR.createElement("b", null, "Simulated kitchen staff"),
        /* @__PURE__ */ CR.createElement("br", null),
        /* @__PURE__ */ CR.createElement(
          "span",
          { className: "xs muted" },
          "Auto-accepts and moves campus orders along. Turn off to do it by hand.",
        ),
      ),
      /* @__PURE__ */ CR.createElement("input", {
        type: "checkbox",
        checked: auto,
        onChange: (e) => cpSet({ autoKitchen: e.target.checked }),
      }),
    ),
    !orders.length
      ? /* @__PURE__ */ CR.createElement(
          "div",
          { className: "cardp muted" },
          "No delivery or student orders yet. Place one from the Food or IITB Student tab.",
        )
      : null,
    orders.map((o) =>
      /* @__PURE__ */ CR.createElement(CPOrderCard, { key: o.id, o }),
    ),
  );
}
const CP_PARTNERS = [
  ...CP_OUTLETS.map((o) => ({ id: o.id, name: o.name, kind: "outlet" })),
  ...CP_DABBA.map((p) => ({
    id: p.id,
    name: p.name + " (tiffin)",
    kind: "dabba",
  })),
];
function CPKitchenConsole({ pid }) {
  const p = CP_PARTNERS.find((x) => x.id === pid);
  const subs = useCP((c) => c.subs.filter((s) => s.pid === pid));
  const orders = useCP((c) => c.orders.filter((o) => o.rid === pid));
  const act = orders.filter(
    (o) => !["delivered", "rejected"].includes(o.status),
  ).length;
  return /* @__PURE__ */ CR.createElement(
    "div",
    { className: "dash", style: { minHeight: 0, display: "block" } },
    /* @__PURE__ */ CR.createElement(
      "div",
      { className: "dmain", style: { width: "100%" } },
      /* @__PURE__ */ CR.createElement(
        "div",
        { className: "between", style: { marginBottom: 10 } },
        /* @__PURE__ */ CR.createElement(
          "div",
          null,
          /* @__PURE__ */ CR.createElement("h2", null, p.name),
          /* @__PURE__ */ CR.createElement(
            "div",
            { className: "small muted" },
            "Campus partner console ",
            "\u2022",
            " ",
            act,
            " active order",
            act === 1 ? "" : "s",
            p.kind === "dabba"
              ? " \u2022 " +
                  subs.filter((s) => s.status === "active").length +
                  " active subscribers"
              : "",
          ),
        ),
        /* @__PURE__ */ CR.createElement(
          "span",
          { className: "sim" },
          "Demo mode ",
          "\u2022",
          " shared local state",
        ),
      ),
      p.kind === "dabba"
        ? /* @__PURE__ */ CR.createElement(
            "div",
            { className: "cardp", style: { marginBottom: 12 } },
            /* @__PURE__ */ CR.createElement(
              "div",
              { className: "b", style: { marginBottom: 6 } },
              "Subscriptions",
            ),
            !subs.length
              ? /* @__PURE__ */ CR.createElement(
                  "div",
                  { className: "small muted" },
                  "No subscribers yet. Subscribe from Mess Opt-Out ",
                  "\u2192",
                  " Dabba plans.",
                )
              : null,
            subs.map((s) =>
              /* @__PURE__ */ CR.createElement(
                "div",
                { key: s.id, className: "titem" },
                /* @__PURE__ */ CR.createElement(
                  "div",
                  null,
                  /* @__PURE__ */ CR.createElement(
                    "div",
                    { className: "b" },
                    "Aarav S. ",
                    "\u2022",
                    " ",
                    s.meal === "both" ? "Lunch + Dinner" : s.meal,
                    " ",
                    "\u2022",
                    " ",
                    s.dur,
                  ),
                  /* @__PURE__ */ CR.createElement(
                    "div",
                    { className: "xs muted" },
                    s.diet === "veg" ? "Veg" : "Veg + Non-veg",
                    " ",
                    "\u2022",
                    " ",
                    s.start,
                    " ",
                    "\u2192",
                    " ",
                    s.end,
                    " ",
                    "\u2022",
                    " ",
                    s.id,
                  ),
                ),
                /* @__PURE__ */ CR.createElement(
                  "span",
                  {
                    className:
                      "pill " + (s.status === "active" ? "cp-pg" : "cp-pa"),
                  },
                  s.status,
                ),
              ),
            ),
          )
        : /* @__PURE__ */ CR.createElement(CPKitchenOrders, { rid: pid }),
    ),
  );
}
function CPConsole() {
  const [sel, setSel] = useS("");
  const cnt = useCP(
    (c) => c.orders.filter((o) => o.status === "placed").length,
  );
  return /* @__PURE__ */ CR.createElement(
    "div",
    null,
    /* @__PURE__ */ CR.createElement(
      "div",
      {
        className: "row xs",
        style: { gap: 6, marginBottom: 8, flexWrap: "wrap" },
      },
      /* @__PURE__ */ CR.createElement(
        "span",
        { className: "b muted" },
        "Campus partners:",
      ),
      /* @__PURE__ */ CR.createElement(
        "select",
        {
          className: "cp-input sm",
          value: sel,
          onChange: (e) => setSel(e.target.value),
          "aria-label": "Campus partner",
          style: { maxWidth: 260 },
        },
        /* @__PURE__ */ CR.createElement(
          "option",
          { value: "" },
          "Dineout restaurants (default)",
        ),
        /* @__PURE__ */ CR.createElement(
          "optgroup",
          { label: "Campus kitchens & restaurants" },
          CP_OUTLETS.map((o) =>
            /* @__PURE__ */ CR.createElement(
              "option",
              { key: o.id, value: o.id },
              o.name,
            ),
          ),
        ),
        /* @__PURE__ */ CR.createElement(
          "optgroup",
          { label: "Dabba & tiffin providers" },
          CP_DABBA.map((p) =>
            /* @__PURE__ */ CR.createElement(
              "option",
              { key: p.id, value: p.id },
              p.name,
            ),
          ),
        ),
      ),
      cnt
        ? /* @__PURE__ */ CR.createElement(
            "span",
            {
              className: "badge",
              style: {
                background: "var(--or)",
                color: "#fff",
                borderRadius: 99,
                padding: "2px 8px",
              },
            },
            cnt,
            " new campus order",
            cnt > 1 ? "s" : "",
          )
        : null,
    ),
    sel
      ? /* @__PURE__ */ CR.createElement(CPKitchenConsole, { pid: sel })
      : /* @__PURE__ */ CR.createElement(DashListen, null),
  );
}

export { CPBoundary, CP_DEF, cpS, cpSet, useCP, cpNow, cpGo, cpBack, cpReplace, cpTab, cpTop, cpAllOutlets, _cpOutCache, cpOutlets, cpOutlet, cpFindItem, cpDietOk, cpCartAdd, cpCartClear, cpPrice, CP_STEPS, CP_STEP_LABEL, CP_AUTO_MS, cpPlaceOrder, cpSetStatus, cpTickKitchen, useKitchenTicker, useTick, cpAddExpense, cpDelExpense, cpSetBudget, cpSubscribe, cpCancelSub, CPVeg, CPStar, CPSheet, CPTop, CPCheck, CPEmpty, CPVoice, CPFeat, CPBh, CPXh, CPGh, cpResetState, CPAcc, CP_FF0, CP_SORTS, CP_OFFERS, CP_PRICES, CP_DIETS, CP_TRUST, CP_CATKEY, cpMin, cpNowMin, cpIsOpen, cpOpenLabel, cpCatMatch, cpItemsOf, cpFilterOutlets, cpFcount, CPHead, CPLocation, CPProfile, CPFilterSheet, CPOutCard, CPRow, CPBanners, FoodHome, CPDishHits, CPCartBar, CPQty, FoodRestaurant, FoodCart, CPStepper, FoodTrack, FoodOrders, cpAllItems, CPMealCard, CPMealSheet, CPMealRow, CPDabbaCard, StudentHome, StudentList, DabbaList, DabbaDetail, SubWizard, SubsList, CPBar, CPBudgetSetup, CPBarChart, CPExpRow, CPAddExpense, BudgetScreen, MessHome, CampusRouter, CPNavGate, CP_SERVICES, AppHome, CP_ICATS, CP_IPROD, cpInstaTotals, InstaHome, CP_SCENE_TYPES, CP_SCENES, cpDayLabel, ScenesHome, campusExtendData, cpDmin, cpTravel, cpHrs, cpStatus, cpOffHas, cpLit, cpPub, cpWomenOk, CP_DF0, cpDcount, cpDineFilter, CPDineFilterSheet, DineHome, cpSetDemoTime, CP_NOW_TXT, CPWomenTags, LateNight, CP_NUMW, cpParse, cpConcierge, CPConcierge, CPDepart, CPLeave, CP_IM, CPImg, CP_DISH_IMG, CPDish, CPDelCount, CPOrderCard, CPKitchenOrders, CP_PARTNERS, CPKitchenConsole, CPConsole };
