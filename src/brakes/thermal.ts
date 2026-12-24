// The heat of one wheel's brake: where the braked power goes, how hot the disc, the pads, the calliper and its fluid
// get, and how they give the heat away.
//
// The disc. The rubbing faces take the power, and it soaks through the iron: explicit one-dimensional conduction
// through one cheek in 8 nodes (both cheeks count as one, since they heat alike), the last node on the side of the
// vanes. Behind the ring stand the hat, on a neck of iron, and the hub with the wheel rim bolted to it. A drum is the
// same with one wall, rubbed on its inside and cooled on its outside.
//
// The pads. Friction makes the heat between the pad and the disc, both at one temperature there, so what the pad takes
// is what goes down its lining: nothing at first, a settled share later. From the pad it goes through the pistons into
// the calliper, and from the calliper into the fluid, which stands still in it.
//
// The air. Convection from the vanes, the inner and the outer face follows the table of a dissertation at Chalmers
// (CFD of a 366 × 28 mm disc by the speed of the wheel and the temperature of the surface), times one factor for the
// flow in a wheelhouse. A wheel that stands has natural convection alone, and the two join by their cubes. Hot faces
// radiate. A solid disc has no vanes and nothing else is different.
//
// The constants are global. Those fitted on the measurements of Volvo's Alpine Descent stand in FITTED; what each was
// fitted on and everything's status is in docs/brake-model.md, under heat. None belongs to a car.
//
// No DOM, no t(). step() allocates nothing: the worklet calls it.

import { clampArea } from './friction.ts';
import type { DiscFace, DiscMaterial, WheelBrake } from './spec.ts';
import { Celsius, J, KELVIN_AT_0C, Kg, M, M2, RadS, S, W } from './units.ts';

/** Straight lines in the temperature, °C: conductivity k0 + k1·T, W/(m·K), and specific heat c0 + c1·T, J/(kg·K). */
export interface HeatMaterial {
  density: number;
  k0: number;
  k1: number;
  c0: number;
  c1: number;
}

/**
 * Iron: le Gigan's tables (Chalmers), the conductivity of GJL 150, and the heat from the least squares through the
 * means of grey iron from 0–300 to 0–700 °C. Carbon-ceramic: the same thesis at room temperature; how its heat grows
 * is an estimate, and its conductivity is held.
 */
export const DISC_MATERIALS: Readonly<Record<DiscMaterial, HeatMaterial>> = {
  /** @source brakes/iron-heat */
  iron: { density: 7250, k0: 53.5, k1: -0.01, c0: 407, c1: 0.494 },
  /** @source brakes/ceramic-heat */
  'carbon-ceramic': { density: 2450, k0: 40, k1: 0, c0: 786, c1: 0.7 },
};

/** Constants fitted on one experiment, the Alpine Descent of Volvo, and never per car. @source brakes/disc-fit */
export const FITTED = {
  /** Forced convection in a wheelhouse over the stand's of the table. */
  wheelhouse: 1.3,
  /** Natural convection of a wheel that stands, W/(m²·K) at 1 K over the air; it grows with the fourth root. */
  natural: 1.33,
  /** Iron between the ring and the hat: the thickness of the neck over its length. */
  neck: 0.205,
  /** The hub with the knuckle's bearing and the wheel rim: its heat, J/K, and the area that the air cools, m². */
  hubHeat: 8000,
  hubArea: 1.5,
  /** Down the lining, W/(m²·K) of the pads' area. */
  lining: 160,
  /** From the pads through the pistons into the calliper, W/(m²·K) of the pistons' area. */
  pistons: 400,
  /** The calliper: its heat, J/K, and the area that the air cools, m². */
  calliperHeat: 2700,
  calliperArea: 0.13,
  /** From the calliper into the fluid that stands in it, W/K. */
  fluid: 0.68,
} as const;

/** Emissivity of a rubbed iron face: the middle of the 0.4–0.7 that le Gigan's survey gives for drag braking. @source brakes/disc-radiation */
export const EMISSIVITY = 0.55;
/** @source brakes/disc-radiation */
const STEFAN = 5.67e-8;
/** What ducts to the discs add to the forced convection [estimate]. @source brakes/disc-parts */
export const DUCT_FACTOR = 1.5;

/** What a hat of another metal on bobbins lets through, over a neck of iron [estimate]. @source brakes/disc-parts */
const TWO_PIECE_NECK = 0.35;
/** Heat of a hat: of iron, or of aluminium, J/K; and its area in the air, m² [estimates]. @source brakes/disc-parts */
const HAT_HEAT = { 'one-piece': 1000, 'two-piece': 900 } as const;
/** @source brakes/disc-parts */
const HAT_AREA = 0.07;
/** The bolted joint between the hat and the hub, W/K [estimate]. @source brakes/disc-parts */
const HUB_JOINT = 25;
/** Lining and backing plate of a pad, J/K per m² of its area: 10 mm at 2.5 g/cm³ and 6 mm of steel [estimate]. @source brakes/disc-parts */
const PAD_HEAT = 47_000;
/** The fluid that stands in one calliper: 40 cm³, J/K [estimate]. @source brakes/disc-parts */
const FLUID_HEAT = 100;

/** Channel between the cheeks that the vanes fill, along the circle and along the radius, read off the drawing of the table's disc. @source brakes/disc-parts */
const VANE_PITCH_SHARE = 0.4;
/** @source brakes/disc-parts */
const VANE_REACH = 0.75;
/** Share of the channel between the cheeks that is iron. */
export const VANE_IRON = VANE_PITCH_SHARE * VANE_REACH;

/** How the faces are worked: more area to the air and less iron [estimates]. What the edges do to the pad is in friction.ts. @source brakes/disc-parts */
const FACE_WORK: Readonly<Record<DiscFace, { area: number; mass: number }>> = {
  plain: { area: 1, mass: 1 },
  drilled: { area: 1.1, mass: 0.96 },
  dimpled: { area: 1.04, mass: 0.98 },
  grooved: { area: 1.02, mass: 0.99 },
};

/** Drum: the wall behind the lining, and what the path from the shoe to the wheel cylinder lets through over a piston on a pad [estimates]. @source brakes/disc-parts */
const DRUM_WALL_M = 0.009;
/** @source brakes/disc-parts */
const SHOE_PATH = 0.2;

// Convection coefficients of a ventilated disc, W/(m²·K) (Chandrasekar, Chalmers 2026, tables A.6 and A.4). By the speed
// of the wheel at a surface of 500 °C, and how much more or less at another temperature, at 30 and at 180 km/h. The
// thesis has the wheel turn 213.63 min⁻¹ at 30 km/h; the disc knows its own turning only.
/** @source brakes/disc-wind */
const TABLE_OMEGA = [30, 80, 130, 180, 230, 280].map((kmh) => ((213.63 * Math.PI) / 30) * (kmh / 30));
/** @source brakes/disc-wind */
const TABLE_500 = {
  vanes: [19.21, 42.95, 59.7, 75.42, 88.48, 100.65],
  inner: [18.33, 30.14, 40.96, 51.44, 60.34, 68.45],
  outer: [14.28, 23.12, 31.45, 39.6, 45.81, 52.7],
} as const;
/** @source brakes/disc-wind */
const TABLE_SLOW = {
  vanes: [27.11, 26.46, 25.03, 23.47, 21.24, 19.21, 17.09, 15.01, 13.19],
  inner: [20.12, 20.19, 19.8, 19.19, 18.39, 18.33, 18.32, 17.99, 17.73],
  outer: [17.07, 17.67, 17.03, 16.35, 14.97, 14.28, 13.72, 13.59, 13.61],
} as const;
/** @source brakes/disc-wind */
const TABLE_FAST = {
  vanes: [78.03, 77.93, 78.33, 77.09, 77.12, 75.42, 72.0, 69.53, 65.78],
  inner: [63.25, 60.81, 58.22, 55.19, 53.71, 51.44, 49.14, 48.14, 45.37],
  outer: [50.24, 47.71, 44.8, 43.7, 40.23, 39.6, 37.73, 35.43, 35.64],
} as const;
export type CooledSurface = keyof typeof TABLE_500;

const SLOW = TABLE_OMEGA[0]!;
const FAST = TABLE_OMEGA[3]!;
const last = TABLE_OMEGA.length - 1;

/** The table at 500 °C by the turning of the wheel: straight between its speeds, by the power law of the nearest two past its ends. @source brakes/disc-wind */
function atSpeed(row: readonly number[], w: number): number {
  let i = 0;
  while (i < last - 1 && w > TABLE_OMEGA[i + 1]!) i++;
  const from = TABLE_OMEGA[i]!;
  const to = TABLE_OMEGA[i + 1]!;
  if (w >= SLOW && w <= to) return row[i]! + ((row[i + 1]! - row[i]!) * (w - from)) / (to - from);
  return row[i]! * (w / from) ** (Math.log(row[i + 1]! / row[i]!) / Math.log(to / from));
}

/** A column of the table by the temperature: rows at 30, 100, 200 … 800 °C, held past its ends. @source brakes/disc-wind */
function atTemperature(row: readonly number[], temp: number): number {
  if (temp <= 30) return row[0]!;
  if (temp < 100) return row[0]! + ((row[1]! - row[0]!) * (temp - 30)) / 70;
  const at = Math.min(7, temp / 100 - 1);
  const i = Math.min(6, Math.floor(at));
  return row[i + 1]! + (row[i + 2]! - row[i + 1]!) * (at - i);
}

/** Between the table's two columns by temperature, 0 at 30 km/h and 1 at 180. */
const columnMix = (w: number): number => Math.min(1, Math.max(0, (w - SLOW) / (FAST - SLOW)));

/** How the convection of a surface stands at a temperature over that at 500 °C. */
function heatFactor(surface: CooledSurface, mix: number, temp: number): number {
  const slow = atTemperature(TABLE_SLOW[surface], temp) / TABLE_500[surface][0];
  const fast = atTemperature(TABLE_FAST[surface], temp) / TABLE_500[surface][3];
  return slow + (fast - slow) * mix;
}

/** Forced convection on the table's stand, W/(m²·K), of a wheel that turns at omega, at the temperature of the surface. @source brakes/disc-wind */
export function forcedConvection(surface: CooledSurface, omega: RadS, temp: Celsius): number {
  const w = Math.abs(omega);
  return w > 0 ? atSpeed(TABLE_500[surface], w) * heatFactor(surface, columnMix(w), temp) : 0;
}

/** What the heat model reads of a brake: masses, areas and paths. */
export interface HeatBody {
  material: HeatMaterial;
  /** The ring of a disc with its vanes, or the wall of a drum. */
  mass: Kg;
  /** How deep the heat goes from the rubbed face: a cheek, half of a solid disc, a drum's wall. */
  depth: M;
  /** Rubbed area, both faces of a disc together. */
  rubbed: M2;
  /** The air has only the back of the rubbed wall: a drum. */
  cooledBehind: boolean;
  /** Surfaces the air cools; a solid disc has no vanes, a drum only its outside. */
  vanes: M2;
  inner: M2;
  outer: M2;
  edge: M2;
  /** From the ring into the hat, W/K. */
  neckWK: number;
  hatHeatJK: number;
  /** Both pads or shoes: their heat, J/K, and what they let through, W/K, from the face and on into the calliper. */
  padHeatJK: number;
  liningWK: number;
  pistonWK: number;
}

const ringArea = (outer: number, inner: number): number => (Math.PI * (outer * outer - inner * inner)) / 4;

/** @source brakes/disc-heat */
export function heatBody(brake: WheelBrake): HeatBody {
  if (brake.kind === 'drum') {
    const material = DISC_MATERIALS.iron;
    const outside = 2 * Math.PI * (brake.radiusM + DRUM_WALL_M) * brake.widthM;
    const arc = ((brake.arcDeg[1] - brake.arcDeg[0]) * Math.PI) / 180;
    const linings = 2 * arc * brake.radiusM * brake.widthM;
    return {
      material,
      mass: Kg(material.density * 2 * Math.PI * (brake.radiusM + DRUM_WALL_M / 2) * DRUM_WALL_M * brake.widthM),
      depth: M(DRUM_WALL_M),
      rubbed: M2(2 * Math.PI * brake.radiusM * brake.widthM),
      cooledBehind: true,
      vanes: M2(0),
      inner: M2(0),
      outer: M2(outside),
      edge: M2(0),
      neckWK: material.k0 * Math.PI * 2 * brake.radiusM * FITTED.neck,
      hatHeatJK: HAT_HEAT['one-piece'],
      padHeatJK: PAD_HEAT * linings,
      liningWK: FITTED.lining * linings,
      pistonWK: (FITTED.pistons * SHOE_PATH * 2 * Math.PI * brake.cylinderM ** 2) / 4,
    };
  }
  const material = DISC_MATERIALS[brake.material];
  const work = FACE_WORK[brake.face];
  const face = ringArea(brake.outerM, brake.innerM);
  const vented = brake.vanes > 0;
  const channel = vented ? brake.thicknessM - 2 * brake.cheekM : 0;
  const filled = vented ? VANE_IRON : 0;
  const vaneLength = (VANE_REACH * (brake.outerM - brake.innerM)) / 2;
  return {
    material,
    mass: Kg(material.density * face * (2 * brake.cheekM + filled * channel) * work.mass),
    depth: brake.cheekM,
    rubbed: M2(2 * face),
    cooledBehind: false,
    vanes: M2(vented ? 2 * face * (1 - filled) + 2 * brake.vanes * vaneLength * channel : 0),
    inner: M2(face * work.area),
    outer: M2(face * work.area),
    edge: M2(Math.PI * brake.outerM * 2 * brake.cheekM),
    neckWK: DISC_MATERIALS.iron.k0 * Math.PI * brake.innerM * FITTED.neck * (brake.hat === 'two-piece' ? TWO_PIECE_NECK : 1),
    hatHeatJK: HAT_HEAT[brake.hat],
    padHeatJK: PAD_HEAT * 2 * brake.padAreaM2,
    liningWK: FITTED.lining * 2 * brake.padAreaM2,
    // A floating calliper presses with the piston of one side and touches the other pad with its fingers.
    pistonWK: FITTED.pistons * 2 * clampArea(brake.calliper),
  };
}

export interface HeatOptions {
  air?: Celsius;
  /** All start at this temperature; the air's by default. */
  start?: Celsius;
  /** Times the forced convection of the disc: DUCT_FACTOR for ducts. A drum is closed, and they give it nothing. */
  airflow?: number;
  /** No heat leaves for the air: what the brake alone would take up. */
  insulated?: boolean;
  /** The channels are stopped up: no air through the vanes, the same iron. */
  blockedVanes?: boolean;
  /** Nodes through the cheek. */
  nodes?: number;
}

/** Where the disc's heat goes, W; positive away from the ring. */
export interface HeatFlows {
  vanes: W;
  inner: W;
  outer: W;
  /** The rim of the ring and the hat. */
  rest: W;
  radiation: W;
  /** Through the neck into the hat, and from the hat into the hub and the wheel. */
  hub: W;
  /** Down the pads' linings. */
  pads: W;
  /** From the calliper into the fluid. */
  fluid: W;
}

/** @source brakes/disc-heat */
const NODES = 8;
/** Of the longest step at which the explicit scheme does not swing. @source brakes/disc-heat */
const STEP_MARGIN = 0.75;
/** Below this the wheel counts as standing. @source brakes/disc-heat */
const STANDING = 0.05;

/**
 * What the bulk temperature of an iron disc says, °C. The paints on its edge change for good at these, and the window is
 * where a disc works all lap long (AP Racing); past `judder` the iron itself changes (a patent's 650–700).
 * @source brakes/disc-paint
 */
export const DISC_LIMITS = {
  paint: { green: Celsius(430), orange: Celsius(560), red: Celsius(610) },
  window: { from: Celsius(400), to: Celsius(600) },
  judder: Celsius(650),
} as const;

/** The heat of one wheel's brake. @source brakes/disc-heat, brakes/disc-radiation */
export class HeatedBrake {
  readonly body: HeatBody;
  readonly air: Celsius;
  /** The longest step the scheme is stable at; step() divides longer ones by itself. */
  readonly stableStep: S;
  /** Of the last step. */
  readonly flows: HeatFlows = { vanes: W(0), inner: W(0), outer: W(0), rest: W(0), radiation: W(0), hub: W(0), pads: W(0), fluid: W(0) };

  /** °C, from the rubbed face inwards. */
  private readonly ring: Float64Array;
  private hatC: number;
  private hubC: number;
  private padC: number;
  private calliperC: number;
  private fluidC: number;
  /** Into the disc through the rubbed faces at the last step, W: the face is hotter than its node by it. */
  private intoDisc = 0;
  private peak: number;

  private windOmega = 0;
  private windMix = 0;
  private windVanes = 0;
  private windInner = 0;
  private windOuter = 0;

  private readonly airflow: number;
  private readonly insulated: boolean;
  /** Area of the vanes with air in it, m². */
  private readonly vaneArea: number;
  private readonly nodeMass: number;
  private readonly nodeDepth: number;

  constructor(brake: WheelBrake, options: HeatOptions = {}) {
    this.body = heatBody(brake);
    this.air = options.air ?? Celsius(20);
    this.airflow = brake.kind === 'drum' ? 1 : (options.airflow ?? 1);
    this.insulated = options.insulated ?? false;
    this.vaneArea = options.blockedVanes ? 0 : this.body.vanes;
    const nodes = options.nodes ?? NODES;
    const start = options.start ?? this.air;
    this.ring = new Float64Array(nodes).fill(start);
    this.hatC = this.hubC = this.padC = this.calliperC = this.fluidC = this.peak = start;
    this.nodeMass = this.body.mass / nodes;
    this.nodeDepth = this.body.depth / nodes;
    // Two neighbours pull at an inner node; iron conducts best and holds least when cold.
    const { k0, c0 } = this.body.material;
    this.stableStep = S((STEP_MARGIN * this.nodeMass * c0 * this.nodeDepth) / (2 * k0 * this.body.rubbed));
  }

  /** Temperature of the rubbed face, which the pad feels. */
  get surface(): Celsius {
    return (this.ring[0]! + this.intoDisc * this.faceResistance()) as Celsius;
  }

  /** Mean of the ring: what the warnings and the paint go by. */
  get bulk(): Celsius {
    let sum = 0;
    for (let i = 0; i < this.ring.length; i++) sum += this.ring[i]!;
    return (sum / this.ring.length) as Celsius;
  }

  /** The hottest the ring has been: a paint that has changed does not change back. */
  get hottest(): Celsius {
    return Math.max(this.peak, this.bulk) as Celsius;
  }

  get hat(): Celsius {
    return this.hatC as Celsius;
  }

  get hub(): Celsius {
    return this.hubC as Celsius;
  }

  get pad(): Celsius {
    return this.padC as Celsius;
  }

  get calliper(): Celsius {
    return this.calliperC as Celsius;
  }

  get fluid(): Celsius {
    return this.fluidC as Celsius;
  }

  /** Temperature at a depth from the rubbed face, 0 … 1 of the cheek, for the drawing. */
  through(share: number): Celsius {
    const at = Math.min(1, Math.max(0, share)) * this.ring.length - 0.5;
    if (at < 0) return (this.surface + (this.ring[0]! - this.surface) * (at + 0.5) * 2) as Celsius;
    const i = Math.min(this.ring.length - 2, Math.floor(at));
    return (this.ring[i]! + (this.ring[i + 1]! - this.ring[i]!) * Math.min(1, at - i)) as Celsius;
  }

  /** Heat in all the parts over that at 0 °C. */
  get stored(): J {
    const { c0, c1 } = this.body.material;
    let sum = 0;
    for (let i = 0; i < this.ring.length; i++) sum += this.nodeMass * this.ring[i]! * (c0 + (c1 / 2) * this.ring[i]!);
    return J(sum + this.body.hatHeatJK * this.hatC + FITTED.hubHeat * this.hubC + this.body.padHeatJK * this.padC + FITTED.calliperHeat * this.calliperC + FLUID_HEAT * this.fluidC);
  }

  /** `power` is what the pads take from the wheel, its torque times its speed; `omega` is that speed. */
  step(power: W, omega: RadS, dt: S): void {
    const parts = Math.max(1, Math.ceil(dt / this.stableStep - 1e-9));
    const h = dt / parts;
    this.turnTo(omega);
    for (let i = 0; i < parts; i++) this.advance(power, h);
  }

  private faceResistance(): number {
    const { k0, k1 } = this.body.material;
    return this.nodeDepth / (2 * (k0 + k1 * this.ring[0]!) * this.body.rubbed);
  }

  /** The table's speeds are looked up once for all the surfaces and parts of a step. */
  private turnTo(omega: number): void {
    const w = Math.abs(omega);
    if (w === this.windOmega) return;
    this.windOmega = w;
    this.windMix = columnMix(w);
    const still = w < STANDING;
    this.windVanes = still ? 0 : atSpeed(TABLE_500.vanes, w);
    this.windInner = still ? 0 : atSpeed(TABLE_500.inner, w);
    this.windOuter = still ? 0 : atSpeed(TABLE_500.outer, w);
  }

  /** Convection of a surface, W/(m²·K): the wheel's wind and the hot air's own rise, joined by their cubes. */
  private convection(surface: CooledSurface, wind: number, temp: number, airflow: number): number {
    const natural = FITTED.natural * Math.sqrt(Math.sqrt(Math.abs(temp - this.air)));
    if (wind === 0) return natural;
    const forced = FITTED.wheelhouse * airflow * wind * heatFactor(surface, this.windMix, temp);
    return Math.cbrt(forced * forced * forced + natural * natural * natural);
  }

  private advance(power: number, dt: number): void {
    const { body, ring, flows, air } = this;
    const { k0, k1, c0, c1 } = body.material;
    const n = ring.length;
    const open = this.insulated ? 0 : 1;
    const face = ring[0]!;
    const back = ring[n - 1]!;
    const skin = body.cooledBehind ? back : face;

    // The pad and the disc meet at one temperature: face + q·R of the disc's own share q, and the rest goes down the lining.
    const resistance = this.faceResistance();
    const into = (power - body.liningWK * (face - this.padC)) / (1 + body.liningWK * resistance);
    this.intoDisc = into;
    const pads = power - into;

    const inner = open * this.convection('inner', this.windInner, skin, this.airflow) * body.inner * (skin - air);
    const outerH = this.convection('outer', this.windOuter, skin, this.airflow);
    const outer = open * outerH * body.outer * (skin - air);
    const vanes = this.vaneArea > 0 ? open * this.convection('vanes', this.windVanes, back, this.airflow) * this.vaneArea * (back - air) : 0;
    const edge = open * outerH * body.edge * (skin - air);
    const kelvin = skin + KELVIN_AT_0C;
    const airKelvin = air + KELVIN_AT_0C;
    const radiation = open * EMISSIVITY * STEFAN * (body.inner + body.outer + body.edge) * (kelvin ** 4 - airKelvin ** 4);
    let sum = 0;
    for (let i = 0; i < n; i++) sum += ring[i]!;
    const mean = sum / n;
    if (mean > this.peak) this.peak = mean;
    const neck = body.neckWK * (mean - this.hatC);
    const hatAir = open * outerH * HAT_AREA * (this.hatC - air);
    // The hat is bolted flat to the hub, so the neck is the way's resistance and this joint a small one.
    const hub = HUB_JOINT * (this.hatC - this.hubC);
    const hubAir = open * this.convection('outer', this.windOuter, this.hubC, 1) * FITTED.hubArea * (this.hubC - air);
    const pistons = body.pistonWK * (this.padC - this.calliperC);
    const calliperAir = open * this.convection('outer', this.windOuter, this.calliperC, this.airflow) * FITTED.calliperArea * (this.calliperC - air);
    const fluid = FITTED.fluid * (this.calliperC - this.fluidC);

    // The neck stands on the inner edge of the whole ring, so every node gives it the same.
    const each = -neck / n;
    const skinLoss = inner + outer + edge + radiation;
    let fromLeft = body.cooledBehind ? into : into - skinLoss;
    const behind = body.cooledBehind ? skinLoss : vanes;
    for (let i = 0; i < n; i++) {
      const t = ring[i]!;
      let toRight = behind;
      if (i < n - 1) {
        const next = ring[i + 1]!;
        toRight = ((k0 + (k1 * (t + next)) / 2) * body.rubbed * (t - next)) / this.nodeDepth;
      }
      // The heat a kilogram takes over ΔT is c·ΔT + c1·ΔT²/2; solved for ΔT, so that no joule is lost to a c that moves.
      const q = (dt * (fromLeft - toRight + each)) / this.nodeMass;
      const c = c0 + c1 * t;
      ring[i] = t + (2 * q) / (c + Math.sqrt(c * c + 2 * c1 * q));
      fromLeft = toRight;
    }
    this.hatC += (dt * (neck - hatAir - hub)) / body.hatHeatJK;
    this.hubC += (dt * (hub - hubAir)) / FITTED.hubHeat;
    this.padC += (dt * (pads - pistons)) / body.padHeatJK;
    this.calliperC += (dt * (pistons - calliperAir - fluid)) / FITTED.calliperHeat;
    this.fluidC += (dt * fluid) / FLUID_HEAT;

    flows.vanes = vanes as W;
    flows.inner = inner as W;
    flows.outer = outer as W;
    flows.rest = (edge + hatAir) as W;
    flows.radiation = radiation as W;
    flows.hub = hub as W;
    flows.pads = pads as W;
    flows.fluid = fluid as W;
  }

  /** Everything the next step depends on, for the other thread's copy. */
  snapshot(): number[] {
    return [...this.ring, this.hatC, this.hubC, this.padC, this.calliperC, this.fluidC, this.intoDisc, this.peak];
  }

  restore(from: readonly number[]): void {
    const n = this.ring.length;
    for (let i = 0; i < n; i++) this.ring[i] = from[i]!;
    [this.hatC, this.hubC, this.padC, this.calliperC, this.fluidC, this.intoDisc, this.peak] = from.slice(n) as [number, number, number, number, number, number, number];
  }
}
