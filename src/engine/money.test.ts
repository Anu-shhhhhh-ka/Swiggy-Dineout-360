import { describe, expect, it } from 'vitest';
import { apportion, computeSplit, describeAlloc, removeGuestFromAlloc, resizeAlloc, settle, type SplitInput } from './money';

const G = [
  { id: 'a', name: 'Aarav' }, { id: 'r', name: 'Riya' }, { id: 'k', name: 'Kabir' }, { id: 'n', name: 'Ananya' },
];
const base = (over: Partial<SplitInput> = {}): SplitInput => ({
  guests: G, lines: [], alloc: {}, offer: null, gstBps: 0, serviceBps: 1000, serviceOn: false,
  transport: [], method: 'dutch', restaurantPayerId: 'a', ...over,
});
const by = (r: ReturnType<typeof computeSplit>) => Object.fromEntries(r.people.map((p) => [p.id, p]));
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

describe('apportion', () => {
  it('always sums exactly and is deterministic', () => {
    expect(apportion(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(apportion(1, [1, 1])).toEqual([1, 0]);
    expect(apportion(-100, [1, 1, 1])).toEqual([-34, -33, -33]);
    for (let t = 0; t < 2000; t += 37) {
      const w = [3, 0, 7.5, 1, 2.25];
      expect(sum(apportion(t, w))).toBe(t);
    }
  });
  it('falls back to equal shares when all weights are zero', () => {
    expect(apportion(10, [0, 0])).toEqual([5, 5]);
  });
});

describe('acceptance arithmetic', () => {
  it('Test 2 — ₹400 pizza shared by Aarav + Riya only', () => {
    const r = computeSplit(base({ lines: [{ id: 'pz', name: 'Pizza', unitPaise: 40000, qty: 1 }], alloc: { pz: [{ qty: 1, people: ['a', 'r'] }] } }));
    const p = by(r);
    expect(p.a.items).toBe(20000); expect(p.r.items).toBe(20000);
    expect(p.k.items).toBe(0); expect(p.n.items).toBe(0);
    expect(r.unallocated.items).toBe(0);
  });

  it('Test 3 — Dutch: pasta for Aarav, fries shared by Riya + Kabir, with GST', () => {
    const r = computeSplit(base({
      gstBps: 500,
      lines: [{ id: 'pa', name: 'Pasta', unitPaise: 39900, qty: 1 }, { id: 'fr', name: 'Fries', unitPaise: 19900, qty: 1 }],
      alloc: { pa: [{ qty: 1, people: ['a'] }], fr: [{ qty: 1, people: ['r', 'k'] }] },
    }));
    const p = by(r);
    expect(p.a.items).toBe(39900); expect(p.r.items).toBe(9950); expect(p.k.items).toBe(9950); expect(p.n.items).toBe(0);
    expect(r.restaurant.gst).toBe(2990); // 5% of 598.00 = 29.90
    expect(p.a.restaurant + p.r.restaurant + p.k.restaurant + p.n.restaurant).toBe(r.restaurant.total);
    expect(p.n.total).toBe(0);
  });

  it('Test 4 — ₹300 cab only between the two riders', () => {
    const r = computeSplit(base({ transport: [{ id: 'cab', label: 'Cab', farePaise: 30000, riders: ['a', 'r'], payerId: 'a' }] }));
    const p = by(r);
    expect(p.a.transport).toBe(15000); expect(p.r.transport).toBe(15000);
    expect(p.k.transport).toBe(0); expect(p.n.transport).toBe(0);
  });

  it('Test 5 — Aarav pays the restaurant; others owe him their shares', () => {
    const r = computeSplit(base({
      lines: [{ id: 'x', name: 'Thali', unitPaise: 25000, qty: 4 }],
      alloc: { x: [{ qty: 1, people: ['a'] }, { qty: 1, people: ['r'] }, { qty: 1, people: ['k'] }, { qty: 1, people: ['n'] }] },
      restaurantPayerId: 'a',
    }));
    expect(r.ready).toBe(true);
    expect(r.settlements).toEqual([
      { from: 'r', to: 'a', amountPaise: 25000 }, { from: 'k', to: 'a', amountPaise: 25000 }, { from: 'n', to: 'a', amountPaise: 25000 },
    ]);
  });
});

describe('allocation behaviour', () => {
  it('keeps unassigned dishes in an explicit bucket and blocks Dutch settlement', () => {
    const r = computeSplit(base({ lines: [{ id: 'x', name: 'Fries', unitPaise: 20000, qty: 2 }], alloc: { x: [{ qty: 1, people: ['a'] }] } }));
    expect(r.unallocated.items).toBe(20000);
    expect(by(r).a.items).toBe(20000);
    expect(by(r).r.items).toBe(0); // NOT spread over everyone
    expect(r.ready).toBe(false);
    expect(r.settlements).toEqual([]);
  });
  it('custom proportions 75 / 25', () => {
    const r = computeSplit(base({ lines: [{ id: 'x', name: 'Pizza', unitPaise: 40000, qty: 1 }], alloc: { x: [{ qty: 1, people: ['a', 'r'], weights: { a: 75, r: 25 } }] } }));
    expect(by(r).a.items).toBe(30000); expect(by(r).r.items).toBe(10000);
  });
  it('quantities allocated separately', () => {
    const r = computeSplit(base({ lines: [{ id: 'gb', name: 'Garlic bread', unitPaise: 18900, qty: 3 }], alloc: { gb: [{ qty: 2, people: ['k'] }, { qty: 1, people: ['a', 'r', 'k', 'n'] }] } }));
    const p = by(r);
    expect(p.k.items).toBe(18900 * 2 + 4725); expect(p.a.items).toBe(4725); expect(r.unallocated.items).toBe(0);
  });
  it('rounding: odd paise over three people still reconciles', () => {
    const r = computeSplit(base({ gstBps: 500, offer: { pct: 20, capPaise: 60000 }, lines: [{ id: 'x', name: 'Soda', unitPaise: 9900, qty: 1 }], alloc: { x: [{ qty: 1, people: ['a', 'r', 'k'] }] } }));
    expect(sum(r.people.map((p) => p.restaurant))).toBe(r.restaurant.total);
    expect(sum(r.people.map((p) => p.items))).toBe(9900);
  });
  it('discounts, GST and service are spread by item value and reconcile exactly', () => {
    const r = computeSplit(base({
      gstBps: 500, serviceOn: true, offer: { pct: 20, capPaise: 60000 },
      lines: [{ id: 'm', name: 'Margherita', unitPaise: 34900, qty: 1 }, { id: 'c', name: 'Cold coffee', unitPaise: 15900, qty: 3 }, { id: 'g', name: 'Garlic bread', unitPaise: 18900, qty: 1 }],
      alloc: { m: [{ qty: 1, people: ['a', 'r'] }], c: [{ qty: 1, people: ['a'] }, { qty: 1, people: ['r'] }, { qty: 1, people: ['k'] }], g: [{ qty: 1, people: ['a', 'r', 'k', 'n'] }] },
    }));
    expect(r.restaurant.subtotal).toBe(34900 + 15900 * 3 + 18900);
    expect(r.restaurant.discount).toBe(Math.round(r.restaurant.subtotal * 0.2));
    for (const col of ['items', 'discount', 'gst', 'service'] as const) expect(sum(r.people.map((p) => p[col]))).toBe(col === 'items' ? r.restaurant.subtotal : r.restaurant[col]);
    expect(sum(r.people.map((p) => p.total))).toBe(r.grandTotal);
    expect(r.ready).toBe(true);
  });
  it('discount cap applies', () => {
    const r = computeSplit(base({ offer: { pct: 20, capPaise: 60000 }, lines: [{ id: 'x', name: 'Feast', unitPaise: 500000, qty: 1 }], alloc: { x: [{ qty: 1, people: ['a'] }] } }));
    expect(r.restaurant.discount).toBe(60000);
  });
  it('actual bill difference is distributed and reconciles', () => {
    const r = computeSplit(base({ lines: [{ id: 'x', name: 'A', unitPaise: 30000, qty: 1 }, { id: 'y', name: 'B', unitPaise: 10000, qty: 1 }], alloc: { x: [{ qty: 1, people: ['a'] }], y: [{ qty: 1, people: ['r'] }] }, actualRestaurantPaise: 41000 }));
    expect(r.restaurant.total).toBe(41000);
    expect(by(r).a.restaurant).toBe(30750); expect(by(r).r.restaurant).toBe(10250);
  });
});

describe('split methods', () => {
  const lines = [{ id: 'x', name: 'Feast', unitPaise: 100000, qty: 1 }];
  it('equal split ignores allocation and divides among selected diners', () => {
    const r = computeSplit(base({ method: 'equal', lines, equalIds: ['a', 'r', 'k'] }));
    expect(r.people.map((p) => p.restaurant)).toEqual([33334, 33333, 33333, 0]);
    expect(r.ready).toBe(true);
  });
  it('equal split keeps the cab with its riders', () => {
    const r = computeSplit(base({ method: 'equal', lines, transport: [{ id: 'c', label: 'Cab', farePaise: 30000, riders: ['a', 'r'], payerId: 'r' }] }));
    expect(by(r).k.total).toBe(25000); expect(by(r).a.total).toBe(25000 + 15000);
  });
  it('custom split must reconcile before settling (birthday treat)', () => {
    const bad = computeSplit(base({ method: 'custom', lines, custom: { a: 0, r: 50000, k: 30000, n: 0 } }));
    expect(bad.customDiff).toBe(20000); expect(bad.ready).toBe(false);
    const ok = computeSplit(base({ method: 'custom', lines, custom: { a: 0, r: 50000, k: 50000, n: 0 } }));
    expect(ok.ready).toBe(true);
    expect(ok.settlements).toEqual([{ from: 'r', to: 'a', amountPaise: 50000 }, { from: 'k', to: 'a', amountPaise: 50000 }]);
  });
});

describe('payments and settlement', () => {
  it('several payers, someone paying for another, partial repayments', () => {
    const r = computeSplit(base({
      method: 'equal', lines: [{ id: 'x', name: 'Feast', unitPaise: 120000, qty: 1 }],
      restaurantPayerId: 'a', extraPayments: [{ payerId: 'k', amountPaise: 40000 }],
      transport: [{ id: 'c', label: 'Cab', farePaise: 20000, riders: ['r', 'n'], payerId: 'r' }],
      repayments: [{ id: 'p1', from: 'n', to: 'a', amountPaise: 10000 }],
    }));
    const p = by(r);
    expect(p.a.paid).toBe(80000 - 10000); expect(p.k.paid).toBe(40000);
    expect(r.vendorUnpaid).toBe(0);
    expect(sum(r.people.map((x) => x.balance))).toBe(0);
    const after = Object.fromEntries(r.people.map((x) => [x.id, x.balance]));
    for (const s of r.settlements) { after[s.from] += s.amountPaise; after[s.to] -= s.amountPaise; }
    expect(Object.values(after).every((v) => v === 0)).toBe(true);
    expect(r.settlements.length).toBeLessThanOrEqual(3);
  });
  it('unpaid restaurant bill is reported, not assumed', () => {
    const r = computeSplit(base({ method: 'equal', lines: [{ id: 'x', name: 'A', unitPaise: 1000, qty: 1 }], restaurantPayerId: null }));
    expect(r.vendorUnpaid).toBe(1000); expect(r.ready).toBe(false);
  });
  it('settle produces the fewest transfers for a simple case', () => {
    expect(settle([{ id: 'a', balance: 300 }, { id: 'b', balance: -100 }, { id: 'c', balance: -200 }])).toEqual([{ from: 'c', to: 'a', amountPaise: 200 }, { from: 'b', to: 'a', amountPaise: 100 }]);
  });
  it('a ride nobody is marked on is flagged', () => {
    const r = computeSplit(base({ method: 'equal', transport: [{ id: 'c', label: 'Auto', farePaise: 9000, riders: [], payerId: 'a' }] }));
    expect(r.transportUnallocated).toBe(9000); expect(r.ready).toBe(false);
  });
});

describe('editing helpers', () => {
  it('quantity change scales a whole-line allocation, trims split ones', () => {
    expect(resizeAlloc([{ qty: 2, people: ['a', 'r'] }], 2, 3)).toEqual([{ qty: 3, people: ['a', 'r'] }]);
    expect(resizeAlloc([{ qty: 1, people: ['a'] }, { qty: 2, people: ['r'] }], 3, 2)).toEqual([{ qty: 1, people: ['a'] }, { qty: 1, people: ['r'] }]);
    expect(resizeAlloc([{ qty: 1, people: ['a'] }, { qty: 1, people: ['r'] }], 2, 4)).toEqual([{ qty: 1, people: ['a'] }, { qty: 1, people: ['r'] }]);
  });
  it('removing a guest after allocation leaves orphaned units unallocated', () => {
    const { alloc, orphaned } = removeGuestFromAlloc({ x: [{ qty: 1, people: ['k'] }, { qty: 1, people: ['a', 'k'], weights: { a: 1, k: 3 } }] }, 'k');
    expect(orphaned).toBe(1);
    expect(alloc.x).toEqual([{ qty: 1, people: ['a'], weights: { a: 1 } }]);
  });
  it('describes allocations for cart lines', () => {
    const nm = (id: string) => G.find((g) => g.id === id)!.name;
    expect(describeAlloc([{ qty: 1, people: ['a', 'r'] }], 1, nm, G.map((g) => g.id))).toBe('shared by Aarav + Riya');
    expect(describeAlloc([], 2, nm, G.map((g) => g.id))).toBe('not assigned yet');
    expect(describeAlloc([{ qty: 1, people: ['a', 'r', 'k', 'n'] }], 1, nm, G.map((g) => g.id))).toBe('shared by everyone');
  });
  it('fuzz: totals always reconcile', () => {
    let seed = 7; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    for (let t = 0; t < 300; t++) {
      const lines = Array.from({ length: 1 + Math.floor(rnd() * 6) }, (_, i) => ({ id: 'l' + i, name: 'x', unitPaise: Math.floor(rnd() * 60000) + 1, qty: 1 + Math.floor(rnd() * 3) }));
      const alloc = Object.fromEntries(lines.map((l) => [l.id, [{ qty: l.qty, people: G.filter(() => rnd() > 0.4).map((g) => g.id).concat('a'), weights: rnd() > 0.7 ? { a: 3, r: 1 } : undefined }]]));
      const r = computeSplit(base({ gstBps: 500, serviceOn: rnd() > 0.5, offer: rnd() > 0.5 ? { pct: 20, capPaise: 30000 } : null, lines, alloc, transport: [{ id: 'c', label: 'c', farePaise: Math.floor(rnd() * 50000), riders: ['a', 'n'], payerId: 'n' }] }));
      expect(sum(r.people.map((p) => p.total)) + r.unallocated.restaurant).toBe(r.grandTotal);
      expect(sum(r.people.map((p) => p.balance))).toBe(r.vendorPaid - r.grandTotal + 0);
    }
  });
});
