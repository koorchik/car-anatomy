// The brake hydraulics in 3D (stage B4b): src/scene/brakes/hydraulics.ts. Checked on what is drawn: the lines end in the
// ports of the brakes' own models, a circuit's line goes to its own two wheels, the pistons displace the volume the core
// says, no line runs through another circuit's or through a brake, what is wrong shows where it is, and it all costs no more than
// its draws.

import * as THREE from 'three';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { Hydraulics, newHydraulicState, noFaults, type HydraulicState } from '../src/brakes/hydraulics.ts';
import { circuitOf, type Booster, type BrakeSpec, type CircuitIndex } from '../src/brakes/spec.ts';
import { M3, N, Pa, Rad, S } from '../src/brakes/units.ts';
import { BRAKE_RECORDS } from '../src/data/brake-records.ts';
import { carById } from '../src/data/cars.ts';
import { electricCarById } from '../src/data/electric-cars.ts';
import { CornerBrakeModel, discCorner } from '../src/scene/brakes/corner-brake.ts';
import { DrumBrakeModel } from '../src/scene/brakes/drum-brake.ts';
import { drumSetup } from '../src/scene/brakes/drum-layout.ts';
import { HydraulicsModel, type HydraulicsFrame } from '../src/scene/brakes/hydraulics.ts';
import { FULL_PRESSURE_PA } from '../src/scene/brakes/corner-brake.ts';
import { carPlacement, faultWheel, hydraulicsLayout, pressPlacement, type LinePiece, type Placement } from '../src/scene/brakes/hydraulics-layout.ts';
import { GEAR_RATIO } from '../src/scene/brakes/hydraulics-geometry.ts';
import { M_TO_SCENE } from '../src/scene/brakes/layout.ts';
import { drawCalls, drawn } from '../src/scene/car/detail.ts';
import type { ViewMode } from '../src/scene/model-types.ts';
import { FL, FR, RL, RR, WHEELS } from '../src/vehicle/wheel-bus.ts';

/** Draws the whole system may take, its brakes apart (brakes plan, 3D). */
const DRAWS = 30;

const BY_WIRE: Booster = { kind: 'by-wire', paPerN: 3e4 as Pa, maxPa: Pa(1.6e7), simulatorNPerM: 2500 };

interface Case {
  name: string;
  car: string;
  spec: BrakeSpec;
}
/** Every record as it is and split diagonally, and the two servos no record has. */
const CASES: Case[] = BRAKE_RECORDS.flatMap(({ car, spec }) => [
  { name: car, car, spec },
  { name: `${car} diagonal`, car, spec: { ...spec, circuits: 'diagonal' as const } },
]);
const tesla = CASES.find((c) => c.spec.booster.kind === 'electromechanical')!;
const drums = CASES.find((c) => c.spec.booster.kind === 'line-vacuum')!;
CASES.push({ name: 'by wire', car: tesla.car, spec: { ...tesla.spec, booster: BY_WIRE } }, { name: 'no servo', car: drums.car, spec: { ...drums.spec, booster: { kind: 'none' } } });

const placements = ({ car, spec }: Case): Placement[] => [pressPlacement(spec), carPlacement(spec, (carById(car) ?? electricCarById(car))!)];
const EACH = CASES.flatMap((c) => placements(c).map((placement) => ({ ...c, title: `${c.name}, ${placement.kind}`, placement })));

beforeAll(() => {
  const context = new Proxy({}, { get: () => () => undefined, set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });
});
afterAll(() => {
  vi.unstubAllGlobals();
});

const alive: Array<{ dispose(): void }> = [];
afterEach(() => {
  for (const m of alive.splice(0)) m.dispose();
});
const build = (spec: BrakeSpec, placement = pressPlacement(spec)): HydraulicsModel => {
  const model = new HydraulicsModel({ spec, placement });
  alive.push(model);
  return model;
};
const brakeOf = (spec: BrakeSpec, wheel: number): CornerBrakeModel | DrumBrakeModel => {
  const axle = wheel < 2 ? 'front' : 'rear';
  const disc = discCorner(spec, axle);
  const brake = disc ? new CornerBrakeModel({ ...disc, tyre: null }) : new DrumBrakeModel(drumSetup(spec, axle)!);
  alive.push(brake);
  return brake;
};
const frame = (spec: BrakeSpec, foot: number, more: Partial<HydraulicsFrame> = {}): HydraulicsFrame => {
  const state = newHydraulicState();
  const faults = more.faults ?? noFaults();
  new Hydraulics(spec).solve(N(foot), state, faults);
  return { state, faults, wheelPa: null, valves: null, vapourM3: null, time: S(0.3), ...more };
};
const instance = (mesh: THREE.InstancedMesh, i: number): THREE.Matrix4 => {
  const m = new THREE.Matrix4();
  mesh.getMatrixAt(i, m);
  return m;
};
const byPart = (model: HydraulicsModel, key: string): { mesh: THREE.InstancedMesh; ids: number[] } => {
  for (const o of model.group.children) {
    const keys = o.userData.instanceParts as string[] | undefined;
    if (keys?.includes(key)) return { mesh: o as THREE.InstancedMesh, ids: keys.flatMap((k, i) => (k === key ? [i] : [])) };
  }
  throw new Error(`no instances of ${key}`);
};

describe('lines', () => {
  it.each(EACH)('end in the ports of the brakes that stand there: $title', ({ spec, placement }) => {
    const model = build(spec, placement);
    for (let w = 0; w < WHEELS; w++) {
      const brake = brakeOf(spec, w);
      model.seat(brake.group, w);
      brake.group.updateMatrixWorld(true);
      const port = brake.anchors().port!.clone().applyMatrix4(brake.group.matrixWorld);
      expect(port.distanceTo(model.anchors()[`wheel${w}`]!)).toBeLessThan(1e-6);
    }
  });

  it('of a front-rear split go to an axle each, of a diagonal one crosswise', () => {
    const { spec } = CASES[0]!;
    const wheels = (circuits: BrakeSpec['circuits'], c: CircuitIndex): number[] =>
      hydraulicsLayout({ ...spec, circuits }, pressPlacement(spec)).wheelLines.filter((l) => l.circuit === c).map((l) => l.wheel!);
    expect(wheels('front-rear', 0)).toEqual([FL, FR]);
    expect(wheels('front-rear', 1)).toEqual([RL, RR]);
    expect(wheels('diagonal', 0)).toEqual([FL, RR]);
    expect(wheels('diagonal', 1)).toEqual([FR, RL]);
  });

  it.each(EACH)('run from the master cylinder to every wheel without a break: $title', ({ spec, placement }) => {
    const l = hydraulicsLayout(spec, placement);
    for (const c of [0, 1] as const) {
      const pieces = l.pieces.filter((p) => p.circuit === c && p.channel !== 'return');
      // A piece touches another where an end of one lies on the other, a junction, the slave cylinder or a chamber between them.
      const near = (a: LinePiece, b: LinePiece): boolean => [a.points[0]!, a.points.at(-1)!].some((p) => distanceTo(p, b) < 0.02);
      const bodies = [...l.junctions.map((at) => ({ at, r: 0.32 })), ...(l.lineServo ? [{ at: l.lineServo.from.clone().add(new THREE.Vector3(0, 0, l.lineServo.shell.depth + l.lineServo.length / 2)), r: l.lineServo.length * 0.62 }] : [])];
      const joined = (a: LinePiece, b: LinePiece): boolean =>
        near(a, b) || near(b, a) || bodies.some(({ at, r }) => [a, b].every((p) => [p.points[0]!, p.points.at(-1)!].some((e) => e.distanceTo(at) < r)));
      const reached = new Set([pieces[0]!]);
      for (let grew = true; grew; ) {
        grew = false;
        for (const p of pieces) if (!reached.has(p) && [...reached].some((q) => joined(p, q))) grew = !!reached.add(p);
      }
      const ends = [...reached].filter((p) => p.wheel !== null && !p.drilled).map((p) => p.wheel);
      expect(ends.sort((a, b) => a! - b!)).toEqual([0, 1, 2, 3].filter((w) => circuitOf(spec.circuits, w) === c));
    }
  });

  it.each(EACH)('of the two circuits keep clear of each other: $title', ({ spec, placement }) => {
    const l = hydraulicsLayout(spec, placement);
    const of = (c: CircuitIndex): LinePiece[] => l.pieces.filter((p) => p.circuit === c && !p.drilled);
    for (const a of of(0)) for (const b of of(1)) expect(gapBetween(a, b)).toBeGreaterThan(0.01);
  });

  it.each(EACH)('do not run through the brakes: $title', ({ spec, placement }) => {
    const model = build(spec, placement);
    for (let w = 0; w < WHEELS; w++) {
      const brake = brakeOf(spec, w);
      model.seat(brake.group, w);
      brake.group.updateMatrixWorld(true);
      const solid: THREE.Object3D[] = [];
      brake.group.traverse((o) => {
        if ((o as THREE.Mesh).isMesh && drawn(o)) solid.push(o);
      });
      for (const { points } of model.layout.pieces) {
        for (let i = 1; i < points.length; i++) {
          const [a, b] = [points[i - 1]!, points[i]!];
          const long = a.distanceTo(b);
          if (long < 1e-6) continue;
          const ray = new THREE.Raycaster(a, b.clone().sub(a).normalize(), 0, long);
          // The end itself is screwed into the port.
          for (const hit of ray.intersectObjects(solid, false)) expect(hit.point.distanceTo(model.anchors()[`wheel${w}`]!)).toBeLessThan(0.3);
        }
      }
    }
  });
});

it.each(EACH)('lines do not run through the units either: $title', ({ spec, placement }) => {
  const model = build(spec, placement);
  model.setView('solid');
  model.group.updateMatrixWorld(true);
  const units = ['brk.pedal-box', 'brk.booster', 'brk.line-booster', 'brk.booster-motor', 'brk.master-cylinder', 'brk.simulator', 'brk.reservoir', 'brk.pump', 'brk.accumulator', 'brk.modulator'];
  const solid = model.group.children.filter((o) => units.includes(o.userData.part as string) && drawn(o));
  for (const { points, drilled } of model.layout.pieces) {
    if (drilled) continue;
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1]!, points[i]!];
      const long = a.distanceTo(b);
      if (long < 1e-6) continue;
      for (const hit of new THREE.Raycaster(a, b.clone().sub(a).normalize(), 0, long).intersectObjects(solid, false)) {
        const end = Math.min(hit.point.distanceTo(points[0]!), hit.point.distanceTo(points.at(-1)!));
        expect(end, String(hit.object.userData.part)).toBeLessThan(0.2);
      }
    }
  }
});

/** From a point to the middle line of a piece. */
function distanceTo(p: THREE.Vector3, { points }: LinePiece): number {
  const at = new THREE.Vector3();
  let best = Infinity;
  for (let i = 1; i < points.length; i++) best = Math.min(best, new THREE.Line3(points[i - 1]!, points[i]!).closestPointToPoint(p, true, at).distanceTo(p));
  return best;
}

/** Room between two pieces' walls, sampled every 3 mm. */
function gapBetween(a: LinePiece, b: LinePiece): number {
  let best = Infinity;
  const p = new THREE.Vector3();
  for (let i = 1; i < a.points.length; i++) {
    const n = Math.ceil(a.points[i - 1]!.distanceTo(a.points[i]!) / 0.03);
    for (let k = 0; k <= n; k++) best = Math.min(best, distanceTo(p.lerpVectors(a.points[i - 1]!, a.points[i]!, n ? k / n : 0), b) - a.radii[i]!);
  }
  return best - Math.max(...b.radii);
}

describe('the pedal and the pistons', () => {
  it.each(CASES)('displace the volume the core says: $name', ({ spec }) => {
    const model = build(spec);
    const area = (Math.PI * spec.master.boreM ** 2) / 4;
    const first = byPart(model, 'brk.master-piston-first');
    const second = byPart(model, 'brk.master-piston-second');
    const chambers = byPart(model, 'brk.circuit-fluid');
    const read = (foot: number) => {
      const f = frame(spec, foot);
      model.update(f);
      const z = (set: { mesh: THREE.InstancedMesh; ids: number[] }, i = 0): THREE.Matrix4 => instance(set.mesh, set.ids[i]!);
      return { state: f.state, a: z(first).elements[14]!, b: z(second).elements[14]!, long: [z(chambers, 0).elements[10]!, z(chambers, 1).elements[10]!] };
    };
    const rest = read(0);
    let went = 0;
    for (const foot of [100, 250, 500]) {
      const { state, a, b, long } = read(foot);
      // A by-wire simulator gives without an end in the core; the pistons cannot pass the end of their bore.
      const strokes = state.stroke.map((s) => Math.min(s, spec.master.strokeM));
      const volume = [strokes[0]! * area, strokes[1]! * area];
      for (const c of [0, 1]) {
        const drawnM3 = ((rest.long[c]! - long[c]!) / M_TO_SCENE) * area;
        expect(drawnM3).toBeCloseTo(volume[c]!, 10);
      }
      expect((b - rest.b) / M_TO_SCENE).toBeCloseTo(strokes[1]!, 6);
      expect((a - rest.a) / M_TO_SCENE).toBeCloseTo(strokes[0]! + strokes[1]!, 6);
      expect(a).toBeGreaterThan(went);
      went = a;
      // Neither chamber is pressed to nothing.
      expect(Math.min(...long)).toBeGreaterThan(0);
    }
  });

  it('leave the reservoir its level: the fluid they press comes out of their chambers', () => {
    for (const { spec } of CASES) {
      const model = build(spec);
      const tank = model.group.children.find((o) => o.userData.part === 'brk.reservoir-fluid') as THREE.InstancedMesh;
      const level = (f: HydraulicsFrame): number[] => {
        model.update(f);
        return [0, 1].map((c) => instance(tank, c).elements[5]!);
      };
      const rest = level(frame(spec, 0));
      expect(level(frame(spec, 400))).toEqual(rest);
      const leaked = level(frame(spec, 0, { faults: { ...noFaults(), broken: [true, false] } }));
      expect(leaked[0]).toBeLessThan(rest[0]! / 3);
      expect(leaked[1]).toBe(rest[1]);
    }
  });

  it('meet: the pin of the pedal goes with the pushrod, and the rod keeps its length', () => {
    for (const { spec } of CASES) {
      const model = build(spec);
      const { pedal, rodEnd, placement } = model.layout;
      const rod = model.group.children.find((o) => o.userData.part === 'brk.pushrod') as THREE.Mesh;
      const arm = model.group.children.find((o) => o.userData.part === 'brk.pedal')!;
      rod.geometry.computeBoundingBox();
      const lengths = [0, 200, 500].map((foot) => {
        const f = frame(spec, foot);
        model.update(f);
        const pin = new THREE.Vector3(0, -pedal.lever, 0).applyEuler(arm.rotation).add(arm.position);
        expect(pin.distanceTo(rod.position)).toBeLessThan(1e-9);
        const strokes = f.state.stroke.map((s) => Math.min(s, spec.master.strokeM));
        const tip = placement.unit.clone().add(new THREE.Vector3(0, 0, rodEnd + (strokes[0]! + strokes[1]!) * M_TO_SCENE));
        return tip.distanceTo(rod.position);
      });
      // The pin's arc lifts the rod's end by a hair.
      expect(Math.max(...lengths) - Math.min(...lengths)).toBeLessThan(0.03);
    }
  });

  it('move the simulator by wire, and not when the unit has failed', () => {
    const { spec } = CASES.find((c) => c.name === 'by wire')!;
    const model = build(spec);
    const piston = byPart(model, 'brk.simulator-piston');
    const at = (f: HydraulicsFrame): number => {
      model.update(f);
      return instance(piston.mesh, piston.ids[0]!).elements[14]!;
    };
    const rest = at(frame(spec, 0));
    expect(at(frame(spec, 200))).toBeGreaterThan(rest + 0.05);
    expect(at(frame(spec, 200, { faults: { ...noFaults(), boosterFailed: true } }))).toBeCloseTo(rest, 9);
  });
});

describe('the servos', () => {
  it('turn the pinion of the motor in the gaps of the wheel, wherever the pedal stands', () => {
    const model = build(tesla.spec);
    model.setView('xray');
    const [wheel, pinion] = model.group.children.filter((o) => o.userData.part === 'brk.motor-gears') as [THREE.Mesh, THREE.Mesh];
    // Looking along the axes up to the wheels' front, short of the rotor: a point there belongs to one wheel at most.
    const along = new THREE.Vector3(0, 0, 1);
    const ray = new THREE.Raycaster(new THREE.Vector3(), along, 0, 1.35);
    const solidAt = (mesh: THREE.Mesh, x: number, y: number): boolean => {
      ray.set(new THREE.Vector3(x, y, -1), along);
      return ray.intersectObject(mesh, false).length > 0;
    };
    let [teeth, both] = [0, 0];
    for (const foot of [0, 90, 210]) {
      model.update(frame(tesla.spec, foot));
      model.group.updateMatrixWorld(true);
      // The pitch point parts the line between the axes by the wheels' ratio.
      const pitch = THREE.MathUtils.lerp(wheel.position.y, pinion.position.y, GEAR_RATIO / (1 + GEAR_RATIO));
      for (let x = -0.12; x <= 0.12; x += 0.01) {
        for (const y of [pitch - 0.012, pitch, pitch + 0.012]) {
          const [a, b] = [solidAt(wheel, x, y), solidAt(pinion, x, y)];
          if (a || b) teeth++;
          if (a && b) both++;
        }
      }
    }
    expect(teeth).toBeGreaterThan(100);
    // The flanks are straight, so they may graze.
    expect(both / teeth).toBeLessThan(0.02);
  });

  it('in a line stand behind the pressure that feeds them, with air past them too', () => {
    const { spec } = drums;
    const booster = spec.booster as Extract<Booster, { kind: 'line-vacuum' }>;
    const model = build(spec);
    const chambers = byPart(model, 'brk.circuit-fluid');
    const glow = (i: number): number => (chambers.mesh.geometry.getAttribute('aLit').array[chambers.ids[i]!]!) * FULL_PRESSURE_PA;
    const faults = noFaults();
    // Enough air to use up the stroke: the pressure stays low, and its gain is still the servo's.
    faults.airM3[booster.circuit] = M3(6e-6);
    for (const f of [frame(spec, 100), frame(spec, 100, { faults })]) {
      model.update(f);
      const [ahead, behind] = [glow(2), glow(3)];
      expect(ahead).toBeGreaterThan(0);
      expect(ahead).toBeLessThan(booster.kneePa);
      expect(behind / ahead).toBeCloseTo(booster.gain, 3);
      // What the master cylinder gives that circuit is what the servo gets.
      expect(glow(booster.circuit)).toBeCloseTo(ahead, 0);
    }
  });
});

describe('what is wrong', () => {
  const { spec } = CASES[0]!;

  it('a broken circuit goes dark with a gap in one line, and the other one still presses', () => {
    for (const broken of [0, 1] as const) {
      const model = build(spec);
      const faults = noFaults();
      faults.broken[broken] = true;
      model.update(frame(spec, 300, { faults }));
      for (let w = 0; w < WHEELS; w++) {
        const { lit, gap } = model.lineState(w);
        const mine = circuitOf(spec.circuits, w) === broken;
        expect(lit > 0.05).toBe(!mine);
        expect(gap >= 0).toBe(w === faultWheel(spec, broken));
        // The gap is in the pipe, clear of the hose.
        if (gap >= 0) expect(gap).toBeLessThan(model.layout.wheelLines[w]!.pipeLength - 0.2);
      }
      const drops = model.group.children.find((o) => o.userData.part === 'brk.leak')!;
      expect(drops.visible).toBe(true);
      model.update(frame(spec, 300));
      expect(drops.visible).toBe(false);
    }
  });

  it('air stands in the lines of its own circuit and shrinks under pressure', () => {
    const model = build(spec);
    const faults = noFaults();
    faults.airM3[0] = M3(4e-6);
    model.update(frame(spec, 0, { faults }));
    const loose = model.lineState(FL).air;
    expect(loose).toBeGreaterThan(0.5);
    expect(model.lineState(RL).air).toBe(0);
    model.update(frame(spec, 200, { faults }));
    const pressed = model.lineState(FL).air;
    expect(pressed).toBeGreaterThan(0);
    expect(pressed).toBeLessThan(loose / 3);
  });

  it('vapour stands at the brake that boiled, and is not drawn a second time as air', () => {
    const model = build(spec);
    const faults = noFaults();
    faults.airM3[0] = M3(3e-6);
    model.update(frame(spec, 0, { faults, vapourM3: [0, 3e-6, 0, 0] }));
    expect(model.lineState(FR).vapour).toBeGreaterThan(0.5);
    for (const w of [FL, RL, RR]) expect(model.lineState(w).vapour).toBe(0);
    for (let w = 0; w < WHEELS; w++) expect(model.lineState(w).air).toBeCloseTo(0, 9);
  });
});

describe('the modulator', () => {
  it('has an inlet and an outlet for each wheel, open and shut without current', () => {
    const { spec } = CASES[0]!;
    const model = build(spec);
    const inlets = byPart(model, 'brk.inlet-valve');
    const outlets = byPart(model, 'brk.outlet-valve');
    expect([inlets.ids.length, outlets.ids.length]).toEqual([WHEELS, WHEELS]);
    const stems = model.group.children.filter((o) => (o.userData.instanceParts as string[] | undefined)?.includes('brk.inlet-valve'))[1] as THREE.InstancedMesh;
    const x = (i: number): number => instance(stems, i).elements[12]!;
    model.update(frame(spec, 200));
    const rest = Array.from({ length: 8 }, (_, i) => x(i));
    const wheel = RR;
    const slot = model.layout.block!.inlets.findIndex((i) => i.wheel === wheel);
    const held = frame(spec, 200);
    const pressures = [...(held.state as HydraulicState).pressure];
    pressures[wheel] = Pa(1e6);
    model.update({ ...held, wheelPa: pressures, valves: { inlets: [1, 1, 1, 0], outlets: [0, 0, 0, 1], pump: Rad(1) } });
    const now = Array.from({ length: 8 }, (_, i) => x(i));
    now.forEach((at, i) => expect(Math.abs(at - rest[i]!) > 0.01).toBe(i === slot || i === slot + WHEELS));
    expect(model.lineState(wheel).lit).toBeLessThan(model.lineState(RL).lit);
  });

  it('is there only with ABS or by wire', () => {
    for (const { spec } of CASES) expect(!!hydraulicsLayout(spec, pressPlacement(spec)).block).toBe(spec.abs || spec.booster.kind === 'by-wire');
  });
});

describe('the model', () => {
  it.each(CASES)('stays within its draws in every view: $name', ({ spec }) => {
    const model = build(spec);
    const faults = noFaults();
    faults.broken[0] = true;
    for (const f of [frame(spec, 300), frame(spec, 300, { faults })]) {
      for (const view of ['solid', 'xray', 'mechanism'] as ViewMode[]) {
        for (const cut of [false, true]) {
          model.setView(view);
          model.setCut(cut);
          model.update(f);
          expect(drawCalls(model.group), `${view} ${cut}`).toBeLessThanOrEqual(DRAWS);
        }
      }
    }
  });

  it.each(CASES)('has a card for every part: $name', ({ spec }) => {
    const model = build(spec);
    for (const o of model.group.children) {
      const { part, partOf, instanceParts } = o.userData as { part?: string; partOf?: string[]; instanceParts?: string[] };
      const keys = [...(part ? [part] : []), ...(partOf ?? []), ...(instanceParts ?? [])];
      expect(keys.length).toBeGreaterThan(0);
      for (const key of keys) expect(model.parts[key], key).toBeDefined();
    }
  });

  it('draws nothing that is not a number', () => {
    for (const { spec, placement } of EACH) {
      const model = build(spec, placement);
      model.update(frame(spec, 300));
      for (const o of model.group.children as THREE.Mesh[]) {
        expect(o.position.toArray().every(Number.isFinite)).toBe(true);
        expect((o.geometry.getAttribute('position').array as Float32Array).every(Number.isFinite), String(o.userData.part)).toBe(true);
      }
    }
  });

  it('gives every look back after a ghost, a highlight and a failure', () => {
    const { spec } = CASES[0]!;
    const model = build(spec);
    const look = (): string =>
      JSON.stringify((model.group.children as THREE.Mesh[]).map((o) => [o.material].flat().map((m) => { const s = m as THREE.MeshStandardMaterial; return [s.color.getHex(), s.emissive.getHex(), s.emissiveIntensity, s.opacity, s.transparent, s.depthWrite]; })));
    model.update(frame(spec, 200));
    const before = look();
    model.setGhost(0.2);
    model.setHighlight(true);
    model.setFailure('brk.booster');
    expect(look()).not.toBe(before);
    model.setFailure(null);
    model.setHighlight(false);
    model.setGhost(1);
    expect(look()).toBe(before);
  });
});
