// Where the parts of a car's brake hydraulics stand and how its lines run, worked out from the brakes' description
// (src/brakes/spec.ts) without a mesh, so that the tests read the same points the model draws.
//
// Frame: scene units (1 = 100 mm), +X to the car's left, +Y up, +Z forwards, the frame of the site's wheels
// (shapes.ts). The pedal, the servo and the master cylinder stand on one axis along +Z, the bulkhead across it; under
// them the modulator, or a junction for each circuit where the car has none, and from there one line to each wheel.
//
// Two placements of the same thing. `pressPlacement` brings the four brakes close under the pedal, so that everything
// is in one picture; `carPlacement` puts each part where a car has it. Neither changes a size: the bores, the stroke
// and the pedal's ratio are the record's, the servo is as wide as its help asks for, and what no maker publishes stands
// in the one table TYPICAL for every car.

import * as THREE from 'three';
import { boosterKnee } from '../../brakes/hydraulics.ts';
import { circuitOf, type BrakeSpec, type CircuitIndex } from '../../brakes/spec.ts';
import { wheelCentre } from '../../vehicle/packaging.ts';
import type { CarBody } from '../../vehicle/car.ts';
import { FL, FR, RL, RR, WHEELS } from '../../vehicle/wheel-bus.ts';
import { MM } from '../geometry.ts';
import { DRAWING } from '../suspension/drawing.ts';
import * as calliper from './calliper.ts';
import { axialOf, drumPort } from './drum-geometry.ts';
import { DrumLayout, drumSetup } from './drum-layout.ts';
import { cornerLayout, M_TO_SCENE } from './layout.ts';

type V3 = THREE.Vector3;
const v = (x: number, y: number, z: number): V3 => new THREE.Vector3(x, y, z);
const mm = (millimetres: number): number => millimetres * MM;

/** Vacuum over a full diaphragm, Pa [estimate: a petrol engine at closed throttle gives about 0.7 bar]. */
const VACUUM_PA = 7e4;

/** Typical sizes, mm, for the drawing alone. */
const TYPICAL = {
  /** From the pedal's pivot down to the middle of its pad, and back from the bulkhead to the pivot. */
  pedalArm: 280,
  pivotBehind: 190,
  /** What the pushrod goes into: behind the bulkhead with a servo there, the master cylinder without one. */
  rodInServo: 20,
  /** The vacuum servo: its rim outside the diaphragm, and its depth as a part of its diameter. */
  servoRim: 5,
  servoDepth: { own: 60, share: 0.25 },
  /** Bore of the cylinder a servo in a line presses with, and that cylinder's length. */
  slaveBore: 22,
  slaveLength: 104,
  electric: { depth: 118, radius: 62 },
  /** Master cylinder: its pistons, what its springs keep of each chamber at the end of the stroke, its walls. */
  piston: 30,
  solidSpring: 12,
  wall: 6.5,
  end: 8,
  /** The modulator's block: across the car, up, and along the wheels' four pairs of valves. */
  block: { x: 38, y: 70, z: 100, pitch: 22 },
  inlet: { x: 10, y: 14, z: 22 },
  outletY: -14,
  valveX: -12,
  /** Radii of a pipe and a hose as drawn: a pipe is 4.75 mm across in life, too thin for the screen. */
  pipe: 3.5,
  hose: 5,
  drilling: 2.6,
  bend: 22,
} as const;

/** Radii of the lines as drawn, scene units. */
export const LINE_R = { pipe: mm(TYPICAL.pipe), hose: mm(TYPICAL.hose), drilling: mm(TYPICAL.drilling) } as const;
/** Bore of a real 4.75 mm pipe: how long a volume of gas is in it. */
export const PIPE_BORE_M = 0.0033;

/** Length of a line that a volume fills, scene units, m³ in. */
export const lineLengthOf = (m3: number): number => ((m3 * 4) / (Math.PI * PIPE_BORE_M ** 2)) * M_TO_SCENE;

// ---- The wheels' ends ----

/** Where the hose screws into a brake, in the frame of the model that draws it (corner-brake.ts, drum-brake.ts). */
export function brakePort(spec: BrakeSpec, axle: 'front' | 'rear'): V3 {
  const brake = spec[axle];
  if (brake.kind === 'disc') {
    const inHat = axle === 'rear' && spec.parking.kind === 'drum-in-disc' ? spec.parking.shoes.radiusM : null;
    return calliper.port(cornerLayout({ brake, parkingDrumM: inHat }));
  }
  const layout = new DrumLayout(drumSetup(spec, axle)!);
  return drumPort(layout, axialOf(layout));
}

/** How far outboard of the wheel's middle plane that model's origin stands: a drum's is its lining's middle, and its face meets the wheel where a disc's hat does. */
export function brakeShift(spec: BrakeSpec, axle: 'front' | 'rear'): number {
  if (spec[axle].kind === 'disc') return 0;
  return DRAWING.wheelOffsetM * M_TO_SCENE - axialOf(new DrumLayout(drumSetup(spec, axle)!)).outside;
}

/** Where a wheel's brake model goes: its origin, and whether it is the mirror image (scale.x = −1) of the left one it is drawn as. */
export interface WheelPlace {
  origin: V3;
  mirrored: boolean;
  /** The brake's port, in the hydraulics' frame. */
  port: V3;
}

const axleOf = (wheel: number): 'front' | 'rear' => (wheel === FL || wheel === FR ? 'front' : 'rear');
const isLeft = (wheel: number): boolean => wheel === FL || wheel === RL;

function wheelPlaces(spec: BrakeSpec, centre: (wheel: number) => V3): WheelPlace[] {
  const ends = { front: { port: brakePort(spec, 'front'), shift: brakeShift(spec, 'front') }, rear: { port: brakePort(spec, 'rear'), shift: brakeShift(spec, 'rear') } };
  return Array.from({ length: WHEELS }, (_, w) => {
    const { port, shift } = ends[axleOf(w)];
    const side = isLeft(w) ? 1 : -1;
    const origin = centre(w).add(v(side * shift, 0, 0));
    return { origin, mirrored: !isLeft(w), port: v(side * port.x, port.y, port.z).add(origin) };
  });
}

// ---- Placements ----

/** How the lines of an axle run: at what height, how far from the middle, and how far inboard of the port and over it the hose begins. */
interface Run {
  level: number;
  /** Distance of the long run from the car's middle; null: straight to where the hose begins. */
  x: number | null;
  inboard: number;
  over: number;
}

export interface Placement {
  kind: 'press' | 'car';
  /** Where the axis of the pushrod goes through the bulkhead. */
  unit: V3;
  /** Middle of the modulator, or of the junctions that stand for it. */
  modulator: V3;
  /** A servo in a line: its axis at the middle of its shell. */
  servo: V3;
  wheels: readonly WheelPlace[];
  runs: Readonly<Record<'front' | 'rear', Run>>;
}

/** Everything in one picture: the brakes stand under the pedal and the master cylinder, a metre or so apart. */
export function pressPlacement(spec: BrakeSpec): Placement {
  const centre = (w: number): V3 => v(isLeft(w) ? 3 : -3, 2, axleOf(w) === 'front' ? 5.6 : -0.6);
  const unit = v(0, 7.9, 0);
  // A servo in the line stands between the master cylinder and the junctions.
  const modulator = v(0, spec.booster.kind === 'line-vacuum' ? 5.6 : 6.05, 3.3);
  const under = modulator.y - mm(TYPICAL.block.y) / 2;
  return {
    kind: 'press',
    unit,
    modulator,
    servo: v(0, 6.15, 1.75),
    wheels: wheelPlaces(spec, centre),
    runs: {
      front: { level: under - 0.35, x: null, inboard: 0.75, over: 0.8 },
      rear: { level: under - 0.35, x: null, inboard: 1.2, over: 0.8 },
    },
  };
}

/** Where a car whose record has no body shape gets its bulkhead: back from the front axle and up, m [estimate]. */
const BULKHEAD = { backM: 0.45, axisUpM: 0.68 } as const;

/** In a car: the origin on the road under the front axle, as the whole car's model has it (car-frame.ts). Left-hand drive. */
export function carPlacement(spec: BrakeSpec, car: Pick<CarBody, 'body' | 'tyre' | 'dimensions'>): Placement {
  const cowl = car.dimensions?.profile.cowl;
  // The bulkhead stands at the foot of the windscreen, the servo under its edge.
  const unit = v(3.4, (cowl ? cowl[1] - 0.25 : BULKHEAD.axisUpM) * M_TO_SCENE, (cowl ? cowl[0] + 0.05 : -BULKHEAD.backM) * M_TO_SCENE);
  const floor = ((car.dimensions?.groundClearanceM ?? 0.13) + 0.07) * M_TO_SCENE;
  // Below a servo in the line, which stands between it and the master cylinder.
  const modulator = v(2.2, unit.y - (spec.booster.kind === 'line-vacuum' ? 2.4 : 1.5), unit.z + 1.9);
  const under = modulator.y - mm(TYPICAL.block.y) / 2;
  return {
    kind: 'car',
    unit,
    modulator,
    servo: v(3.4, unit.y - 1.55, unit.z + 0.7),
    wheels: wheelPlaces(spec, (w) => {
      const [x, y, z] = wheelCentre(car, axleOf(w), isLeft(w) ? 'left' : 'right');
      return v(y * M_TO_SCENE, z * M_TO_SCENE, x * M_TO_SCENE);
    }),
    runs: {
      front: { level: under - 0.25, x: null, inboard: 1, over: 0.45 },
      rear: { level: floor, x: 2.6, inboard: 1, over: 0.45 },
    },
  };
}

// ---- What stands on the pushrod's axis ----

/** The vacuum servo, on the pushrod or in a line. Planes along its axis from its rear wall at 0, at rest. */
export interface ServoLayout {
  radius: number;
  depth: number;
  /** Where the diaphragm's rim is clamped, and the plate that its middle rests on. */
  rim: number;
  plate: number;
  plateR: number;
  /** The most the plate moves. */
  travel: number;
}

function servoLayout(helpN: number, travel: number): ServoLayout {
  // The help the servo gives at its knee is the vacuum on the whole diaphragm.
  const radius = Math.sqrt(helpN / VACUUM_PA / Math.PI) * M_TO_SCENE;
  const depth = mm(TYPICAL.servoDepth.own) + TYPICAL.servoDepth.share * 2 * radius;
  const plate = mm(16);
  return { radius, depth, rim: Math.max(0.42 * depth, plate + travel / 2), plate, plateR: 0.78 * radius, travel };
}

/** The master cylinder on the pushrod's axis; planes along it from the bulkhead. Circuit 0 is the chamber by the pushrod. */
export interface MasterLayout {
  bore: number;
  outer: number;
  /** The flange that holds it. */
  flange: number;
  stroke: number;
  piston: number;
  /** The rear faces of the two pistons with the foot off. */
  pistons: readonly [number, number];
  /** Where each chamber begins and ends with the foot off, and how long it is. */
  chambers: readonly [readonly [number, number], readonly [number, number]];
  end: number;
  /** Where the lines leave, under the front end of each chamber. */
  outlets: readonly [number, number];
}

function masterLayout(spec: BrakeSpec, flange: number): MasterLayout {
  const bore = (spec.master.boreM / 2) * M_TO_SCENE;
  const stroke = spec.master.strokeM * M_TO_SCENE;
  const piston = mm(TYPICAL.piston);
  const chamber = stroke + mm(TYPICAL.solidSpring);
  const first = flange + mm(26) - piston;
  const from0 = first + piston;
  const second = from0 + chamber;
  const from1 = second + piston;
  const last = from1 + chamber;
  return {
    bore,
    stroke,
    piston,
    flange,
    outer: bore + mm(TYPICAL.wall),
    pistons: [first, second],
    chambers: [[from0, from0 + chamber], [from1, last]],
    end: last + mm(TYPICAL.end),
    outlets: [from0 + chamber - mm(5), last - mm(5)],
  };
}

export interface PedalLayout {
  /** The pivot from the axis at the bulkhead, up and back. */
  pivot: readonly [y: number, z: number];
  arm: number;
  /** From the pivot to the pushrod's pin: the arm over the pedal's ratio. */
  lever: number;
  /** Lean of the arm towards the driver with the foot off, rad. */
  rest: number;
}

/** The cylinder with a spring that a by-wire pedal presses. Beside the master cylinder, along the same axis. */
export interface SimulatorLayout {
  at: V3;
  bore: number;
  length: number;
}

// ---- The lines ----

/** What a stretch of line stands under: ahead of a servo in the line, behind it, one wheel's own, or on the way back to the pump. */
export type LineChannel = 'master' | 'circuit' | 'return' | number;

export interface LinePiece {
  circuit: CircuitIndex;
  channel: LineChannel;
  points: V3[];
  /** Radius at each point. */
  radii: number[];
  /** Length of the stiff pipe, from the start: the rest is a hose. */
  pipeLength: number;
  length: number;
  /** For a wheel's line: the slot it feeds. */
  wheel: number | null;
  /** Inside the modulator's block, so only its glass shows it. */
  drilled: boolean;
}

/** Quarter bends in place of the corners of a polyline, `r` wide or as wide as the legs let them. */
export function bent(corners: readonly V3[], r: number): V3[] {
  const out: V3[] = [corners[0]!.clone()];
  for (let i = 1; i < corners.length - 1; i++) {
    const here = corners[i]!;
    const back = corners[i - 1]!.clone().sub(here);
    const on = corners[i + 1]!.clone().sub(here);
    const cut = Math.min(r, 0.48 * back.length(), 0.48 * on.length());
    const a = here.clone().addScaledVector(back.normalize(), cut);
    const b = here.clone().addScaledVector(on.normalize(), cut);
    for (let k = 0; k <= 6; k++) {
      const t = k / 6;
      out.push(a.clone().multiplyScalar((1 - t) ** 2).addScaledVector(here, 2 * t * (1 - t)).addScaledVector(b, t * t));
    }
  }
  out.push(corners[corners.length - 1]!.clone());
  return out;
}

export const lengthOf = (points: readonly V3[]): number => points.reduce((sum, p, i) => (i ? sum + p.distanceTo(points[i - 1]!) : 0), 0);

export function piece(circuit: CircuitIndex, channel: LineChannel, points: V3[], r: number, more: Partial<LinePiece> = {}): LinePiece {
  const length = lengthOf(points);
  return { circuit, channel, points, radii: points.map(() => r), pipeLength: length, length, wheel: null, drilled: false, ...more };
}

export interface ValvePlace {
  wheel: number;
  at: V3;
}

export interface HydraulicsLayout {
  spec: BrakeSpec;
  placement: Placement;
  pedal: PedalLayout;
  /** The plane the pushrod's front end stands in with the foot off. */
  rodEnd: number;
  /** The most the pushrod moves: both strokes. */
  travel: number;
  /** On the pushrod: a vacuum servo. */
  servo: ServoLayout | null;
  /** On the pushrod: a motor with its gears; its depth and the radius of its case. */
  electric: { depth: number; radius: number } | null;
  master: MasterLayout;
  /** In one circuit's line: its shell (rear wall at `from`), then the cylinder it presses with. */
  lineServo: { circuit: CircuitIndex; shell: ServoLayout; from: V3; bore: number; length: number } | null;
  simulator: SimulatorLayout | null;
  /** The block with the valves; null where the lines only branch. */
  block: { at: V3; size: V3; inlets: ValvePlace[]; outlets: ValvePlace[] } | null;
  junctions: V3[];
  pieces: LinePiece[];
  /** Where each wheel's line ends: at its brake's port. */
  wheelLines: readonly LinePiece[];
}

/** The circuit's two wheels, the left one first. */
export const wheelsOf = (spec: BrakeSpec, circuit: CircuitIndex): number[] => [FL, FR, RL, RR].filter((w) => circuitOf(spec.circuits, w) === circuit);

/** The wheel whose line a broken circuit breaks in: the right one, on the side the press scene is seen from. */
export const faultWheel = (spec: BrakeSpec, circuit: CircuitIndex): number => wheelsOf(spec, circuit).find((w) => !isLeft(w))!;

export function hydraulicsLayout(spec: BrakeSpec, placement: Placement): HydraulicsLayout {
  const { booster } = spec;
  const { unit } = placement;
  const travel = 2 * spec.master.strokeM * M_TO_SCENE;

  let servo: ServoLayout | null = null;
  let electric: HydraulicsLayout['electric'] = null;
  let flange = mm(8);
  if (booster.kind === 'vacuum') {
    servo = servoLayout((booster.gain - 1) * boosterKnee(booster), travel);
    flange = servo.depth;
  } else if (booster.kind === 'electromechanical') {
    electric = { depth: mm(TYPICAL.electric.depth), radius: mm(TYPICAL.electric.radius) };
    flange = electric.depth;
  }
  const master = masterLayout(spec, flange);

  const arm = mm(TYPICAL.pedalArm);
  const lever = arm / spec.pedalRatio;
  const pedal: PedalLayout = { pivot: [lever, -mm(TYPICAL.pivotBehind)], arm, lever, rest: Math.asin(Math.min(0.9, travel / (2 * lever))) };

  const simulator: SimulatorLayout | null =
    booster.kind === 'by-wire' ? { at: v(unit.x, unit.y, unit.z + master.end + mm(24)), bore: master.bore * 1.25, length: mm(92) } : null;

  let lineServo: HydraulicsLayout['lineServo'] = null;
  if (booster.kind === 'line-vacuum') {
    const slave = (Math.PI * (TYPICAL.slaveBore / 1000) ** 2) / 4;
    const shell = servoLayout((booster.gain - 1) * booster.kneePa * slave, mm(34));
    lineServo = { circuit: booster.circuit, shell, from: placement.servo.clone().add(v(0, 0, -shell.depth / 2)), bore: mm(TYPICAL.slaveBore) / 2, length: mm(TYPICAL.slaveLength) };
  }

  // ---- The block, or the two junctions ----
  const { block: b, inlet } = TYPICAL;
  const at = placement.modulator;
  const hasBlock = spec.abs || booster.kind === 'by-wire';
  const order = ([0, 1] as const).flatMap((c) => wheelsOf(spec, c));
  const column = (w: number): number => (order.indexOf(w) - 1.5) * mm(b.pitch);
  const block: HydraulicsLayout['block'] = hasBlock
    ? {
        at,
        size: v(mm(b.x), mm(b.y), mm(b.z)),
        inlets: order.map((w) => ({ wheel: w, at: at.clone().add(v(mm(TYPICAL.valveX), mm(inlet.y), column(w))) })),
        outlets: order.map((w) => ({ wheel: w, at: at.clone().add(v(mm(TYPICAL.valveX), mm(TYPICAL.outletY), column(w))) })),
      }
    : null;
  const circuitZ = (c: CircuitIndex): number => (c === 0 ? -1 : 1) * mm(inlet.z);
  const junctions = hasBlock ? [] : ([0, 1] as const).map((c) => at.clone().add(v(0, 0, circuitZ(c) * 1.4)));
  const top = (c: CircuitIndex): V3 => (hasBlock ? at.clone().add(v(mm(inlet.x), mm(b.y) / 2, circuitZ(c))) : junctions[c]!.clone().add(v(0, mm(12), 0)));
  const start = (w: number): V3 =>
    hasBlock
      ? at.clone().add(v(mm(TYPICAL.valveX), -mm(b.y) / 2, column(w)))
      : junctions[circuitOf(spec.circuits, w)]!.clone().add(v(0, -mm(12), isLeft(w) ? -mm(9) : mm(9)));

  const pieces: LinePiece[] = [];
  const bend = mm(TYPICAL.bend);
  const line = (corners: V3[]): V3[] => bent(corners, bend);

  // ---- From the master cylinder ----
  for (const c of [0, 1] as const) {
    const out = unit.clone().add(v(0, -master.outer, master.outlets[c]));
    const lane = unit.x + (c === 0 ? 1 : -1) * 0.3;
    // One above the other, so that the first can cross over the second.
    const level = out.y - (c === 0 ? 0.27 : 0.47);
    const to = top(c);
    if (lineServo?.circuit === c) {
      // Into the cylinder in front of the servo's shell from above, and out at its front end from below.
      const { from, shell, bore, length } = lineServo;
      const wall = bore + mm(5);
      const into = from.clone().add(v(0, wall, shell.depth + mm(26)));
      const outOf = from.clone().add(v(0, -wall, shell.depth + length - mm(12)));
      pieces.push(piece(c, 'master', line([out, v(out.x, level, out.z), v(lane, level, out.z), v(lane, level, into.z), v(into.x, level, into.z), into]), LINE_R.pipe));
      const low = Math.min(outOf.y - 0.25, to.y + 0.3);
      pieces.push(piece(c, 'circuit', line([outOf, v(outOf.x, low, outOf.z), v(to.x, low, outOf.z), v(to.x, low, to.z), to]), LINE_R.pipe));
    } else {
      pieces.push(piece(c, 'master', line([out, v(out.x, level, out.z), v(lane, level, out.z), v(lane, level, to.z), v(to.x, level, to.z), to]), LINE_R.pipe));
    }
  }
  if (simulator) {
    // From the side of the first chamber past the second one, into the side of the simulator at its closed end.
    const z = unit.z + master.chambers[0][1] - mm(14);
    const x = unit.x + master.outer + mm(16);
    const into = simulator.at.z + mm(6);
    pieces.push(piece(0, 'master', line([v(unit.x + master.outer, unit.y, z), v(x, unit.y, z), v(x, unit.y, into), v(unit.x + simulator.bore + mm(5), unit.y, into)]), LINE_R.pipe));
  }

  // ---- Inside the block ----
  if (block) {
    const r = LINE_R.drilling;
    const drill = (c: CircuitIndex, channel: LineChannel, corners: V3[]): void => void pieces.push(piece(c, channel, corners, r, { drilled: true }));
    for (const c of [0, 1] as const) {
      const [a, z] = wheelsOf(spec, c).map((w) => block.inlets.find((i) => i.wheel === w)!.at) as [V3, V3];
      const gallery = at.x + mm(inlet.x);
      const inletY = at.y + mm(inlet.y);
      drill(c, 'circuit', [top(c), v(gallery, inletY, at.z + circuitZ(c))]);
      drill(c, 'circuit', [a.clone(), v(gallery, inletY, a.z), v(gallery, inletY, z.z), z.clone()]);
      const outletY = at.y + mm(TYPICAL.outletY);
      const back = at.x + mm(2);
      const pump = at.z + (c === 0 ? -1 : 1) * mm(12);
      drill(c, 'return', [v(a.x, outletY, a.z), v(back, outletY, a.z), v(back, outletY, z.z), v(z.x, outletY, z.z)]);
      drill(c, 'return', [v(back, outletY, pump), v(back, at.y, pump), v(gallery, at.y, pump), v(gallery, inletY, pump)]);
    }
  }

  // ---- To the wheels ----
  const wheelLines = Array.from({ length: WHEELS }, (_, w): LinePiece => {
    const { port } = placement.wheels[w]!;
    const run = placement.runs[axleOf(w)];
    const inwards = isLeft(w) ? -1 : 1;
    const from = start(w);
    const level = run.level - 0.13 * order.indexOf(w);
    const hoseFrom = port.clone().add(v(inwards * run.inboard, run.over, 0));
    const along = run.x === null ? hoseFrom.x : run.x - 0.16 * (isLeft(w) ? 0 : 1);
    const corners = [from, v(from.x, level, from.z), v(along, level, from.z), v(along, level, hoseFrom.z)];
    if (run.x !== null) corners.push(v(hoseFrom.x, level, hoseFrom.z));
    const pipe = line([...corners, hoseFrom]);
    // The pipe may come up to the hose or down to it; the hose hangs from there into the port.
    const hose = new THREE.CubicBezierCurve3(hoseFrom, hoseFrom.clone().add(v(0, Math.sign(hoseFrom.y - level) * 0.35, 0)), port.clone().add(v(inwards * 0.65 * run.inboard, 0, 0)), port).getPoints(20).slice(1);
    const channel = piece(circuitOf(spec.circuits, w), w, [...pipe, ...hose], LINE_R.pipe, { wheel: w });
    channel.pipeLength = lengthOf(pipe);
    // The hose is thicker from a step at its start.
    channel.radii = [...pipe.map(() => LINE_R.pipe), ...hose.map(() => LINE_R.hose)];
    return channel;
  });
  if (block) {
    // The wheel's own drilling: past both its valves and out underneath.
    for (const w of order) {
      const x = at.x + mm(TYPICAL.valveX);
      const z = at.z + column(w);
      pieces.push(piece(circuitOf(spec.circuits, w), w, [v(x, at.y + mm(inlet.y), z), v(x, at.y - mm(b.y) / 2, z)], LINE_R.drilling, { drilled: true }));
    }
  }

  return {
    spec, placement, pedal, travel, servo, electric, master, lineServo, simulator, block, junctions, wheelLines,
    rodEnd: servo || electric ? -mm(TYPICAL.rodInServo) : master.pistons[0],
    pieces: [...pieces, ...wheelLines],
  };
}
