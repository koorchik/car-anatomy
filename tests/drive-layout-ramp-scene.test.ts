// The scene «Wheel on a ramp» (stage V8b) without the page: its words are read from the same K2 runs the picture plays, and
// the car, leaned as the record has it, stands with its wheels on the drawn ramp and road.

import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { carEngineSpec } from '../src/data/car-engine.ts';
import { carById } from '../src/data/cars.ts';
import { cgHeightOf, DRIVE_SCENES, layoutPage } from '../src/data/drive-layouts.ts';
import { buildTwoAxleDrive, drivelineRecords } from '../src/data/driveline-drive.ts';
import { drivelineById } from '../src/data/drivelines.ts';
import { k2RunOf, type K2Request } from '../src/data/k2-car.ts';
import { k2ChassisDesign } from '../src/data/k2-chassis.ts';
import { FOUR_CLUTCHES } from '../src/drive-layout/awd-flow.ts';
import { newDrivelineFrame } from '../src/drive-layout/driveline-frame.ts';
import type { K2Moment, K2Record } from '../src/drive-layout/k2-record.ts';
import { newOverlayFrame } from '../src/drive-layout/overlay-frame.ts';
import { ownLink, RAMP_FOOT_M, RAMP_STEPS, rampSetting, type RampStep } from '../src/drive-layout/ramp.ts';
import { RampPose } from '../src/drive-layout/ramp-pose.ts';
import { gearboxSpec } from '../src/drivetrain/catalogue.ts';
import type { CentreDef } from '../src/drivetrain/awd-car.ts';
import { TORSEN_TBR } from '../src/drivetrain/awd-rig.ts';
import { buildEngine } from '../src/engine/kinematics.ts';
import { leanBody } from '../src/scene/driveline/car-body.ts';
import { planDriveline, type CarPlan } from '../src/scene/driveline/plan.ts';
import { RampRoad, WheelBars } from '../src/scene/driveline/ramp-road.ts';
import { FORCE_SCALE } from '../src/scene/suspension/overlays.ts';
import { k2Key } from '../src/ui/drivetrains/k2-runner.ts';
import { rampCaption, rampOutcome, rampResult, rampState } from '../src/ui/drivetrains/layout/ramp-words.ts';
import { num } from '../src/ui/drivetrains/words.ts';
import { cgBehindFrontAxleM, type Vec3 } from '../src/vehicle/car.ts';
import { LOW_SPEED_MS, tyreFor } from '../src/vehicle/tyre.ts';
import type { BodyCarId } from '../src/data/ids.ts';
import { MetresPerS, NewtonMetresPerRad, Newtons, Seconds, Watts } from '../src/shared/units.ts';

const LC = 'toyota-land-cruiser-100';
const STI = 'subaru-wrx-sti-va';
const GR = 'toyota-gr-yaris';
const LUAZ = 'luaz-969m';
const centreOf = (id: BodyCarId): CentreDef => buildTwoAxleDrive(id).awd.centre;
const FR = 1;
const RL = 2;

const request = (id: BodyCarId, step: RampStep): K2Request => ({ car: id, lane: 'own', figures: { cgHeightM: cgHeightOf(carById(id)!).m }, surfaceMu: [1, 1, 1, 1], ...rampSetting(centreOf(id), step) });
const SHAFTS = ['front-left', 'front-right', 'rear-left', 'rear-right', 'front-prop', 'rear-prop'];
const poseOf = (id: BodyCarId, record: K2Record): RampPose =>
  new RampPose(
    { car: carById(id)!, driveline: drivelineById(id)!, tyre: tyreFor(carById(id)!).set, surfaceMu: 1, ground: 'dry', shafts: SHAFTS, clutches: FOUR_CLUTCHES, stiffness: { half: NewtonMetresPerRad(1e4), prop: NewtonMetresPerRad(1e4) }, fullW: Watts(5e4), frontShare: 0.5 },
    record,
  );
const planOf = (id: BodyCarId): CarPlan => {
  const car = carById(id)!;
  return planDriveline({ car, driveline: drivelineById(id)!, engine: buildEngine(carEngineSpec(car.engine)!), gearbox: gearboxSpec(drivelineRecords(id).gearbox) });
};
const rim = (pose: RampPose, wheel = RL): number => pose.moment.kappa[wheel]! * Math.max(LOW_SPEED_MS, Math.abs(pose.moment.vx[wheel]!));

const poses = new Map<string, RampPose>();
const run = (id: BodyCarId, step: RampStep): RampPose => poses.get(`${id} ${step}`)!;

beforeAll(() => {
  for (const step of RAMP_STEPS) poses.set(`${STI} ${step}`, poseOf(STI, k2RunOf(request(STI, step)).finish()));
  for (const id of [LC, GR, LUAZ] as const) poses.set(`${id} lock`, poseOf(id, k2RunOf(request(id, 'lock')).finish()));
}, 120_000);

describe('where the scene is', () => {
  it('is on the pages of cars with both axles driven through a gearbox and with a chassis to drive', () => {
    const { shown } = DRIVE_SCENES.find((s) => s.id === 'air')!;
    expect(shown).toEqual(expect.arrayContaining(['part-time', 'full-time', 'centre-lsd', 'hang-on']));
    for (const id of shown) {
      expect(() => buildTwoAxleDrive(layoutPage(id)!.car), id).not.toThrow();
      expect(k2ChassisDesign(layoutPage(id)!.car), id).not.toBeNull();
    }
  });

  it('asks for four different runs', () => {
    for (const id of [LC, STI, GR, LUAZ] as const) expect(new Set(RAMP_STEPS.map((step) => k2Key(request(id, step)))).size, id).toBe(RAMP_STEPS.length);
  });
});

describe('the words of the steps', () => {
  it('say the figures of the model and no others', () => {
    for (const id of [LC, STI, GR, LUAZ] as const)
      for (const step of RAMP_STEPS) {
        const { title, text } = rampCaption(step, { link: ownLink(centreOf(id)), slipLimited: id !== LC && id !== LUAZ });
        expect(`${title} ${text}`, `${id} ${step}`).not.toMatch(/NaN|undefined|\{/);
        const said = (text.match(/\d+/g) ?? []).map(Number);
        for (const n of said) expect([TORSEN_TBR, 0], `${id} ${step}: ${text}`).toContain(n);
      }
  });

  it('follow the run: level, up the ramp, the wheel spinning, the car standing', () => {
    const pose = run(STI, 'open');
    const seen: string[] = [];
    for (let t = 0; t <= pose.endS; t += 0.05) {
      pose.read(Seconds(t));
      const state = rampState(pose.moment, rim(pose), RAMP_FOOT_M);
      if (state !== seen.at(-1)) seen.push(state);
    }
    expect(seen.slice(0, 3)).toEqual(['level', 'climbs', 'spins']);
    expect(seen.at(-1)).toBe('stands');
    const { moment: m, rest } = pose;
    const push = pose.push({ slopeN: Newtons(0), pullN: Newtons(0) });
    const line = rampResult(m, push, rim(pose), RAMP_FOOT_M, rest.fz[RL]!);
    expect(line).toContain(`${num(push.slopeN / 1000, 1)} кН, привід дає ${num(push.pullN / 1000, 1)} кН`);
    expect(line).toContain('авто стоїть');
    // Weaker than the ramp all the time the car stands, and never the swing of the shafts as the wheel lets go.
    expect(push.pullN).toBeLessThan(push.slopeN);
    for (let t = 0; t <= pose.endS; t += 0.05) {
      pose.read(Seconds(t));
      expect(pose.push(push).pullN, t.toFixed(2)).toBeLessThan(4000);
    }
  });

  it('with the axles tied go on without a wheel that spins, and have a line for a light front one that slips with it', () => {
    for (const id of [LC, STI, GR, LUAZ] as const) {
      const pose = run(id, 'lock');
      const states = new Set<string>();
      for (let t = 0; t <= pose.endS; t += 1 / 60) {
        pose.read(Seconds(t));
        states.add(rampState(pose.moment, rim(pose), RAMP_FOOT_M, rim(pose, FR)));
      }
      expect(states.has('spins'), id).toBe(false);
      expect(states.has('stands'), id).toBe(false);
      // On the dry ramp even the Land Cruiser's front right wheel, the lightest of the three, holds its part of the push.
      expect(states.has('scrabbles'), id).toBe(false);
    }
    const { moment: m } = run(LC, 'lock');
    expect(rampState({ ...m, v: MetresPerS(0.2) }, 2, RAMP_FOOT_M, 2)).toBe('scrabbles');
    expect(rampResult({ ...m, v: MetresPerS(0.2) }, { slopeN: Newtons(0), pullN: Newtons(0) }, 2, RAMP_FOOT_M, 1, 2)).toContain('разом із заднім лівим');
  });

  it('end with the car standing on the first two and going on the last two', () => {
    const past = (step: RampStep): number => run(STI, step).endX - run(STI, 'open').endX;
    const end = (step: RampStep): K2Moment => run(STI, step).read(run(STI, step).endS);
    const outcome = (step: RampStep): string => rampOutcome(run(STI, step).stands, step, past(step), end(step).brakeNm[RL]!);
    expect(RAMP_STEPS.map((step) => run(STI, step).stands)).toEqual([true, true, false, false]);
    expect(outcome('open')).toContain('Стоїть.');
    expect(outcome('torsen')).toContain(`на ${num(100 * past('torsen'))} см далі`);
    expect(outcome('brake')).toContain(`Рушило: вистачило ${num(end('brake').brakeNm[RL]!)} Н·м`);
    expect(outcome('lock')).toContain('Їде далі');
    const pose = run(STI, 'lock');
    pose.read(pose.endS);
    expect(rampResult(pose.moment, pose.push({ slopeN: Newtons(0), pullN: Newtons(0) }), rim(pose), RAMP_FOOT_M, 1)).toContain('авто їде далі');
  });
});

describe('the pose of the car on the ramp', () => {
  it('stands level at the start and leans away from the ramp', () => {
    const pose = run(STI, 'lock');
    pose.read(Seconds(0));
    expect(pose.body()).toEqual({ heaveM: 0, roll: 0, pitch: 0 });
    pose.read(pose.endS);
    // The left side and the nose are up.
    expect(pose.body().roll).toBeGreaterThan(0.1);
    expect(pose.body().pitch).toBeLessThan(0);
  });

  it('keeps the wheel in the air turning after the record of a car that stands has ended, and nothing else', () => {
    const pose = run(STI, 'torsen');
    const [a, b] = [newDrivelineFrame(), newDrivelineFrame()];
    pose.read(pose.endS);
    const omega = pose.moment.omega[RL]!;
    expect(omega).toBeGreaterThan(10);
    pose.frame(a);
    pose.read(Seconds(pose.endS + 2));
    pose.frame(b);
    expect(b.angles.wheels[RL]! - a.angles.wheels[RL]!).toBeCloseTo(2 * omega, 6);
    expect(b.angles.engine).toBeGreaterThan(a.angles.engine!);
    for (const k of [0, 1, 3]) expect(b.angles.wheels[k], `${k}`).toBe(a.angles.wheels[k]);
    expect(b.angles.roads).toEqual(a.angles.roads);
  });

  it('draws the car’s wheels on the ramp and the road, and the lifted one over it', () => {
    for (const id of [LC, STI, GR, LUAZ] as const) {
      const car = carById(id)!;
      const plan = planOf(id);
      const pose = run(id, 'lock');
      const cg: Vec3 = [-cgBehindFrontAxleM(car), 0, cgHeightOf(car).m];
      const at = (p: Vec3): THREE.Vector3 => new THREE.Vector3(-p[1] * 10, p[2] * 10, -(p[0] - plan.midX) * 10);
      const road = new RampRoad(plan, RAMP_FOOT_M);
      const frame = newDrivelineFrame();
      const holder = new THREE.Group();
      for (const t of [0, 0.5 * pose.endS, pose.endS]) {
        const m = pose.read(Seconds(t));
        pose.frame(frame);
        const { heaveM, roll, pitch } = pose.body();
        leanBody(holder, at(cg), heaveM, pitch, roll);
        holder.updateMatrixWorld(true);
        road.setDistance(m.x);
        [plan.front, plan.rear].flatMap(({ wheels, tyre }) => wheels.map((w) => ({ w, r: tyre.radiusMm / 1000 }))).forEach(({ w, r }, k) => {
          const hub = at([w[0], w[1], w[2] + frame.groundM![k]!]).applyMatrix4(holder.matrixWorld);
          // What stands under the hub: the slope for the front left wheel, its rim circle touching it, or the flat road.
          const ahead = k === 0 ? (road.group.position.z - hub.z) / 10 : 0;
          const need = 10 * (Math.max(0, RampRoad.heightAt(ahead) + (ahead > 0 ? r * (1 / Math.cos((20 * Math.PI) / 180) - 1) : 0)) + r);
          const gap = (hub.y - need) / 10;
          if (k === RL && t === pose.endS) expect(gap, `${id} lifted`).toBeGreaterThan(0.01);
          // The drawn tyre is not squashed by its load: a wheel that took load sinks by what its tyre gave, up to 2 cm, and
          // one that lost it stands off by as much, more on the car that leans 16° and a millimetre more on the light LuAZ,
          // for the chassis leans by small angles.
          else {
            const pressed = m.fz[k]! >= pose.rest.fz[k]!;
            expect(gap, `${id} wheel ${k} at ${t.toFixed(1)} s`).toBeGreaterThan(pressed ? -0.02 : -1e-6);
            expect(gap, `${id} wheel ${k} at ${t.toFixed(1)} s`).toBeLessThan(pressed ? 1e-6 : id === LC ? 0.05 : id === LUAZ ? 0.022 : 0.02);
          }
        });
      }
      expect(road.calls).toBeLessThanOrEqual(3);
      road.dispose();
    }
  });
});

describe('the bars over the wheels', () => {
  it('are nothing until a run has loads for them', () => {
    const bars = new WheelBars(planOf(STI));
    const mesh = bars.group.children[0] as THREE.InstancedMesh;
    const m = new THREE.Matrix4();
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, m);
      expect(new THREE.Vector3().setFromMatrixScale(m).length(), `${i}`).toBe(0);
    }
    bars.dispose();
  });

  it('are as tall as the load, with the part it gained or lost against rest, in one draw call', () => {
    const plan = planOf(STI);
    const bars = new WheelBars(plan);
    const rest = [4000, 4000, 3000, 3000];
    bars.update([7000, 1000, 0, 6000], rest, [0, 0, 0, 0], RL);
    const mesh = bars.group.children[0] as THREE.InstancedMesh;
    const m = new THREE.Matrix4();
    const height = (i: number): number => {
      mesh.getMatrixAt(i, m);
      return new THREE.Vector3().setFromMatrixScale(m).y;
    };
    [7000, 1000, 0, 6000].forEach((now, k) => {
      expect(height(3 * k), `${k} kept`).toBeCloseTo(Math.min(now, rest[k]!) * FORCE_SCALE, 6);
      expect(height(3 * k + 1), `${k} moved`).toBeCloseTo(Math.abs(now - rest[k]!) * FORCE_SCALE, 6);
    });
    expect(bars.group.children).toHaveLength(1);
    bars.dispose();
  });

  it('hand the overlays the same loads', () => {
    const pose = run(STI, 'lock');
    const out = newOverlayFrame({ shafts: SHAFTS, clutches: FOUR_CLUTCHES } as unknown as Parameters<typeof newOverlayFrame>[0]);
    const m = pose.read(pose.endS);
    pose.overlay(out);
    expect(Array.from(out.fz)).toEqual(Array.from(m.fz));
    expect(out.groundM[RL]).toBeCloseTo(m.travel[RL]! - pose.rest.travel[RL]!, 9);
  });
});
