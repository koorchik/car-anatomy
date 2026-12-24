// Where a diesel's fuel and fire stand at a moment: the jets out of the injector's holes and the part of the gas that has
// burnt. Computed are how much fuel is in the jets (injected and not yet burnt), when each jet starts and ends, how far it
// has got (combustion/jet.ts) and how much of the space the fire holds. Drawn are the cone of a jet with the fuel thickest
// along its middle, the turn it takes down the bowl's wall (what a wall cuts off thickens the rest: the space always holds
// all of the fuel), and that the fire holds the places nearest to the jets.
//
// Pure: the shader (spray-volume.ts) has the same two fields, and the dots of the charge and the tests ask these. A frame
// makes nothing. Frame of the deck, scene units.

import { pistonTravel, type Chamber } from '../../combustion/chamber.ts';
import type { CycleRecord } from '../../combustion/cycle.ts';
import { HOLES } from '../../combustion/injector.ts';
import { JET_SPREAD, jetLength, LIQUID_LENGTH } from '../../combustion/jet.ts';
import type { CrankDegrees, KilogramsPerM3, Kilograms, Metres, Seconds } from '../../shared/units.ts';
import type { Bowl } from './bowl.ts';
import { signedAngle, type CylinderMoment } from './moment.ts';
import { smooth, UNITS } from './scale.ts';

/** Down from the horizontal, so that the jets meet the bowl's edge at TDC [estimate: usual for such a bowl]. */
const DIP = (16 * Math.PI) / 180;
/** The tip of the nozzle under the roof, and its radius. */
export const TIP = { y: -0.022, r: 0.022 } as const;
/** The jet's half-width where it leaves, scene units; it widens by JET_SPREAD from there. */
export const ROOT = 0.004;
/** The fuel over a jet's section falls off as exp(−STEEP·q²), q being the distance over the half-width: to a twentieth at
 *  the edge one sees. Past EDGE there is none. */
export const STEEP = 3;
export const EDGE = 1.2;
/** Along the jet it thins out as 1/(s + THIN): the same fuel spread over a wider section, but moving slower. */
export const THIN = 0.03;
/** Nothing burns so near the nozzle, scene units: the flame stands off it. */
export const LIFT = 0.06;
/** How the jet goes on after the wall: down along it and a little back. */
const DOWN = -0.96;
const BACK = -0.28;
/** So far down, of the bowl's depth. */
const DEEPEST = 0.8;

/** One injection's six jets: along each, the fuel lies between `from` and `to`, `dense` kg per scene unit³ at the scale of jetFuel(). */
export interface Jet {
  from: number;
  to: number;
  dense: number;
  /** In all six. */
  fuel: Kilograms;
}

/** A jet's fuel is summed by its own closed section out to NEAR, and past FAR over a grid of the space, walls and all. */
const NEAR = 0.04;
const FAR = 0.1;
const GRID = { r: 24, a: 8, y: 16 } as const;

const PROBES = 512;
const BINS = 96;
/** The field of the fire is binned up to here; past it lies the far edge of the bore. */
const FARTHEST = 12;

export class SprayShape {
  /** The pilot's and the main injection's. */
  readonly jets: readonly [Jet, Jet] = [{ from: 0, to: 0, dense: 0, fuel: 0 as Kilograms }, { from: 0, to: 0, dense: 0, fuel: 0 as Kilograms }];
  /** Where a jet meets the wall, along it. */
  wall = 0;
  /** The fire holds the gas whose fireField is less than this; 0 without fire. */
  reach = 0;
  /** Of the piston's crown (its rim), over the deck. */
  crownY = 0;
  /** Of a jet to the horizontal. */
  readonly cos = Math.cos(DIP);
  readonly sin = Math.sin(DIP);
  readonly down = DOWN;
  readonly back = BACK;
  private readonly chamber: Chamber;
  private readonly bowl: Bowl;
  private readonly bins = new Float64Array(BINS);
  /** What a `dense` of 1 would come to in the space, for either jet. */
  private readonly rooms = new Float64Array(2);
  private record: CycleRecord | null = null;
  private hole = 0 as Metres;
  /** Of the air at each injection's start. */
  private readonly air: [KilogramsPerM3, KilogramsPerM3] = [0 as KilogramsPerM3, 0 as KilogramsPerM3];

  constructor(chamber: Chamber, bowl: Bowl) {
    this.chamber = chamber;
    this.bowl = bowl;
  }

  setCycle(record: CycleRecord, hole: Metres): void {
    this.record = record;
    this.hole = hole;
    const { injection } = record.operating;
    if (!injection) return;
    [injection.pilot ?? injection, injection].forEach((shot, i) => {
      const at = ((Math.round(shot.start / record.step) % record.samples) + record.samples) % record.samples;
      this.air[i] = (record.mass[at]! / record.volume[at]!) as KilogramsPerM3;
    });
  }

  /** The jets and the fire at a moment, over a piston that stands `travel` under its TDC. */
  update(m: CylinderMoment): void {
    const { jets, record } = this;
    this.crownY = -this.bowl.squish - pistonTravel(this.chamber, m.angle) * UNITS;
    jets[0].fuel = jets[1].fuel = 0 as Kilograms;
    this.reach = 0;
    const injection = record?.operating.injection;
    if (!injection) return;
    this.wall = this.wayToWall();
    const angle = signedAngle(m.angle);
    const { pilot } = injection;
    // The pilot's fuel burns first, so what is burnt is taken from it before the main injection's.
    const injected = [0, 0];
    injected[0] = pilot ? Math.min(m.injected, pilot.share * record.sums.fuel) : 0;
    injected[1] = m.injected - injected[0];
    const fromPilot = Math.min(injected[0], m.burntFuel);
    this.put(jets[0], injected[0] - fromPilot, pilot ?? null, 0, angle);
    this.put(jets[1], Math.max(0, injected[1] - (m.burntFuel - fromPilot)), injection, 1, angle);
    if (jets[0].fuel > 0 || jets[1].fuel > 0) this.fill();
    this.reach = this.reachOf(m.fire);
  }

  private put(jet: Jet, fuel: number, shot: { start: CrankDegrees; duration: CrankDegrees } | null, i: 0 | 1, angle: number): void {
    const { record, wall } = this;
    jet.fuel = 0 as Kilograms;
    jet.dense = 0;
    jet.from = jet.to = 0;
    if (!shot || !record || fuel <= 1e-6 * record.sums.fuel || angle <= shot.start) return;
    const perSecond = 6 * record.operating.speed;
    const since = (angle - shot.start) / perSecond;
    const open = shot.duration / perSecond;
    const length = (t: number): number => jetLength(t as Seconds, open as Seconds, this.hole, this.air[i]!) * UNITS;
    // It ends short of the bowl's floor, and what is left of it after the injector has shut stays off the wall too.
    const most = wall + DEEPEST * this.bowl.depth;
    jet.to = Math.min(most, Math.max(0.01, length(since)));
    // Once the injector is shut the jet's root leaves it, as fast as its tip once did.
    jet.from = since > open ? Math.min(0.5 * jet.to, length(since - open)) : 0;
    jet.fuel = fuel as Kilograms;
  }

  /** Thickens the jets until the space holds just their fuel. */
  private fill(): void {
    const { jets, rooms, bowl, chamber, crownY, cos, sin, wall } = this;
    const [one, two] = jets;
    const longest = Math.max(one.to, two.to);
    rooms[0] = nearRoom(one);
    rooms[1] = nearRoom(two);
    if (longest > NEAR) {
      // A twelfth of the space, from the middle of a jet to halfway to the next, as far as the jets go.
      const wide = EDGE * (ROOT + JET_SPREAD * longest);
      const r1 = Math.min(chamber.radius * UNITS, TIP.r + cos * Math.min(wall, longest) + wide);
      const lowest = TIP.y - sin * Math.min(wall, longest) - Math.max(0, longest - wall) - wide;
      const dr = (r1 - TIP.r) / GRID.r;
      const da = Math.PI / HOLES / GRID.a;
      for (let i = 0; i < GRID.r; i++) {
        const r = TIP.r + (i + 0.5) * dr;
        const floor = Math.max(lowest, crownY - bowl.depthAt(r));
        const dy = -floor / GRID.y;
        const room = 2 * HOLES * r * dr * da * dy;
        for (let k = 0; k < GRID.a; k++) {
          const x = r * Math.cos((k + 0.5) * da);
          const z = r * Math.sin((k + 0.5) * da);
          for (let j = 0; j < GRID.y; j++) {
            const { s, q } = this.along(x, floor + (j + 0.5) * dy, z);
            if (s < NEAR || q > EDGE) continue;
            const here = room * jetFuel(s, q) * smooth(NEAR, FAR, s);
            rooms[0]! += here * jetEnds(one, s);
            rooms[1]! += here * jetEnds(two, s);
          }
        }
      }
    }
    for (let i = 0; i < 2; i++) jets[i]!.dense = rooms[i]! > 0 ? jets[i]!.fuel / rooms[i]! : 0;
  }

  /** Along a jet to the bowl's wall, or once the rim has sunk under it to the liner. */
  private wayToWall(): number {
    const { bowl, chamber, cos, sin, crownY } = this;
    const edge = bowl.radius * 0.985;
    const toBowl = (edge - TIP.r) / cos;
    const toLiner = Math.min((chamber.radius * UNITS * 0.97 - TIP.r) / cos, (TIP.y - (crownY - bowl.depth)) / sin);
    // The jet is as wide as the rim is thin to it: it goes over from one to the other as the rim passes.
    const over = crownY - (TIP.y - sin * toBowl);
    return toLiner + (toBowl - toLiner) * smooth(-0.05, 0.03, over);
  }

  /** How far a place is from the nearest jet, over the jet's half-width there, and how far along the jet. */
  along(x: number, y: number, z: number): { readonly s: number; readonly q: number } {
    const { cos, sin, wall } = this;
    const step = (2 * Math.PI) / HOLES;
    const turn = Math.atan2(z, x) + step / 2;
    const a = turn - step * Math.floor(turn / step) - step / 2;
    const r = Math.sqrt(x * x + z * z);
    const across = r * Math.sin(a);
    const X = r * Math.cos(a) - TIP.r;
    const Y = y - TIP.y;
    const s1 = Math.min(wall, Math.max(0, X * cos - Y * sin));
    const q1 = Math.sqrt((X - s1 * cos) ** 2 + (Y + s1 * sin) ** 2 + across * across) / (ROOT + JET_SPREAD * s1);
    const Xw = X - wall * cos;
    const Yw = Y + wall * sin;
    const s2 = Math.max(0, Xw * BACK + Yw * DOWN);
    const q2 = Math.sqrt((Xw - s2 * BACK) ** 2 + (Yw - s2 * DOWN) ** 2 + across * across) / (ROOT + JET_SPREAD * (wall + s2));
    if (q2 < q1) {
      this.found.s = wall + s2;
      this.found.q = q2;
    } else {
      this.found.s = s1;
      this.found.q = q1;
    }
    return this.found;
  }
  private readonly found = { s: 0, q: 0 };

  /** Fuel at a place, kg per scene unit³. */
  fuelAt(x: number, y: number, z: number): number {
    const { s, q } = this.along(x, y, z);
    let sum = 0;
    for (const jet of this.jets) if (jet.dense > 0) sum += jet.dense * jetEnds(jet, s) * jetFuel(s, q);
    return sum;
  }

  /** The order in which the fire takes the gas: the less, the sooner. */
  fireField(x: number, y: number, z: number): number {
    const { s, q } = this.along(x, y, z);
    return q + 5 * Math.max(0, 1 - s / LIFT);
  }

  burning(x: number, y: number, z: number): boolean {
    return this.reach > 0 && this.fireField(x, y, z) < this.reach;
  }

  /** The field's value that has this share of the space under it, by places spread evenly over all of the space. */
  private reachOf(share: number): number {
    if (share <= 0) return 0;
    if (share >= 0.999) return 1e3;
    const { bins, bowl, crownY } = this;
    const gap = -crownY;
    bins.fill(0);
    for (let i = 0; i < PROBES; i++) {
      const r = bowl.radiusOf((i + 0.5) / PROBES, gap);
      // Every sixth part of the bore is alike, and so are its two halves.
      const a = (((i * 0.6180339887) % 1) * Math.PI) / HOLES;
      const y = -((i * 0.7548776662) % 1) * (gap + bowl.depthAt(r));
      const f = this.fireField(r * Math.cos(a), y, r * Math.sin(a));
      bins[Math.min(BINS - 1, Math.floor((f / FARTHEST) * BINS))]!++;
    }
    let under = 0;
    for (let k = 0; k < BINS; k++) {
      const next = under + bins[k]! / PROBES;
      if (next >= share) return ((k + (share - under) / (next - under)) * FARTHEST) / BINS;
      under = next;
    }
    return FARTHEST;
  }
}

/** How the fuel lies in a jet: at s along it and q half-widths from its middle, for a `dense` of 1. */
export const jetFuel = (s: number, q: number): number => (q > EDGE ? 0 : Math.exp(-STEEP * q * q) / (s + THIN));

/** Its tip is a cloud, not a cut, and so is its end once the injector is shut. */
export function jetEnds(jet: Jet, s: number): number {
  if (s <= jet.from || s >= jet.to) return 0;
  const soft = SOFT * (jet.to - jet.from);
  return (1 - smooth(jet.to - soft, jet.to, s)) * (jet.from > 0 ? smooth(jet.from, jet.from + soft, s) : 1);
}
/** Of the jet's length. */
export const SOFT = 0.2;

/** What jetFuel() adds up to in all the jets near their holes, where no wall is: over the sections, and step by step along. */
function nearRoom(jet: Jet): number {
  const to = Math.min(FAR, jet.to);
  if (jet.fuel <= 0 || jet.from >= to) return 0;
  const across = (Math.PI * (1 - Math.exp(-STEEP * EDGE * EDGE))) / STEEP;
  const ds = (to - jet.from) / 24;
  let sum = 0;
  for (let i = 0; i < 24; i++) {
    const s = jet.from + (i + 0.5) * ds;
    sum += (jetEnds(jet, s) * (1 - smooth(NEAR, FAR, s)) * (ROOT + JET_SPREAD * s) ** 2 * ds) / (s + THIN);
  }
  return HOLES * across * sum;
}

/** Fuel nearer to the hole than this is still liquid, scene units. */
export const LIQUID = LIQUID_LENGTH * UNITS;
