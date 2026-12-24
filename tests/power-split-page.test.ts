// The power-split page (stage K15b): what it shows follows the box's two free motions and the sets' equation; the
// nomogram puts each set's three points on one line, with MG1 below zero once the car outruns the engine; the 3D draws
// every member where the derivation says and gives each part a card; and demonstration 13 drives the Prius: it pulls
// away with the engine stopped, MG1 starts the engine without a starter, and MG1 changes direction at the speed the
// teeth give.

import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { synthConfig } from '../src/audio/synth.ts';
import { buildPowerSplitDrive } from '../src/data/car-drive.ts';
import { ENGINE_CARRIER, MG1_ROTOR, MG2_ROTOR, REDUCTION_CARRIER, RING } from '../src/drivetrain/layouts/power-split.ts';
import { levers } from '../src/drivetrain/nomogram.ts';
import { hybridLoadSpec } from '../src/drivetrain/power-split-car.ts';
import { mg1RpmOf, mg1StillKmh, outputOfRoad, readableScale, SplitAngles, splitMemberSpeeds } from '../src/drivetrain/power-split-view.ts';
import { buildEngine } from '../src/engine/kinematics.ts';
import { LoadedCrank } from '../src/engine/loaded-crank.ts';
import { EngineSim } from '../src/engine/sim.ts';
import { POWER_SPLIT_PARTS } from '../src/scene/gearbox/power-split-parts.ts';
import { PowerSplitModel } from '../src/scene/gearbox/power-split-model.ts';
import type { SceneModel } from '../src/scene/model-types.ts';
import { CrankRadPerS, CrankRpm, MetresPerS, RadPerS, Rpm, RPM_PER_RAD_S, Seconds } from '../src/shared/units.ts';
import { drivenTyreRadiusM } from '../src/vehicle/car.ts';
import { HybridLoad } from '../src/vehicle/hybrid-load.ts';
import { HOLD_RPM, powerSplitDemo, type SplitControls, type SplitDemoStep, type SplitView } from '../src/ui/gearboxes/power-split/demo.ts';
import { nomogramColumns, powerSplitNomogramSvg } from '../src/ui/gearboxes/power-split/nomogram-svg.ts';
import { partIn } from '../src/scene/parts-registry.ts';

// The cast aluminium's bump map is drawn on a canvas, which nothing here looks at.
const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });

const pd = buildPowerSplitDrive('toyota-prius-xw30');
const box = pd.box;
const kin = pd.kin;
const radius = drivenTyreRadiusM(pd.car);
const at = (speeds: number[], id: string): number => speeds[box.members.indexOf(id)]!;

describe('the power-split view', () => {
  it('turns every member by the sets’ equation: 30·ω_MG1 + 78·ω_ring = 108·ω_engine, and MG2 2.636 times the ring, backward', () => {
    for (const [we, wo] of [[0, 30], [200, 0], [157, 80], [300, 150]] as const) {
      const v = splitMemberSpeeds(box, CrankRadPerS(we), RadPerS(wo));
      expect(30 * at(v, MG1_ROTOR) + 78 * at(v, RING), `${we} ${wo}`).toBeCloseTo(108 * at(v, ENGINE_CARRIER), 6);
      expect(at(v, ENGINE_CARRIER)).toBeCloseTo(we, 9);
      expect(at(v, MG2_ROTOR) / at(v, RING) || -58 / 22).toBeCloseTo(-58 / 22, 6);
      expect(at(v, REDUCTION_CARRIER)).toBeCloseTo(0, 9);
      expect(mg1RpmOf(kin, CrankRpm(we * RPM_PER_RAD_S), RadPerS(wo))).toBeCloseTo(at(v, MG1_ROTOR) * RPM_PER_RAD_S, 6);
    }
  });

  it('puts MG1 at rest where the ring turns 108/78 times the engine: 73.7 km/h with the engine at 1500 rpm', () => {
    const kmh = mg1StillKmh(kin, CrankRpm(1500), radius);
    expect(kmh).toBeCloseTo(73.74, 1);
    const wo = outputOfRoad(MetresPerS(kmh / 3.6), radius);
    expect(mg1RpmOf(kin, CrankRpm(1500), wo)).toBeCloseTo(0, 6);
    expect((at(splitMemberSpeeds(box, CrankRadPerS(1500 / RPM_PER_RAD_S), wo), RING) * RPM_PER_RAD_S) / 1500).toBeCloseTo(108 / 78, 9);
  });

  it('moves the angles as P times the base angles, and slows both speeds by one factor in the readable time', () => {
    const a = new SplitAngles(box);
    a.step(Seconds(0.5), CrankRadPerS(100), RadPerS(20));
    a.step(Seconds(0.25), CrankRadPerS(40), RadPerS(-8));
    const speeds = splitMemberSpeeds(box, CrankRadPerS(1), RadPerS(1));
    const angles = a.angles();
    box.members.forEach((id, i) => {
      const row = box.P[i]!;
      expect(angles[i], id).toBeCloseTo(row[0]! * 60 + row[1]! * 8, 9);
    });
    expect(speeds).toHaveLength(box.members.length);
    const k = readableScale(CrankRpm(3000), Rpm(1500), (rpm) => rpm * 0.6);
    expect(k).toBeCloseTo(0.1, 9);
    expect(readableScale(CrankRpm(0), Rpm(0), () => 5)).toBe(1);
  });
});

describe('the nomogram', () => {
  it('stands the columns at distances proportional to the teeth, the reduction lever mirrored onto the ring', () => {
    const cols = nomogramColumns(box);
    const x = (id: string) => cols.find((c) => c.member === id)!.x;
    expect((x(ENGINE_CARRIER) - x(MG1_ROTOR)) / (x(RING) - x(MG1_ROTOR))).toBeCloseTo(78 / 108, 9);
    expect((x(REDUCTION_CARRIER) - x(RING)) / (x(MG2_ROTOR) - x(RING))).toBeCloseTo(22 / 80, 9);
    expect(levers(box)).toHaveLength(2);
  });

  const nodes = (svg: string): Map<string, [number, number]> => {
    const out = new Map<string, [number, number]>();
    for (const m of svg.matchAll(/<circle class="nm-node" cx="([\d.-]+)" cy="([\d.-]+)"[^>]*><title>([^:]+):/g)) out.set(m[3]!, [Number(m[1]), Number(m[2])]);
    return out;
  };
  const zeroY = (svg: string): number => Number(svg.match(/class="nm-zero"[^>]*y1="([\d.-]+)"/)![1]);

  it('draws each set’s three points on one straight line, at every speed of the engine and the car', () => {
    for (const [rpm, kmh] of [[0, 30], [1500, 20], [1500, 120], [4000, 60]] as const) {
      const svg = powerSplitNomogramSvg({ box, kin, engineRpm: rpm, outputOmega: outputOfRoad(MetresPerS(kmh / 3.6), radius) });
      expect(svg).not.toContain('NaN');
      const n = nodes(svg);
      expect(n.size).toBe(5);
      type Point = [number, number];
      const [a, b, c, d, e] = ['MG1', 'Двигун', 'Коронна', 'Водило 2', 'MG2'].map((k) => n.get(k)!) as [Point, Point, Point, Point, Point];
      // How far the middle point lies off the line through the outer two, px (the drawing rounds to 0.1 px).
      const bend = (p: [number, number], q: [number, number], r: [number, number]) => ((q[1] - p[1]) * (r[0] - p[0]) - (r[1] - p[1]) * (q[0] - p[0])) / Math.hypot(r[0] - p[0], r[1] - p[1]);
      expect(Math.abs(bend(a, b, c)), `${rpm} ${kmh}`).toBeLessThan(0.2);
      expect(Math.abs(bend(c, d, e)), `${rpm} ${kmh}`).toBeLessThan(0.2);
      // The held carrier stays at zero.
      expect(d[1]).toBeCloseTo(zeroY(svg), 0);
    }
  });

  it('shows MG1 below zero once the car outruns the engine, above it before, and at zero at the computed speed', () => {
    const svgAt = (kmh: number) => powerSplitNomogramSvg({ box, kin, engineRpm: HOLD_RPM, outputOmega: outputOfRoad(MetresPerS(kmh / 3.6), radius) });
    const still = mg1StillKmh(kin, CrankRpm(HOLD_RPM), radius);
    const y = (kmh: number) => nodes(svgAt(kmh)).get('MG1')![1];
    const zero = zeroY(svgAt(0));
    expect(y(still - 10)).toBeLessThan(zero);
    expect(y(still + 10)).toBeGreaterThan(zero);
    expect(y(still)).toBeCloseTo(zero, 0);
  });

  it('keeps the engine on the lever when MG1 runs past the scale, marks that point hollow and marks MG1’s limit', () => {
    // On the table the free engine can rev with the car standing: MG1 then turns 3.6 times the engine, past its limit.
    const svg = powerSplitNomogramSvg({ box, kin, engineRpm: 5000, outputOmega: 0, mg1MaxRpm: 10000 });
    expect(svg).toMatch(/<circle class="nm-node nm-off"[^>]*><title>MG1:/);
    const n = nodes(svg);
    const engine = n.get('Двигун')!;
    const ring = n.get('Коронна')!;
    const [x1, y1, x2, y2] = svg.match(/<line class="nm-lever" [^>]*x1="([\d.-]+)" y1="([\d.-]+)" x2="([\d.-]+)" y2="([\d.-]+)"/)!.slice(1).map(Number) as [number, number, number, number];
    expect(x2).toBeCloseTo(ring[0], 1);
    expect(y2).toBeCloseTo(ring[1], 1);
    // The engine's point lies on the line from MG1's true (off-scale) height to the ring.
    expect(y1 + ((y2 - y1) * (engine[0] - x1)) / (x2 - x1)).toBeCloseTo(engine[1], 0);
    expect(svg.match(/class="nm-limit"/g)).toHaveLength(2);
  });

  it('draws torque arrows only when it has torques', () => {
    const plain = powerSplitNomogramSvg({ box, kin, engineRpm: 2000, outputOmega: 50 });
    expect(plain).not.toContain('nm-torque');
    const arrows = powerSplitNomogramSvg({ box, kin, engineRpm: 2000, outputOmega: 50, torques: { mg1: -30, engine: 100, mg2: -100 }, limits: { mg1: 48, engine: 142, mg2: 207 } });
    expect(arrows.match(/nm-torque/g)).toHaveLength(3);
  });
});

describe('the power-split model', () => {
  const model = new PowerSplitModel(box);

  it('is a SceneModel that turns every member by its angle and keeps the planets on their circles', () => {
    const typed: SceneModel<{ angles: number[]; meshPower: number[] }> = model;
    expect(typed.group).toBeInstanceOf(THREE.Group);
    const angles = new SplitAngles(box);
    for (let i = 0; i < 6; i++) {
      angles.step(Seconds(0.031), CrankRadPerS(150), RadPerS(40));
      model.update({ angles: angles.angles(), meshPower: box.meshes.map(() => 0.5) });
      for (const [member, copies] of Object.entries(box.planets)) {
        const k = copies.carrier === ENGINE_CARRIER ? 1 : 2;
        model.group.updateMatrixWorld(true);
        const axis = new THREE.Vector3().setFromMatrixPosition(model.mounted.matrixWorld);
        for (const c of model.planetCentres(k)) expect(Math.hypot(c.x - axis.x, c.y - axis.y) / 0.01, member).toBeCloseTo(copies.radius, 4);
      }
    }
  });

  it('puts MG1 on the engine’s side of the sets and MG2 behind them', () => {
    const { mg1, mg2 } = model.motorPlaces();
    const split = -box.spec.gears.find((g) => g.id === 'sun-1')!.z * 0.01;
    const reduction = -box.spec.gears.find((g) => g.id === 'sun-2')!.z * 0.01;
    expect(mg1).toBeGreaterThan(split);
    expect(mg2).toBeLessThan(reduction);
  });

  it('gives every part a card, hides the stators in the mechanism and keeps to the budget', () => {
    const keys = new Set<string>();
    model.group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) keys.add(o.userData.part as string);
    });
    for (const key of keys) expect(partIn(POWER_SPLIT_PARTS, key), key).toBeDefined();
    expect([...keys]).toEqual(expect.arrayContaining(['gbx-mg1', 'gbx-mg2', 'gbx-mg1-stator', 'gbx-mg2-stator', 'gbx-ps-planet', 'gbx-ps-ring']));
    model.setView('mechanism');
    let statorShown = false;
    model.group.traverseVisible((o) => {
      if (o.userData.part === 'gbx-mg1-stator' || o.userData.part === 'gbx-mg2-stator') statorShown = true;
    });
    expect(statorShown).toBe(false);
    model.setView('xray');
    const high = model.drawStats();
    expect(high.draws).toBeLessThan(150);
    expect(high.triangles).toBeLessThan(400_000);
    const low = new PowerSplitModel(box, { quality: 'low' });
    expect(low.drawStats().triangles).toBeLessThan(high.triangles);
    low.dispose();
  });
});

/** The Prius on the crank of a real engine, as the page's Drive has it, with a reset that puts a fresh car on. */
function rig() {
  const spec = hybridLoadSpec(pd);
  const sim = new EngineSim(synthConfig(buildEngine(pd.engine)).sim);
  let load!: HybridLoad;
  const attach = (): void => {
    load = new HybridLoad(spec);
    sim.attach(new LoadedCrank(pd.map, load));
  };
  attach();
  const controls: SplitControls = {
    pedal: (value) => load.command({ kind: 'hybrid', action: 'pedal', value }),
    brake: (value) => load.command({ kind: 'hybrid', action: 'brake', value }),
    hold: (rpm) => load.command({ kind: 'hybrid', action: 'hold', rpm: rpm as CrankRpm | null, share: 0.85 }),
    reset: attach,
  };
  const states = new Set<string>();
  const view = (): SplitView => {
    const out = load.vehicle.solver.core.members.indexOf(box.spec.output);
    return {
      engineRpm: sim.rpm,
      running: sim.state === 'running',
      speed: load.chassis.v,
      mg1Rpm: load.control.mg1Omega * RPM_PER_RAD_S,
      mg2Rpm: load.control.mg2Omega * RPM_PER_RAD_S,
      ringRpm: load.vehicle.solver.memberSpeed(out) * kin.ring * RPM_PER_RAD_S,
    };
  };
  const dt = Math.min(0.001, spec.maxStepS);
  /** Runs a step at 60 frames a second of the car's time; `each` sees every frame. */
  const run = (step: SplitDemoStep, each?: (v: SplitView) => void): number => {
    let t = 0;
    for (;;) {
      for (let i = 0; i < 16; i++) {
        sim.step(Seconds(dt));
        states.add(sim.state);
      }
      t += 16 * dt;
      const v = view();
      each?.(v);
      if (step.frame(v, controls, 16 * dt) || t > 90) return t;
    }
  };
  return { run, states, view };
}

describe('demonstration 13 on the Prius', () => {
  const steps = powerSplitDemo({ kin, radiusM: radius, evMaxKmh: pd.hybrid.control.evMaxKmh });

  it('has five steps: electric pull-away, MG1 starts the engine, cruising, MG1 changes direction, hard acceleration', () => {
    expect(steps).toHaveLength(5);
  });

  it('pulls away on MG2 with the engine stopped and MG1 turning backward', () => {
    const r = rig();
    let most = 0;
    let rolling = 0;
    r.run(steps[0]!, (v) => {
      if (v.speed > 1) {
        most = Math.max(most, v.engineRpm);
        rolling++;
        expect(v.mg1Rpm).toBeLessThan(0);
      }
    });
    expect(rolling).toBeGreaterThan(60);
    expect(most).toBeLessThan(1);
    expect(r.view().speed * 3.6).toBeGreaterThanOrEqual(20);
    expect([...r.states]).toEqual(['off']);
    expect(steps[0]!.result()).toMatch(/км\/год/);
  }, 60_000);

  it('starts the engine with MG1 from rest to running, never cranking it, within two seconds of the press', () => {
    const r = rig();
    r.run(steps[1]!);
    expect(r.states.has('cranking')).toBe(false);
    expect(r.states.has('running')).toBe(true);
    const s = Number(steps[1]!.result().match(/через ([\d,]+) с/)![1]!.replace(',', '.'));
    expect(s).toBeLessThan(2);
  }, 60_000);

  it('has MG1 change direction at the speed the teeth give, to within the driving tyres’ slip (2 %)', () => {
    const r = rig();
    r.run(steps[3]!);
    const [measured, calc] = steps[3]!.result().match(/([\d,]+) км\/год/g)!.map((s) => Number(s.replace(/[^\d,]/g, '').replace(',', '.')));
    expect(calc).toBeCloseTo(mg1StillKmh(kin, CrankRpm(HOLD_RPM), radius), 1);
    expect(Math.abs(measured! - calc!) / calc!).toBeLessThan(0.02);
    expect(measured).toBeLessThanOrEqual(calc!);
  }, 60_000);

  it('cruises with the engine slow and MG1 near zero or backward, and floored takes the engine high at once', () => {
    const r = rig();
    r.run(steps[2]!);
    const cruise = r.view();
    expect(cruise.running).toBe(true);
    expect(Math.abs(cruise.speed * 3.6 - 90)).toBeLessThan(5);
    expect(cruise.engineRpm).toBeLessThan(2500);
    expect(cruise.mg1Rpm).toBeLessThan(1500);
    let at40 = Number.NaN;
    let stood = false;
    r.run(steps[4]!, (v) => {
      // The step puts a fresh car on first: from its standstill on.
      if (v.speed < 0.1) stood = true;
      if (stood && Number.isNaN(at40) && v.speed * 3.6 >= 40) at40 = v.engineRpm;
    });
    expect(at40).toBeGreaterThan(3000);
  }, 120_000);
});
