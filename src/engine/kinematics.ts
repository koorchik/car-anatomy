// Pure geometry and timing. No rendering, no audio, safe to run anywhere.
//
// Conventions
//   Crank axis is Z, front of the engine is +Z, X is to the right seen from the front, Y is up.
//   The crank turns clockwise seen from the front. Angles are degrees, measured clockwise from +Y.
//   Crank pin of cylinder i sits at theta + pin_i. Piston i is at TDC when theta + pin_i = alpha_i.
//   phi_i = theta - fire_i is the cylinder's own cycle position: phi = 0 is TDC at ignition.

import { CrankDegrees, type CubicCentimetres, type Degrees, type Millimetres, RAD_PER_DEG } from '../shared/units.ts';
import type { EngineSpec, LayoutDef, ValveTiming } from './spec.ts';

export const mod = (a: number, m: number): number => ((a % m) + m) % m;

export interface Cylinder {
  /** 1-based cylinder number (for rotary engines: chamber index). */
  n: number;
  /** Index into Engine.banks. */
  bank: number;
  /** Cylinder axis angle from vertical, degrees. */
  alpha: Degrees;
  /** Position along the crank axis, mm. */
  z: Millimetres;
  /** Crank angle of this cylinder's firing TDC, 0..cycle. */
  fire: CrankDegrees;
  /** Crank pin angle, 0..360. */
  pin: CrankDegrees;
  /** Position in the firing order, 0-based. */
  orderIndex: number;
}

export interface Bank {
  /** Centre angle of the head on this bank. */
  alpha: Degrees;
  cylinders: number[];
}

export interface Throw {
  /** Pin angle, degrees. */
  angle: CrankDegrees;
  /** Centre along Z, mm. */
  z: Millimetres;
  /** Axial length of the pin, mm. */
  length: Millimetres;
  cylinders: number[];
}

export interface Engine {
  spec: EngineSpec;
  /** Crank degrees per complete cycle of one chamber. */
  cycle: CrankDegrees;
  cylinders: Cylinder[];
  banks: Bank[];
  throws: Throw[];
  /** Crank radius, mm. */
  r: Millimetres;
  /** Rod length, mm. */
  l: Millimetres;
  /** Distance from crank centre to the deck along a cylinder axis, mm. */
  deck: Millimetres;
  /** Rod big-end width, mm. */
  rodWidth: Millimetres;
  zMin: Millimetres;
  zMax: Millimetres;
  displacementCc: CubicCentimetres;
  /** Smallest and largest gap between successive firings. */
  intervals: CrankDegrees[];
  isRotary: boolean;
  timing: ValveTiming;
}

interface Slot {
  n: number;
  bank: number;
  alpha: Degrees;
  z: Millimetres;
}

const bankOf = (numbering: 'alternating' | 'sequential', n: number, count: number): 0 | 1 => {
  if (numbering === 'alternating') return n % 2 === 1 ? 0 : 1;
  return n <= count / 2 ? 0 : 1;
};

const rowOf = (numbering: 'alternating' | 'sequential', n: number, count: number): number => {
  if (numbering === 'alternating') return Math.floor((n - 1) / 2);
  return n <= count / 2 ? n - 1 : n - 1 - count / 2;
};

/** @source engines/layout-axes */
function placeCylinders(layout: LayoutDef, count: number, bore: number): { slots: Slot[]; banks: Bank[] } {
  const pitch = bore * 1.18;
  const stagger = bore * 0.15; // half a rod width between neighbours on one crank pin
  const slots: Slot[] = [];
  switch (layout.kind) {
    case 'inline': {
      for (let n = 1; n <= count; n++) {
        slots.push({ n, bank: 0, alpha: layout.tilt ?? (0 as Degrees), z: (((count + 1) / 2 - n) * pitch) as Millimetres });
      }
      return { slots, banks: [{ alpha: layout.tilt ?? (0 as Degrees), cylinders: slots.map((s) => s.n) }] };
    }
    case 'vee': {
      const rows = Math.ceil(count / 2);
      for (let n = 1; n <= count; n++) {
        const bank = bankOf(layout.numbering, n, count);
        const row = rowOf(layout.numbering, n, count);
        slots.push({
          n,
          bank,
          alpha: bank === 0 ? layout.bankA : layout.bankB,
          z: (((rows - 1) / 2 - row) * pitch + (bank === 0 ? stagger : -stagger)) as Millimetres,
        });
      }
      return {
        slots,
        banks: [
          { alpha: layout.bankA, cylinders: slots.filter((s) => s.bank === 0).map((s) => s.n) },
          { alpha: layout.bankB, cylinders: slots.filter((s) => s.bank === 1).map((s) => s.n) },
        ],
      };
    }
    case 'boxer': {
      // A boxer has one crank throw per cylinder, so opposite cylinders sit half a pitch apart.
      const half = pitch * 0.56;
      for (let n = 1; n <= count; n++) {
        const bank = bankOf(layout.numbering, n, count);
        const row = rowOf(layout.numbering, n, count);
        const index = row * 2 + bank;
        slots.push({ n, bank, alpha: (bank === 0 ? 90 : -90) as Degrees, z: (((count - 1) / 2 - index) * half) as Millimetres });
      }
      return {
        slots,
        banks: [
          { alpha: 90 as Degrees, cylinders: slots.filter((s) => s.bank === 0).map((s) => s.n) },
          { alpha: -90 as Degrees, cylinders: slots.filter((s) => s.bank === 1).map((s) => s.n) },
        ],
      };
    }
    case 'vr': {
      // Zig-zag: odd cylinders lean one way, even cylinders the other, sharing one head.
      const step = pitch * 0.56;
      for (let n = 1; n <= count; n++) {
        const odd = n % 2 === 1;
        slots.push({ n, bank: 0, alpha: (odd ? layout.narrow / 2 : -layout.narrow / 2) as Degrees, z: (((count + 1) / 2 - n) * step) as Millimetres });
      }
      return { slots, banks: [{ alpha: 0 as Degrees, cylinders: slots.map((s) => s.n) }] };
    }
    case 'w': {
      // Bank A carries the first half of the numbers, bank B the second, each one a VR.
      const perBank = count / 2;
      const step = pitch * 0.56;
      for (let n = 1; n <= count; n++) {
        const bank = n <= perBank ? 0 : 1;
        const index = bank === 0 ? n - 1 : n - 1 - perBank;
        const centre = bank === 0 ? -layout.between / 2 : layout.between / 2;
        const lean = index % 2 === 0 ? -layout.narrow / 2 : layout.narrow / 2;
        slots.push({
          n,
          bank,
          alpha: (centre + lean) as Degrees,
          z: (((perBank - 1) / 2 - index) * step + (bank === 0 ? stagger * 0.7 : -stagger * 0.7)) as Millimetres,
        });
      }
      return {
        slots,
        banks: [
          { alpha: (-layout.between / 2) as Degrees, cylinders: slots.filter((s) => s.bank === 0).map((s) => s.n) },
          { alpha: (layout.between / 2) as Degrees, cylinders: slots.filter((s) => s.bank === 1).map((s) => s.n) },
        ],
      };
    }
    case 'wankel':
      throw new Error('Wankel engines are built by buildRotary');
  }
}

/** Firing angle per cylinder, from the firing order and the gaps between firings. */
export function firingAngles(order: number[], intervals: CrankDegrees[]): Map<number, CrankDegrees> {
  const out = new Map<number, CrankDegrees>();
  let angle = 0 as CrankDegrees;
  order.forEach((n, i) => {
    out.set(n, angle);
    angle = (angle + intervals[i]!) as CrankDegrees;
  });
  return out;
}

/** @source engines/shared-pins */
function buildThrows(cylinders: Cylinder[], rodWidth: number): Throw[] {
  // Rods next to each other along Z whose pins coincide share one crank pin.
  const sorted = [...cylinders].sort((a, b) => b.z - a.z);
  const throws: Throw[] = [];
  for (const c of sorted) {
    const last = throws[throws.length - 1];
    const close = last && Math.abs(last.z - c.z) < rodWidth * 1.6 && last.cylinders.length < 2;
    if (last && close && Math.abs(mod(last.angle - c.pin + 180, 360) - 180) < 0.5) {
      last.z = ((last.z + c.z) / 2) as Millimetres;
      last.length = (Math.abs(last.z - c.z) * 2 + rodWidth) as Millimetres;
      last.cylinders.push(c.n);
    } else {
      throws.push({ angle: c.pin, z: c.z, length: rodWidth as Millimetres, cylinders: [c.n] });
    }
  }
  return throws;
}

/** @source engines/wankel-cycle */
function buildRotary(spec: EngineSpec, layout: Extract<LayoutDef, { kind: 'wankel' }>): Engine {
  // Each rotor face is a chamber with a cycle of three shaft revolutions.
  const cycle = 1080;
  const cylinders: Cylinder[] = [];
  const pitch = layout.width + 22;
  const orderIndexOf = new Map(spec.firingOrder.map((rotor, i) => [rotor, i]));
  const rotorGap = 360 / layout.rotors;
  for (let rotor = 0; rotor < layout.rotors; rotor++) {
    const order = orderIndexOf.get(rotor + 1) ?? rotor;
    const base = order * rotorGap;
    for (let face = 0; face < 3; face++) {
      cylinders.push({
        n: rotor * 3 + face + 1,
        bank: rotor,
        alpha: 0 as Degrees,
        z: (((layout.rotors - 1) / 2 - rotor) * pitch) as Millimetres,
        fire: mod(base + face * 360, cycle) as CrankDegrees,
        pin: mod(-base, 360) as CrankDegrees,
        orderIndex: order,
      });
    }
  }
  const faces = spec.firingOrder.length * 3;
  const fires = cylinders.map((c) => c.fire).sort((a, b) => a - b);
  const intervals = fires.map((f, i) => mod((fires[(i + 1) % faces] ?? 0) - f, cycle));
  const halfLen = ((layout.rotors - 1) / 2) * pitch + layout.width / 2;
  return {
    spec,
    cycle: cycle as CrankDegrees,
    cylinders,
    banks: Array.from({ length: layout.rotors }, (_, rotor) => ({
      alpha: 0 as Degrees,
      cylinders: cylinders.filter((c) => c.bank === rotor).map((c) => c.n),
    })),
    throws: [],
    r: layout.e,
    l: 0 as Millimetres,
    deck: (layout.R + layout.e + 20) as Millimetres,
    rodWidth: layout.width,
    zMin: (-halfLen) as Millimetres,
    zMax: halfLen as Millimetres,
    // Swept volume of one chamber of a Wankel: 3 sqrt(3) R e b.
    displacementCc: ((spec.cylinders * 3 * Math.sqrt(3) * layout.R * layout.e * layout.width) / 1000) as CubicCentimetres,
    intervals: intervals as CrankDegrees[],
    isRotary: true,
    timing: DEFAULT_TIMING,
  };
}

/**
 * A pushrod engine's block cam, mm, as the 3D model draws it: over the crank in a vee or a flat engine, beside it in a
 * row. Null with the cams in the heads. @source engines/block-cam
 */
export function blockCamMm(engine: Engine): { x: Millimetres; y: Millimetres } | null {
  if (engine.spec.valvetrain !== 'ohv') return null;
  const b = engine.spec.bore;
  if (engine.banks.length !== 2) return { x: (-0.78 * b) as Millimetres, y: (engine.r + 0.42 * b) as Millimetres };
  const flat = Math.abs(engine.banks[0]!.alpha - engine.banks[1]!.alpha) > 150;
  return { x: 0 as Millimetres, y: (engine.r + (flat ? 0.55 : 0.85) * b) as Millimetres };
}

/** @source engines/firing */
export function buildEngine(spec: EngineSpec): Engine {
  if (spec.layout.kind === 'wankel') return buildRotary(spec, spec.layout);
  const count = spec.firingOrder.length;
  const cycle = 720;
  const intervals = spec.firingIntervals ?? spec.firingOrder.map(() => cycle / count);
  const angles = firingAngles(spec.firingOrder, intervals as CrankDegrees[]);
  const { slots, banks } = placeCylinders(spec.layout, count, spec.bore);
  const r = spec.stroke / 2;
  const l = spec.stroke * spec.rodRatio;
  const rodWidth = spec.bore * 0.28;
  const cylinders: Cylinder[] = slots.map((s) => {
    const fire = angles.get(s.n);
    if (fire === undefined) throw new Error(`${spec.id}: cylinder ${s.n} is missing from the firing order`);
    return {
      ...s,
      fire,
      pin: mod(s.alpha - fire, 360) as CrankDegrees,
      orderIndex: spec.firingOrder.indexOf(s.n),
    };
  });
  const zs = cylinders.map((c) => c.z);
  const zMargin = spec.bore / 2 + spec.bore * 0.14;
  return {
    spec,
    cycle: cycle as CrankDegrees,
    cylinders,
    banks,
    throws: buildThrows(cylinders, rodWidth),
    r: r as Millimetres,
    l: l as Millimetres,
    // Crown height plus the room the compression ratio leaves above the piston.
    deck: (l + r + spec.stroke * 0.42 + Math.max(2, (spec.stroke / Math.max(spec.compression - 1, 1)) * 0.55)) as Millimetres,
    rodWidth: rodWidth as Millimetres,
    zMin: (Math.min(...zs) - zMargin) as Millimetres,
    zMax: (Math.max(...zs) + zMargin) as Millimetres,
    displacementCc: ((((Math.PI / 4) * spec.bore * spec.bore * spec.stroke) / 1000) * count) as CubicCentimetres,
    intervals: intervals as CrankDegrees[],
    isRotary: false,
    timing: spec.timing ?? DEFAULT_TIMING,
  };
}

/** Distance from the crank centre to the wrist pin along the cylinder axis. */
export function pistonPin(engine: Engine, cyl: Cylinder, theta: CrankDegrees): Millimetres {
  const gamma = (theta + cyl.pin - cyl.alpha) * RAD_PER_DEG;
  const { r, l } = engine;
  const s = r * Math.sin(gamma);
  return (r * Math.cos(gamma) + Math.sqrt(l * l - s * s)) as Millimetres;
}

/** Axial acceleration of the piston per unit omega^2, in the cylinder's own frame. */
export function pistonAcceleration(engine: Engine, cyl: Cylinder, theta: CrankDegrees): number {
  const gamma = (theta + cyl.pin - cyl.alpha) * RAD_PER_DEG;
  const { r, l } = engine;
  const lam = r / l;
  const s = Math.sin(gamma);
  const c = Math.cos(gamma);
  const k = Math.sqrt(1 - lam * lam * s * s);
  // Exact second derivative of r cos g + l sqrt(1 - lam^2 sin^2 g) with respect to g.
  return -r * c - (r * lam * (c * c - s * s)) / k - (r * lam * lam * lam * s * s * c * c) / (k * k * k);
}

export type Stroke = 'power' | 'exhaust' | 'intake' | 'compression';

/** Cycle position of a chamber at crank angle theta, 0..1. 0 = ignition. */
export function cyclePhase(engine: Engine, cyl: Cylinder, theta: CrankDegrees): number {
  return mod(theta - cyl.fire, engine.cycle) / engine.cycle;
}

/** @source engines/strokes */
export function strokeAt(phase: number): Stroke {
  if (phase < 0.25) return 'power';
  if (phase < 0.5) return 'exhaust';
  if (phase < 0.75) return 'intake';
  return 'compression';
}

/** @source engines/strokes */
export const liftWindow = (phi: CrankDegrees, open: CrankDegrees, close: CrankDegrees): number => {
  const span = close - open;
  const x = mod(phi - open, 720) / span;
  if (x <= 0 || x >= 1) return 0;
  const s = Math.sin(Math.PI * x);
  return s * s;
};

// Valve events in crank degrees after firing TDC, typical of a road engine.
/** @source engines/strokes */
export const EXHAUST_OPEN = CrankDegrees(130);
/** @source engines/strokes */
export const EXHAUST_CLOSE = CrankDegrees(372);
/** @source engines/strokes */
export const INTAKE_OPEN = CrankDegrees(348);
/** @source engines/strokes */
export const INTAKE_CLOSE = CrankDegrees(590);
export const EXHAUST_PEAK = CrankDegrees((EXHAUST_OPEN + EXHAUST_CLOSE) / 2);
export const INTAKE_PEAK = CrankDegrees((INTAKE_OPEN + INTAKE_CLOSE) / 2);

export const DEFAULT_TIMING: ValveTiming = {
  exhaustOpen: EXHAUST_OPEN,
  exhaustClose: EXHAUST_CLOSE,
  intakeOpen: INTAKE_OPEN,
  intakeClose: INTAKE_CLOSE,
};

export const exhaustLift = (phi: CrankDegrees, t: ValveTiming = DEFAULT_TIMING): number => liftWindow(phi, t.exhaustOpen, t.exhaustClose);
export const intakeLift = (phi: CrankDegrees, t: ValveTiming = DEFAULT_TIMING): number => liftWindow(phi, t.intakeOpen, t.intakeClose);

/** Gaps between firings seen by one collector group, crank degrees. */
export function groupIntervals(engine: Engine, group: number[]): CrankDegrees[] {
  const fires = group
    .map((n) => engine.cylinders.find((c) => c.n === n)!.fire)
    .sort((a, b) => a - b);
  return fires.map((f, i) => mod((fires[(i + 1) % fires.length] ?? 0) - f + (fires.length === 1 ? engine.cycle : 0), engine.cycle) || engine.cycle) as CrankDegrees[];
}

export interface BalanceReport {
  /** Residual forces and couples, normalised to one cylinder's first-order force.
   *  Couples are further divided by the bore pitch so engines of different size compare. */
  force1: number;
  force2: number;
  couple1: number;
  couple2: number;
}

/** A force or couple in the crank's plane as w = Fy + i Fx: e^(i theta) turns clockwise seen from the front, with the crank. */
export interface Complex {
  re: number;
  im: number;
}

/**
 * One harmonic of a quantity sampled evenly over a crank turn: the c in c e^(i order theta). A positive order turns
 * with the crank, a negative one against it. The one copy: balance-forces.ts and balance-phasors.ts take it from here.
 */
export const harmonic = (samples: Complex[], order: number): Complex => {
  let re = 0;
  let im = 0;
  const n = samples.length;
  samples.forEach((s, i) => {
    const a = (-2 * Math.PI * order * i) / n;
    const c = Math.cos(a);
    const d = Math.sin(a);
    re += s.re * c - s.im * d;
    im += s.re * d + s.im * c;
  });
  return { re: re / n, im: im / n };
};

const abs = (c: Complex): number => Math.hypot(c.re, c.im);

/** Inertial force and couple from the reciprocating pistons at crank angle theta, as complex plane vectors. */
function inertia(engine: Engine, theta: number): { force: Complex; couple: Complex } {
  const force = { re: 0, im: 0 };
  const couple = { re: 0, im: 0 };
  for (const cyl of engine.cylinders) {
    const a = pistonAcceleration(engine, cyl, theta as CrankDegrees);
    const al = cyl.alpha * RAD_PER_DEG;
    // w = Fy + i Fx turns with +theta for anything rotating with the crank.
    const re = a * Math.cos(al);
    const im = a * Math.sin(al);
    force.re += re;
    force.im += im;
    couple.re += cyl.z * re;
    couple.im += cyl.z * im;
  }
  return { force, couple };
}

/** @source engines/numerics */
const STEPS = 360;

export interface VibrationTable {
  /** Per crank degree: residual x force, y force, pitch and yaw couple, normalised. */
  fx: Float32Array;
  fy: Float32Array;
  pitch: Float32Array;
  yaw: Float32Array;
}

/**
 * Removes what crank counterweights can cancel (the part of the first order turning with the crank),
 * which leaves the shake a real engine has to live with or fight with balance shafts.
 */
function residualSamples(engine: Engine): { force: Complex[]; couple: Complex[] } {
  const force: Complex[] = [];
  const couple: Complex[] = [];
  for (let i = 0; i < STEPS; i++) {
    const v = inertia(engine, i);
    force.push(v.force);
    couple.push(v.couple);
  }
  const strip = (samples: Complex[]): Complex[] => {
    const h = harmonic(samples, 1);
    return samples.map((s, i) => {
      const a = (2 * Math.PI * i) / STEPS;
      return { re: s.re - (h.re * Math.cos(a) - h.im * Math.sin(a)), im: s.im - (h.re * Math.sin(a) + h.im * Math.cos(a)) };
    });
  };
  return { force: strip(force), couple: strip(couple) };
}

/** @source engines/piston-inertia */
export function balance(engine: Engine): BalanceReport {
  if (engine.isRotary) return { force1: 0, force2: 0, couple1: 0, couple2: 0 };
  const { force, couple } = residualSamples(engine);
  const pitch = engine.spec.bore * 1.18;
  const r = engine.r;
  const amp = (samples: Complex[], order: number): number => abs(harmonic(samples, order)) + abs(harmonic(samples, -order));
  return {
    force1: amp(force, 1) / r,
    force2: amp(force, 2) / r,
    couple1: amp(couple, 1) / (r * pitch),
    couple2: amp(couple, 2) / (r * pitch),
  };
}

/** @source engines/piston-inertia */
export function vibrationTable(engine: Engine): VibrationTable {
  const table: VibrationTable = {
    fx: new Float32Array(STEPS),
    fy: new Float32Array(STEPS),
    pitch: new Float32Array(STEPS),
    yaw: new Float32Array(STEPS),
  };
  if (engine.isRotary) return table;
  const { force, couple } = residualSamples(engine);
  const pitch = engine.spec.bore * 1.18;
  for (let i = 0; i < STEPS; i++) {
    table.fy[i] = force[i]!.re / engine.r;
    table.fx[i] = force[i]!.im / engine.r;
    table.pitch[i] = couple[i]!.re / (engine.r * pitch);
    table.yaw[i] = couple[i]!.im / (engine.r * pitch);
  }
  return table;
}
