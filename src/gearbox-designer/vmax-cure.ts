// What would let a car on its rev limiter go faster (stage N4): the gearing the diagnosis names, worked out by the model
// itself instead of read off a rule. In one gear the top speed over the overall ratio has one peak, where the gear reaches
// the limiter just as the drag stops the car: a shorter gear runs into the limiter, a longer one runs out of pull. So some
// gear has to come to that ratio. A final drive moves all of them, and which way is no matter of the rule "short" or
// "long": the gear on the limiter comes there when it is lengthened, and the one after it when it is shortened. The nearest
// of the two inside the final drive's range is the advice. The other lever is the one ratio next to the limiter.
//
// Pure: the caller hands in its own top speed of a gear. No DOM, no text.

/** A number to set, and the top speed the car then has, km/h. */
export interface CureStep {
  value: number;
  kmh: number;
}

export interface VmaxCure {
  /** The final drive, where one in its range gains; by itself it is enough. */
  final: CureStep | null;
  /** The ratio of one gear: the one after the gear on the limiter, or top itself when that is the last. None for a direct gear. */
  ratio: (CureStep & { gear: number }) | null;
}

export interface CureInput {
  /** Forward gears, first first: each one's own ratio and its overall one. */
  gears: readonly { ratio: number; overall: number }[];
  /** The gear that locks the output to the input, counted from 1: its ratio is 1 and no setting moves it. 0: none. */
  directGear: number;
  finalDrive: number;
  finalRange: { min: number; max: number };
  /** The final drive a car asked for `ratio` gets: a pair in the gearbox's case has whole teeth. */
  cutFinal: (ratio: number) => number;
  /** The top speed now, km/h, and its gear, counted from 1. */
  vmaxKmh: number;
  vmaxGear: number;
  /** Top speed, km/h, in gear `i` (from 0) at another overall ratio. */
  topKmh: (i: number, overall: number) => number;
}

/** A gain below this is nothing to advise, km/h [our choice: the figures show whole ones]. @source gearboxes/gearing-cure */
const WORTH_KMH = 0.5;
/**
 * A gear's own ratio has to gain this share, for the teeth of its pair miss the number asked for by up to about as much [our choice].
 * @source gearboxes/gearing-cure
 */
const WORTH_RATIO = 0.01;
/**
 * How far apart the final drives of two neighbouring pairs of teeth lie at most: a tooth more on the wheel of the largest bevel pinion.
 * @source gearboxes/gearing-cure
 */
const NEXT_PAIR = 0.08;
/** The levers' step, so that the number named can be set: hundredths. */
const STEPS = 100;
/** The longest gear looked at, as a share of the one on the limiter. @source gearboxes/gearing-cure */
const LONGEST = 0.3;

/**
 * Overall ratio at which a gear is fastest, at or longer than the one it has on the limiter: a golden-section search for the one peak.
 * @source gearboxes/gearing-cure
 */
function fastest(i: number, now: number, topKmh: CureInput['topKmh']): number {
  const PHI = 0.618;
  let [a, b] = [now * LONGEST, now];
  let [x, y] = [b - PHI * (b - a), a + PHI * (b - a)];
  let [fx, fy] = [topKmh(i, x), topKmh(i, y)];
  while (b - a > 1e-3 * now) {
    if (fx < fy) {
      a = x;
      [x, fx] = [y, fy];
      y = a + PHI * (b - a);
      fy = topKmh(i, y);
    } else {
      b = y;
      [y, fy] = [x, fx];
      x = b - PHI * (b - a);
      fx = topKmh(i, x);
    }
  }
  return (a + b) / 2;
}

/** The gearing that lets a car held by its limiter in `vmaxGear` go faster; null when nothing gains, for it is as fast as its power. */
export function vmaxCure({ gears, directGear, finalDrive, finalRange, cutFinal, vmaxKmh, vmaxGear, topKmh }: CureInput): VmaxCure | null {
  const k = vmaxGear - 1;
  const best = fastest(k, gears[k]!.overall, topKmh);
  const rounded = (x: number): number => Math.round(x * STEPS) / STEPS;

  const near = gears
    .flatMap(({ overall }, i) => {
      const value = rounded((finalDrive * best) / overall);
      // Whole teeth may land the asked ratio on the wrong side of the peak: then a neighbouring pair is the better one.
      const tries = cutFinal(value) === value ? [value] : [value, rounded(value - NEXT_PAIR), rounded(value + NEXT_PAIR)];
      const inRange = tries.filter((fd) => fd >= finalRange.min && fd <= finalRange.max);
      const steps = inRange.map((fd) => ({ value: fd, kmh: topKmh(i, (overall * cutFinal(fd)) / finalDrive) }));
      return steps.sort((a, b) => b.kmh - a.kmh).slice(0, 1);
    })
    .filter((step) => step.kmh > vmaxKmh + WORTH_KMH)
    .sort((a, b) => Math.abs(Math.log(a.value / finalDrive)) - Math.abs(Math.log(b.value / finalDrive)))[0];
  // The final drive moves every gear, and a direct one, which loses less, may then be the fastest of them.
  const final = near ? { value: near.value, kmh: Math.max(...gears.map(({ overall }, i) => topKmh(i, (overall * cutFinal(near.value)) / finalDrive))) } : null;

  const j = Math.min(k + 1, gears.length - 1);
  const { ratio, overall } = gears[j]!;
  const value = rounded((ratio * best) / overall);
  const kmh = topKmh(j, (overall * value) / ratio);
  const next = j + 1 !== directGear && kmh > vmaxKmh * (1 + WORTH_RATIO) ? { gear: j + 1, value, kmh } : null;
  return final || next ? { final, ratio: next } : null;
}
