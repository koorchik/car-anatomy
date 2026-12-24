// Crank pins and firing. A cylinder's pin angle and firing turn fully define when it fires, so any table
// here is a mechanically valid engine. Presets only fill the table in.

import { buildEngine, mod } from '../engine/kinematics.ts';
import type { EngineSpec, LayoutDef } from '../engine/spec.ts';
import { CrankDegrees, CrankRpm, Degrees, Metres, MetricHp, Millimetres, RAD_PER_DEG, Seconds } from '../shared/units.ts';
import type { CrankPreset, CrankThrow, Design } from './design.ts';

/** Cylinder axis angles and rows, without any firing information. */
export function layoutDef(d: Design): LayoutDef {
  const side = d.veeMirror ? -1 : 1;
  switch (d.layout) {
    case 'inline':
      return { kind: 'inline', tilt: d.tilt };
    case 'vee':
      return { kind: 'vee', bankA: Degrees((-side * d.veeAngle) / 2), bankB: Degrees((side * d.veeAngle) / 2), numbering: d.numbering };
    case 'flatvee':
      return { kind: 'vee', bankA: Degrees(-side * 90), bankB: Degrees(side * 90), numbering: d.numbering };
    case 'boxer':
      return { kind: 'boxer', numbering: d.numbering };
    case 'vr':
      return { kind: 'vr', narrow: d.narrowAngle };
    case 'w':
      return { kind: 'w', between: d.wAngle, narrow: d.narrowAngle };
    case 'rotary':
      return { kind: 'wankel', rotors: d.cylinders, R: d.rotorR, e: d.rotorE, width: d.rotorWidth };
  }
}

/** Cylinder axis angle in degrees, for each 1-based cylinder number. */
export function axisAngle(d: Design, n: number): Degrees {
  const firstBank = d.numbering === 'alternating' ? n % 2 === 1 : n <= d.cylinders / 2;
  const side = d.veeMirror ? -1 : 1;
  switch (d.layout) {
    case 'inline':
      return d.tilt;
    case 'vee':
      return firstBank ? Degrees((-side * d.veeAngle) / 2) : Degrees((side * d.veeAngle) / 2);
    case 'flatvee':
      return firstBank ? Degrees(-side * 90) : Degrees(side * 90);
    case 'boxer':
      return firstBank ? Degrees(90) : Degrees(-90);
    case 'vr':
      return n % 2 === 1 ? Degrees(d.narrowAngle / 2) : Degrees(-d.narrowAngle / 2);
    case 'w': {
      const perBank = d.cylinders / 2;
      const bank = n <= perBank ? 0 : 1;
      const index = bank === 0 ? n - 1 : n - 1 - perBank;
      const centre = bank === 0 ? -d.wAngle / 2 : d.wAngle / 2;
      return Degrees(centre + (index % 2 === 0 ? -d.narrowAngle / 2 : d.narrowAngle / 2));
    }
    case 'rotary':
      return Degrees(0);
  }
}

export interface FiringPlan {
  /** Cylinder numbers in the order they fire. */
  order: number[];
  /** Crank degrees to the next firing, same length as order. Sums to 720. */
  intervals: CrankDegrees[];
}

/** Firing order and gaps that follow from the crank table. Two cylinders may fire together: their gap is 0. @source engines/firing */
export function firingFromCrank(d: Design, throws: CrankThrow[]): FiringPlan {
  const fires = throws.map((t, i) => {
    const n = i + 1;
    const dead = mod(axisAngle(d, n) - t.pin, 360);
    // A hair short of a full turn is rounding, as in a V14 whose step of 51.43 degrees doesn't divide the circle exactly.
    return { n, fire: (360 - dead < 1e-6 ? 0 : dead) + (t.turn ? 360 : 0) };
  });
  fires.sort((a, b) => a.fire - b.fire || a.n - b.n);
  const intervals = fires.map((f, i) => {
    const next = fires[i + 1];
    return next ? next.fire - f.fire : 720 - f.fire + fires[0]!.fire;
  });
  return { order: fires.map((f) => f.n), intervals: intervals as CrankDegrees[] };
}

/** The table that fires the given order at evenly spaced intervals. @source engines/firing */
function evenThrows(d: Design, order: number[]): CrankThrow[] {
  const step = 720 / d.cylinders;
  const throws: CrankThrow[] = Array.from({ length: d.cylinders }, () => ({ pin: CrankDegrees(0), turn: 0 }));
  order.forEach((n, i) => {
    const fire = i * step;
    throws[n - 1] = { pin: CrankDegrees(mod(axisAngle(d, n) - fire, 360)), turn: fire >= 360 ? 1 : 0 };
  });
  return throws;
}

/** Small deterministic generator, so the same design always gets the same firing order. @source engines/order-search */
const seeded = (seed: number): (() => number) => {
  let s = seed | 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
};

/** @source engines/order-search */
const probeSpec = (d: Design, order: number[]): EngineSpec => {
  const step = 720 / d.cylinders;
  return {
    id: 'probe',
    family: 'inline',
    badge: '',
    cylinders: d.cylinders,
    title: '',
    example: '',
    fuel: 'petrol',
    aspiration: 'na',
    bore: d.bore,
    stroke: d.stroke,
    rodRatio: d.rodLength / d.stroke,
    compression: d.compression,
    layout: layoutDef(d),
    firingOrder: order,
    firingIntervals: order.map(() => step) as CrankDegrees[],
    valvetrain: 'dohc',
    valvesPerCyl: 4,
    idleRpm: CrankRpm(800),
    redlineRpm: CrankRpm(7000),
    revTimeS: Seconds(1),
    rough: 0,
    pops: 0,
    turboWhine: 0,
    turboHp: MetricHp(0),
    blowoff: 0,
    exhaust: { groups: [order], headerM: Metres(0.6), pipeM: Metres(1.6), open: 0.5, rasp: 0 },
    coverColor: '#000',
    blockMaterial: 'iron',
    article: { lead: '', how: '', sound: '', pros: [], cons: [], cars: [] },
  };
};

/** Residual shake in closed form, each cylinder at its own crank angle of firing. Fast enough to call thousands of times. @source engines/order-search */
const shakeCost = (alphas: number[], fires: number[], zOf: number[], lambda: number): number => {
  const sum = { f1: [0, 0], f2p: [0, 0], f2m: [0, 0], m1: [0, 0], m2p: [0, 0], m2m: [0, 0] };
  alphas.forEach((alpha, i) => {
    const gamma = -fires[i]! * RAD_PER_DEG; // pin - alpha = -fire
    const z = zOf[i]!;
    // Reverse first order is what counterweights can't reach; second order has both senses.
    const addTo = (bucket: number[], moment: number, angle: number): void => {
      bucket[0]! += moment * Math.cos(angle);
      bucket[1]! += moment * Math.sin(angle);
    };
    addTo(sum.f1, 1, alpha - gamma);
    addTo(sum.m1, z, alpha - gamma);
    addTo(sum.f2p, lambda, alpha + 2 * gamma);
    addTo(sum.f2m, lambda, alpha - 2 * gamma);
    addTo(sum.m2p, z * lambda, alpha + 2 * gamma);
    addTo(sum.m2m, z * lambda, alpha - 2 * gamma);
  });
  const size = (b: number[]): number => Math.hypot(b[0]!, b[1]!);
  return size(sum.f1) * 3 + (size(sum.f2p) + size(sum.f2m)) * 2 + size(sum.m1) + (size(sum.m2p) + size(sum.m2m)) * 0.7;
};

/** Neighbours firing one after the other load the crank and the block at one place: a small cost, below any shake. @source engines/order-search */
const neighbourCost = (order: number[]): number => {
  let neighbours = 0;
  for (let i = 0; i < order.length; i++) {
    if (Math.abs(order[i]! - order[(i + 1) % order.length]!) === 1) neighbours += 0.02;
  }
  return neighbours;
};

/** Residual shake of an even-firing order. */
const orderCost = (d: Design, order: number[], zOf: number[], step: number, lambda: number): number =>
  shakeCost(order.map((n) => axisAngle(d, n) * RAD_PER_DEG), order.map((_, i) => i * step), order.map((n) => zOf[n - 1]!), lambda) + neighbourCost(order);

/** Cylinder positions along the crank, in cylinder pitches. @source engines/order-search */
const positions = (d: Design): number[] => {
  const order = Array.from({ length: d.cylinders }, (_, i) => i + 1);
  const engine = buildEngine(probeSpec(d, order));
  return order.map((n) => engine.cylinders.find((c) => c.n === n)!.z / (d.bore * 1.18));
};

/**
 * The engine the searches weigh orders on: this layout with one bore, stroke and rod for all. A search is too slow to
 * run on every step of a slider, so its answers are kept; and since many orders balance almost alike, the last
 * millimetre of a stroke picks another of them. So an answer reads nothing its key does not hold: the crank of a
 * design, and of its link, then never depends on which designs were opened before it, nor flips as the stroke moves.
 * @source engines/order-search
 */
const nominal = (d: Design): Design => ({ ...d, bore: Millimetres(86), stroke: Millimetres(86), rodLength: Millimetres(145), tilt: Degrees(0) });

/** What the search of an order reads: the bank angle in steps of five degrees, about which the best order holds. @source engines/order-search */
const orderDesign = (d: Design): Design => ({ ...nominal(d), veeAngle: Degrees(5 * Math.round(d.veeAngle / 5)) });

/** Everything the axes of the cylinders come from. */
const layoutKey = (d: Design): string => `${d.layout}/${d.cylinders}/${d.veeAngle}/${d.narrowAngle}/${d.wAngle}/${d.numbering}/${d.veeMirror}`;

const orderCache = new Map<string, number[]>();

/**
 * Finds a firing order for even firing with the least shake, by hill climbing from random starts, and up to eight
 * cylinders by trying them all. A new term in the cost needs the same check: the climb alone gets stuck.
 * @source engines/order-search
 */
export function balancedOrder(design: Design): number[] {
  const d = orderDesign(design);
  const n = d.cylinders;
  if (n <= 2) return Array.from({ length: n }, (_, i) => i + 1);
  const key = layoutKey(d);
  const cached = orderCache.get(key);
  if (cached) return cached;
  const random = seeded(n * 7919 + d.layout.length * 104729);
  const zOf = positions(d);
  const step = 720 / n;
  const lambdaRod = d.stroke / 2 / d.rodLength;
  const cost = (o: number[]): number => orderCost(d, o, zOf, step, lambdaRod);
  let best: number[] = [];
  let bestCost = Infinity;
  const restarts = 24;
  for (let r = 0; r < restarts; r++) {
    const order = Array.from({ length: n }, (_, i) => i + 1);
    for (let i = n - 1; i > 1; i--) {
      const j = 1 + Math.floor(random() * i);
      [order[i], order[j]] = [order[j]!, order[i]!];
    }
    let current = cost(order);
    let improved = true;
    let rounds = 0;
    while (improved && rounds < 12) {
      improved = false;
      rounds++;
      for (let i = 1; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          [order[i], order[j]] = [order[j]!, order[i]!];
          const next = cost(order);
          if (next + 1e-6 < current) {
            current = next;
            improved = true;
          } else {
            [order[i], order[j]] = [order[j]!, order[i]!];
          }
        }
      }
    }
    if (current < bestCost) {
      bestCost = current;
      best = [...order];
    }
  }
  // The climb can stop at an order no single swap improves. Up to eight cylinders every order can simply be tried.
  if (n <= 8) {
    const order = [1];
    const place = (left: number[]): void => {
      if (!left.length) {
        const c = cost(order);
        if (c + 1e-6 < bestCost) {
          bestCost = c;
          best = [...order];
        }
        return;
      }
      for (const next of left) {
        order.push(next);
        place(left.filter((v) => v !== next));
        order.pop();
      }
    };
    place(Array.from({ length: n - 1 }, (_, i) => i + 2));
  }
  orderCache.set(key, best);
  return best;
}

/** Pins in rows that mirror around the middle of the engine: 0, 180, 180, 0 and so on. */
const mirrored = (rows: number, values: number[]): number[] =>
  Array.from({ length: rows }, (_, i) => {
    const fromEnd = Math.min(i, rows - 1 - i);
    return values[fromEnd % values.length]!;
  });

const rowOf = (d: Design, n: number): number => {
  const count = d.cylinders;
  if (d.layout === 'inline' || d.layout === 'vr') return n - 1;
  if (d.layout === 'w' || d.numbering === 'sequential') return n <= count / 2 ? n - 1 : n - 1 - count / 2;
  return Math.floor((n - 1) / 2);
};

const rowCount = (d: Design): number => {
  if (d.layout === 'inline' || d.layout === 'vr') return d.cylinders;
  if (d.layout === 'w') return d.cylinders / 2;
  return Math.ceil(d.cylinders / 2);
};

/** Picks firing turns so a given set of pins fires as evenly as it can. */
function spreadTurns(d: Design, pins: number[]): CrankThrow[] {
  const items = pins.map((pin, i) => ({ i, tdc: mod(axisAngle(d, i + 1) - pin, 360) })).sort((a, b) => a.tdc - b.tdc);
  const throws: CrankThrow[] = pins.map((pin) => ({ pin: CrankDegrees(pin), turn: 0 }));
  // Alternating turns along the sorted TDC list spaces the firings across both turns of the cycle.
  items.forEach((item, k) => {
    throws[item.i]!.turn = (k % 2) as 0 | 1;
  });
  return throws;
}

/** Every distinct order of a list that has repeats in it, with its first place kept: turning a whole crank changes nothing. */
function* arrangements(values: number[]): Generator<number[]> {
  const pool = new Map<number, number>();
  for (const v of values) pool.set(v, (pool.get(v) ?? 0) + 1);
  const out = [values[0]!];
  pool.set(values[0]!, pool.get(values[0]!)! - 1);
  function* place(): Generator<number[]> {
    if (out.length === values.length) {
      yield out;
      return;
    }
    for (const [v, left] of pool) {
      if (!left) continue;
      pool.set(v, left - 1);
      out.push(v);
      yield* place();
      out.pop();
      pool.set(v, left);
    }
  }
  yield* place();
}

/**
 * Sets of pin angles, one pin per row, that fire a two-bank engine evenly, in steps of 720/n. Each angle of the crank
 * takes two firings, a turn apart: from a pin on its own angle for the first bank, or from the pin the bank angle away.
 * @source engines/firing
 */
function evenPinSets(d: Design): number[][] {
  const n = d.cylinders;
  if (n % 2 === 1) return [];
  const step = 720 / n;
  const rows = n / 2;
  const across = mod(axisAngle(d, secondInRow(d)) - axisAngle(d, 1), 360) / step;
  if (Math.abs(across - Math.round(across)) > 1e-6) return [];
  const shift = Math.round(across) % rows;
  const sets: number[][] = [];
  // Turning the whole crank changes nothing, so a set that is another one turned is left out.
  const seen = new Set<string>();
  const count: number[] = [];
  // The pins at an angle and the pins the bank angle before it must make two. Fixing one angle fixes its whole ring.
  const fill = (slot: number): void => {
    if (slot === rows) {
      if (!count.every((c, h) => c + count[mod(h - shift, rows)]! === 2) || seen.has(count.join())) return;
      count.forEach((_, by) => seen.add(count.map((__, h) => count[(h + by) % rows]!).join()));
      sets.push(count.flatMap((c, h) => Array.from({ length: c }, () => h * step)));
      return;
    }
    for (let c = 0; c <= 2; c++) {
      const before = count[slot - shift];
      if (before !== undefined && before + c !== 2) continue;
      count[slot] = c;
      fill(slot + 1);
      count.length = slot;
    }
  };
  fill(0);
  return sets;
}

/** The cylinder that sits opposite cylinder 1 in its row. */
const secondInRow = (d: Design): number => Array.from({ length: d.cylinders }, (_, i) => i + 1).find((n) => n > 1 && rowOf(d, n) === 0) ?? 1;

/** Which of the two turns each pair of pistons at the same dead centre fires on: the choice that spreads neighbours apart. */
function pickTurns(d: Design, pins: number[]): CrankThrow[] {
  const dead = pins.map((pin, i) => Math.round(mod(axisAngle(d, i + 1) - pin, 360) * 1000));
  const pairs = [...new Set(dead)].map((tdc) => dead.flatMap((v, i) => (v === tdc ? [i] : [])));
  let best: CrankThrow[] = [];
  let bestCost = Infinity;
  for (let mask = 0; mask < 2 ** (pairs.length - 1); mask++) {
    const throws: CrankThrow[] = pins.map((pin) => ({ pin: CrankDegrees(pin), turn: 0 }));
    pairs.forEach(([a, b], k) => {
      const flipped = k > 0 && (mask >> (k - 1)) & 1;
      throws[flipped ? a! : b!]!.turn = 1;
    });
    const cost = neighbourCost(firingFromCrank(d, throws).order);
    if (cost < bestCost - 1e-9) {
      bestCost = cost;
      best = throws;
    }
  }
  return best;
}

/** The same crank, turned so that the cycle starts with cylinder 1 firing. @source engines/firing */
function fromFirst(d: Design, throws: CrankThrow[]): CrankThrow[] {
  const fires = throws.map((t, i) => mod(axisAngle(d, i + 1) - t.pin, 360) + t.turn * 360);
  return fires.map((f, i) => {
    const fire = mod(f - fires[0]!, 720);
    return { pin: CrankDegrees(mod(axisAngle(d, i + 1) - fire, 360)), turn: fire >= 360 ? 1 : 0 };
  });
}

interface SharedPins {
  throws: CrankThrow[];
  cost: number;
}

const sharedCache = new Map<string, SharedPins | null>();

/**
 * The best crank with both rods of a row on one pin, found by trying every arrangement of its pins, or null when no
 * such crank fires evenly. A V180 gets one anyway: its pins are then spread evenly and only the firings are uneven.
 */
function sharedPins(design: Design): SharedPins | null {
  // The exact angle, not the order's step of five degrees: a degree off, shared pins no longer fire evenly.
  const d = nominal(design);
  const rows = rowCount(d);
  if (d.cylinders !== rows * 2) return null;
  const key = layoutKey(d);
  const cached = sharedCache.get(key);
  if (cached !== undefined) return cached;
  const evenly = evenPinSets(d);
  const sets = evenly.length ? evenly : d.layout === 'flatvee' ? [Array.from({ length: rows }, (_, i) => (i * 360) / rows)] : [];
  const zOf = positions(d);
  const cylinders = Array.from({ length: d.cylinders }, (_, i) => i + 1);
  const degrees = cylinders.map((n) => axisAngle(d, n));
  const alphas = degrees.map((a) => a * RAD_PER_DEG);
  const row = cylinders.map((n) => rowOf(d, n));
  let best: number[] | null = null;
  let bestCost = Infinity;
  for (const set of sets) {
    for (const byRow of arrangements(set)) {
      const cost = shakeCost(alphas, degrees.map((a, i) => a - byRow[row[i]!]!), zOf, d.stroke / 2 / d.rodLength);
      if (cost < bestCost - 1e-6) {
        bestCost = cost;
        best = row.map((r) => byRow[r]!);
      }
    }
  }
  const found = best && { throws: fromFirst(d, evenly.length ? pickTurns(d, best) : spreadTurns(d, best)), cost: bestCost };
  sharedCache.set(key, found);
  return found;
}

/** Even firing with the least shake. Two rods share a pin where that costs no balance, and always in a V180, which is built so. @source engines/firing */
function evenPreset(design: Design): CrankThrow[] {
  if (!['vee', 'flatvee'].includes(design.layout)) return evenThrows(design, balancedOrder(design));
  // Both are weighed on the same nominal engine; the pins themselves follow from the angles alone.
  const d = nominal(design);
  const shared = sharedPins(d);
  if (shared && d.layout === 'flatvee') return shared.throws;
  const free = evenThrows(d, balancedOrder(d));
  if (!shared) return free;
  const alphas = free.map((_, i) => axisAngle(d, i + 1) * RAD_PER_DEG);
  const freeCost = shakeCost(alphas, free.map((t, i) => axisAngle(d, i + 1) - t.pin), positions(d), d.stroke / 2 / d.rodLength);
  return shared.cost <= freeCost + 0.02 ? shared.throws : free;
}

/** Fills the crank table for a preset. `custom` keeps what is there. @source engines/firing */
export function crankForPreset(d: Design, preset: CrankPreset): CrankThrow[] {
  const n = d.cylinders;
  switch (preset) {
    case 'even':
      return evenPreset(d);
    case 'flat': {
      const rows = rowCount(d);
      const pins = mirrored(rows, [0, 180]);
      return spreadTurns(d, Array.from({ length: n }, (_, i) => pins[rowOf(d, i + 1)]!));
    }
    case 'cross': {
      const rows = rowCount(d);
      const pins = Array.from({ length: rows }, (_, i) => {
        const sequence = [0, 90, 270, 180];
        return sequence[i % 4]!;
      });
      return spreadTurns(d, Array.from({ length: n }, (_, i) => pins[rowOf(d, i + 1)]!));
    }
    case 'bigbang': {
      // Two groups of near-simultaneous firings, one per crank turn, with long silences between.
      const halves = Math.ceil(n / 2);
      const clump = 720 / n / 3;
      const throws: CrankThrow[] = Array.from({ length: n }, () => ({ pin: CrankDegrees(0), turn: 0 }));
      for (let k = 0; k < n; k++) {
        const nCyl = k + 1;
        const group = k < halves ? 0 : 1;
        const index = group === 0 ? k : k - halves;
        const fire = group * 360 + index * clump;
        throws[k] = { pin: CrankDegrees(mod(axisAngle(d, nCyl) - fire, 360)), turn: group };
      }
      return throws;
    }
    case 'custom':
      return d.throws.length === n ? d.throws : evenPreset(d);
  }
}

/** Where a pin stands on the crank drawn end-on, as a unit vector from its axis. */
export const pinVector = (pin: CrankDegrees): [number, number] => [Math.sin(pin * RAD_PER_DEG), Math.cos(pin * RAD_PER_DEG)];
