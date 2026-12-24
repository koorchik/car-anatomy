// The gas in a turn (stage V5d). The signs are those of docs/research/drivetrains.md §3.3: the thrust eats the side grip
// of the axle it stands on, so the same body runs wide with front drive, turns in with rear drive, and with both axles
// driven stays between the two. The captions and the picture read the same K2 records.

import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { centreLevelsOf } from '../src/data/centre-levels.ts';
import { drivelineRecords } from '../src/data/driveline-drive.ts';
import { cgHeightOf, DRIVE_SCENES, layoutPage } from '../src/data/drive-layouts.ts';
import { k2Build, k2RunOf, type K2Request } from '../src/data/k2-car.ts';
import { drivelineById } from '../src/data/drivelines.ts';
import { k2ChassisDesign } from '../src/data/k2-chassis.ts';
import {
  ANSWER_S, axleGrip, circleStart, CORNER_RANGES, CORNER_STOCK, CornerPlace, cornerRun, editCorner, GAS_S, gripTaken, isStockCorner, lateralG, newAxleGrip, pathOf, topSpeedKmh, understeerChange,
  type PlanePose,
} from '../src/drive-layout/corner.ts';
import type { DrivelineSetup } from '../src/drive-layout/edit-driveline.ts';
import { stockOf } from '../src/drive-layout/flow-rig.ts';
import { fourStockOf } from '../src/drive-layout/awd-flow.ts';
import { newK2Moment, sampleK2, type K2Record } from '../src/drive-layout/k2-record.ts';
import { driveYawNm } from '../src/drive-layout/overlay-frame.ts';
import { leanBody } from '../src/scene/driveline/car-body.ts';
import { onGround, TurnGround, WheelTrails } from '../src/scene/driveline/turn-ground.ts';
import { DEG_PER_RAD, KmPerH, Metres, Radians, Seconds } from '../src/shared/units.ts';
import { answerText, cornerRace, cornerSteps, deviceText, gripText, yawOf, type CornerCompare, type CornerRace } from '../src/ui/drivetrains/layout/corner-race.ts';
import { k2Key } from '../src/ui/drivetrains/k2-runner.ts';
import { num, pct } from '../src/ui/drivetrains/words.ts';
import { tyreFor } from '../src/vehicle/tyre.ts';
import type { BodyCarId } from '../src/data/ids.ts';

const GT4 = 'porsche-718-cayman-gt4';
const E30 = 'bmw-m3-e30';
const CIVIC = 'civic-type-r-fk8';
const STI = 'subaru-wrx-sti-va';
/** A few whole-car runs on a busy machine. */
const RUNS = { timeout: 120_000 };

const kept = new Map<string, K2Record>();
const recordOf = (r: K2Request): K2Record => {
  const key = k2Key(r);
  if (!kept.has(key)) kept.set(key, k2RunOf(r).finish());
  return kept.get(key)!;
};
const raceIn = (id: BodyCarId, compare: CornerCompare = 'drives', pedal = 1, change: (stock: DrivelineSetup) => Partial<DrivelineSetup> = () => ({})): CornerRace => {
  const records = drivelineRecords(id);
  const cg = cgHeightOf(records.car).m;
  const stock = records.driveline.driven === 'both' ? fourStockOf(records, Metres(cg), centreLevelsOf(id)) : stockOf(records, Metres(cg));
  return cornerRace(records, { ...stock, ...change(stock) }, stock, { ...CORNER_STOCK, pedal }, compare);
};
const runsOf = (race: CornerRace): K2Record[] => race.lanes.map((l) => recordOf(l.request));

describe('the gas in a turn', () => {
  it('runs one body wide with front drive, turns it in with rear drive, and leaves 41:59 between them', RUNS, () => {
    for (const id of [GT4, CIVIC, STI] as const) {
      const race = raceIn(id);
      const runs = Object.fromEntries(runsOf(race).map((r, k) => [race.lanes[k]!.drive, r]));
      const change = Object.fromEntries(Object.entries(runs).map(([drive, r]) => [drive, understeerChange(r) * DEG_PER_RAD]));
      // The Cayman stands on semi-slicks, which the same gas moves less.
      expect(change.fwd!, id).toBeGreaterThan(id === GT4 ? 0.8 : 1);
      // The Cayman's rear tyres, with most of the car on them, hold the first second of full gas, and let go after it.
      expect(change.rwd!, id).toBeLessThan(id === GT4 ? 0.6 : -1);
      expect(runs.rwd!.spun, id).toBe(true);
      expect(change.split!, id).toBeGreaterThan(change.rwd! + (id === GT4 ? 0.4 : 1));
      // On semi-slicks all four wheels of the Cayman pull with next to no slip: it gathers more speed than the
      // front-driven one, and by the end of the second runs as wide, to a tenth of a degree.
      expect(change.split!, id).toBeLessThan(change.fwd! - (id === GT4 ? -0.1 : 0.4));
    }
  });

  it('eats the side grip of the axle that drives and leaves the other its own', RUNS, () => {
    const race = raceIn(GT4);
    const [rwd, fwd, split] = runsOf(race) as [K2Record, K2Record, K2Record];
    const { set } = tyreFor(race.records.car);
    const taken = (r: K2Record): [number, number] => [gripTaken(r, Seconds(GAS_S + ANSWER_S), set, 0), gripTaken(r, Seconds(GAS_S + ANSWER_S), set, 1)];
    expect(taken(rwd)[1]).toBeGreaterThan(0.15);
    expect(taken(rwd)[0]).toBeLessThan(0.02);
    expect(taken(fwd)[0]).toBeGreaterThan(0.15);
    expect(taken(fwd)[1]).toBeLessThan(0.02);
    for (const axle of taken(split)) expect(axle).toBeGreaterThan(0.01);
  });

  it("has the GT4's plates turn it into the turn harder than an open differential on the way out", RUNS, () => {
    const race = raceIn(GT4, 'device');
    expect(race.records.driveline.rear!.device).toEqual({ kind: 'plate', lockDrive: 0.3, lockCoast: 0.37 });
    const [plates, open] = runsOf(race).map((r) => yawOf(race, r)) as [number, number];
    expect(open).toBeGreaterThan(0);
    expect(plates).toBeGreaterThan(1.4 * open);
    // On light gas both wheels hold, and the same plates push the nose out.
    const light = raceIn(GT4, 'device', 0.4);
    const [pushed, even] = runsOf(light).map((r) => yawOf(light, r)) as [number, number];
    expect(pushed).toBeLessThan(-200);
    expect(Math.abs(even)).toBeLessThan(50);
  });

  it('takes M_z as the difference of the thrust by half the track, to the left into this turn', () => {
    expect(driveYawNm([0, 0, 100, 300], [Metres(1.5), Metres(1.6)])).toBeCloseTo((200 * 1.6) / 2, 9);
  });
});

describe('the lanes', () => {
  it('put the page’s car first and the other two drives after it', () => {
    expect(raceIn(GT4).lanes.map((l) => l.id)).toEqual(['own', 'fwd', 'split']);
    expect(raceIn(CIVIC).lanes.map((l) => l.id)).toEqual(['own', 'rwd', 'split']);
    expect(raceIn(STI, 'device').lanes.map((l) => l.id)).toEqual(['own', 'fwd', 'rwd']);
    expect(raceIn(GT4).lanes[2]!.request.splitFront).toBe(0.41);
  });

  it('carry the device the visitor chose, and compare an open one with the car’s own', () => {
    const open = raceIn(GT4, 'device', 1, () => ({ device: 'open' }));
    expect(open.lanes[0]!.request.devices!.rear).toEqual({ kind: 'open' });
    expect(open.lanes[1]!.request.devices!.rear).toEqual({ kind: 'plate', lockDrive: 0.3, lockCoast: 0.37 });
    expect(raceIn(GT4).lanes[0]!.request.devices).toBeUndefined();
    expect(raceIn(GT4, 'drives', 1, () => ({ device: 'locked' })).lanes[1]!.request.devices!.front).toEqual({ kind: 'locked' });
  });

  it('close the clutch beside the STI’s centre as far as the visitor set it, in its own lane alone', () => {
    const race = raceIn(STI, 'drives', 1, (stock) => ({ four: { ...stock.four!, level: 0.5 } }));
    expect(race.lanes[0]!.request.centreClutch).toBeGreaterThan(0);
    for (const lane of race.lanes.slice(1)) expect(lane.request.centreClutch).toBeUndefined();
  });

  it('take the Focus RS’s clutches with the visitor’s lead and brakes in its own lane, and leave a car on other axles without them', RUNS, () => {
    const race = raceIn('ford-focus-rs-mk3', 'drives', 0.5, (s) => ({ four: { ...s.four!, lead: 0.05, brakeVectoring: false } }));
    const [own, fwd, rwd] = race.lanes.map((l) => l.request) as [K2Request, K2Request, K2Request];
    expect(own.devices?.rear).toMatchObject({ kind: 'twin-clutch', overspeed: 0.05 });
    expect(own.brakes).toEqual({ edl: false, vectoring: false });
    expect([fwd.devices?.rear, rwd.devices?.rear]).toEqual([undefined, undefined]);
    // The rear-driven lane has no shaft from the front axle to run clutches by, so it stands on an open differential.
    for (const r of [own, rwd]) expect(k2Build(r).drive).toBeTruthy();
    expect(raceIn('ford-focus-rs-mk3').lanes[0]!.request.brakes).toBeUndefined();
  });

  it('have keys that tell the devices and the clutch apart, whatever the order they were written in', () => {
    const r = raceIn(GT4).lanes[0]!.request;
    const with_ = (devices: K2Request['devices']): string => k2Key({ ...r, devices });
    const keys = [
      k2Key(r), with_({ rear: { kind: 'open' } }), with_({ front: { kind: 'open' } }), with_({ rear: { kind: 'plate', lockDrive: 0.3, lockCoast: 0.3 } }), with_({ rear: { kind: 'plate', lockDrive: 0.3, lockCoast: 0.4 } }),
      k2Key({ ...r, centreClutch: 0.5 }), k2Key({ ...r, centreClutch: 1 }), k2Key({ ...r, lockCentre: true }),
    ];
    expect(new Set(keys).size).toBe(keys.length);
    expect(with_({ rear: { lockCoast: 0.3, lockDrive: 0.3, kind: 'plate' } })).toBe(keys[3]);
    expect(with_({ front: undefined, rear: { kind: 'open' } })).toBe(keys[1]);
  });

  it('are open on every page the section has open whose car has a chassis to drive and gears between its axles', () => {
    const geared = (car: BodyCarId): boolean => {
      const link = drivelineById(car)?.link;
      return link?.kind !== 'coupling' && link?.kind !== 'dog';
    };
    const open = DRIVE_SCENES.find((s) => s.id === 'flow')!.shown.filter((id) => k2ChassisDesign(layoutPage(id)!.car) && geared(layoutPage(id)!.car));
    expect(DRIVE_SCENES.find((s) => s.id === 'corner')!.shown).toEqual(open);
  });
});

describe('the steps', () => {
  it('say what the runs say', RUNS, () => {
    for (const id of [GT4, STI] as const) {
      const steps = cornerSteps(drivelineRecords(id));
      expect(steps.map((s) => s.id)).toEqual(id === GT4 ? ['fwd', 'rwd', 'awd', 'grip', 'device', 'light'] : ['fwd', 'rwd', 'awd', 'grip']);
      for (const step of steps) {
        const race = raceIn(id, step.compare, step.pedal);
        const runs = runsOf(race);
        const { title, text } = step.words(race, runs);
        expect(`${title} ${text}`, step.id).not.toMatch(/NaN|undefined|\{/);
        expect(step.words(race, null).text, step.id).not.toBe(text);
        if (step.id === 'fwd') expect(text).toContain('виносить');
        if (step.id === 'rwd') expect(text).toContain(id === GT4 ? 'вже стоїть боком' : 'закручує');
        if (step.id === 'fwd' || step.id === 'rwd') {
          const run = runs[race.lanes.findIndex((l) => l.drive === step.id)]!;
          expect(text, step.id).toContain(`${num(Math.abs(understeerChange(run)) * DEG_PER_RAD, 1)}°`);
        }
        if (step.id === 'grip') expect(text).toContain(`${pct(gripTaken(runs[0]!, Seconds(GAS_S + ANSWER_S), tyreFor(race.records.car).set, 1))} %`);
        if (step.id === 'device') expect(text).toContain('у поворот');
        if (step.id === 'light') expect(text).toContain('з повороту');
      }
    }
  });

  it('say nothing of the gas for a car that did not go round steadily before it', RUNS, () => {
    // A tenth over what its tyres hold: the E30 leaves the circle on its way up to the speed.
    const tooFast = (compare: CornerCompare): CornerRace => {
      const race = raceIn(E30, compare);
      return { ...race, lanes: race.lanes.map((l) => ({ ...l, request: { ...l.request, run: cornerRun(editCorner(CORNER_STOCK, { speedKmh: topSpeedKmh(CORNER_STOCK.radiusM) })) } })) };
    };
    const race = tooFast('drives');
    const [own] = runsOf(race) as [K2Record];
    expect(own.steady).toBe(false);
    expect(circleStart(own)).toBe('left');
    const device = tooFast('device');
    for (const text of [answerText(own), gripText(race, own), deviceText(device, runsOf(device))]) {
      expect(text).toContain('до газу');
      expect(text).not.toMatch(/виносить|закручує|Н·м|За секунду/);
    }
  });

  it('tell a car that wavers on its circle from one that left it, and see one on its roof', RUNS, () => {
    const run = recordOf(raceIn(GT4).lanes[1]!.request);
    expect(circleStart(run)).toBe('steady');
    expect(circleStart({ ...run, steady: false } as K2Record)).toBe('uneven');
    expect(circleStart({ ...run, steady: false, samples: 2 } as K2Record)).toBe('left');
    expect(answerText({ ...run, steady: false } as K2Record)).toContain('не пішло рівно');
    expect(answerText({ ...run, overturned: true } as K2Record)).toContain('перекинулося');
  });
});

describe('what the visitor sets', () => {
  it('stays in its ranges and does not move when set again', () => {
    for (const change of [{ radiusM: Metres(3) }, { radiusM: Metres(500) }, { radiusM: Metres(17.4) }, { speedKmh: KmPerH(300) }, { speedKmh: KmPerH(0) }, { pedal: 2 }, { pedal: 0.33 }, { radiusM: Metres(Number.NaN) }]) {
      const set = editCorner(CORNER_STOCK, change);
      for (const key of ['radiusM', 'pedal', 'speedKmh'] as const) {
        expect(set[key], key).toBeGreaterThanOrEqual(CORNER_RANGES[key].min);
        expect(set[key], key).toBeLessThanOrEqual(CORNER_RANGES[key].max);
      }
      expect(set.speedKmh).toBeLessThanOrEqual(topSpeedKmh(set.radiusM));
      expect(editCorner(set, {})).toEqual(set);
      expect(editCorner(set, set)).toEqual(set);
    }
    expect(isStockCorner(editCorner(CORNER_STOCK, CORNER_STOCK))).toBe(true);
  });

  it('keeps the lateral acceleration on another radius', () => {
    const wide = editCorner(CORNER_STOCK, { radiusM: Metres(90) });
    expect(lateralG(wide)).toBeCloseTo(lateralG(CORNER_STOCK), 1);
    expect(topSpeedKmh(Metres(4))).toBeGreaterThan(CORNER_RANGES.speedKmh.min);
  });

  it('goes steadily round the widest circle in every car at half a g, which its tyres hold on 40 m', RUNS, () => {
    const wide = editCorner(CORNER_STOCK, { radiusM: Metres(CORNER_RANGES.radiusM.max) });
    for (const page of DRIVE_SCENES.find((s) => s.id === 'corner')!.shown) {
      const { request } = raceIn(layoutPage(page)!.car).lanes[0]!;
      expect(recordOf(request).steady, page).toBe(true);
      expect(recordOf({ ...request, run: { ...cornerRun(wide), step: null, maxS: Seconds(0.1) } }).steady, page).toBe(true);
    }
  });

  it('has a run on the smallest and the widest circle', RUNS, () => {
    for (const radiusM of [CORNER_RANGES.radiusM.min, CORNER_RANGES.radiusM.max]) {
      const r = recordOf({ ...raceIn(GT4).lanes[0]!.request, run: cornerRun(editCorner(CORNER_STOCK, { radiusM: Metres(radiusM) })) });
      expect(r.steady, `${radiusM} m`).toBe(true);
    }
  });
});

describe('the picture', () => {
  it('has the gas come at one place for every car, heading along the circle', RUNS, () => {
    const race = raceIn(GT4);
    const m = newK2Moment();
    const out: PlanePose = { x: Metres(0), y: Metres(0), yaw: Radians(0) };
    for (const r of runsOf(race)) {
      const place = new CornerPlace(r, race.corner.radiusM);
      place.at(sampleK2(r, GAS_S, m), out);
      expect(Math.abs(out.x)).toBeLessThan(1e-6);
      expect(Math.abs(out.y)).toBeLessThan(1);
      expect(Math.abs(out.yaw) * DEG_PER_RAD).toBeLessThan(8);
      // Its trail goes through the same points.
      const path = pathOf(r, place, Metres(0), Metres(0));
      const i = Math.round(GAS_S / r.sampleS);
      expect(path[2 * i]).toBeCloseTo(out.x, 3);
      expect(path[2 * i + 1]).toBeCloseTo(out.y, 3);
    }
  });

  it('turns the ground under a car that stands at the scene’s origin', () => {
    const ground = new TurnGround({ radiusM: 20 });
    ground.place(3, 4, 0.7);
    ground.group.updateMatrixWorld(true);
    // Its own place comes to the origin, and a metre ahead of it lies along −Z.
    const at = (x: number, y: number): THREE.Vector3 => ground.on.localToWorld(onGround(x, y, new THREE.Vector3()));
    expect(at(3, 4).length()).toBeLessThan(1e-9);
    const ahead = at(3 + Math.cos(0.7), 4 + Math.sin(0.7));
    expect(ahead.x).toBeCloseTo(0, 9);
    expect(ahead.z).toBeCloseTo(-10, 9);
    ground.dispose();
  });

  it('paints the circle where the car goes round', () => {
    const ground = new TurnGround({ radiusM: 12 });
    ground.on.updateMatrixWorld(true);
    const road = ground.on.children[0] as THREE.Mesh;
    const { position } = road.geometry.attributes as { position: THREE.BufferAttribute };
    // The line's edges lie 7.5 cm either side of 12 m about the centre, which is 12 m to the left, all the way round.
    const [centre, p] = [onGround(0, 12, new THREE.Vector3()), new THREE.Vector3()];
    const quarters = [0, 0, 0, 0];
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i).applyMatrix4(road.matrix).setY(0).sub(centre);
      if (Math.abs(p.length() - 120) < 0.76) quarters[(p.x > 0 ? 1 : 0) + (p.z > 0 ? 2 : 0)]!++;
    }
    for (const n of quarters) expect(n).toBeGreaterThan(40);
    ground.dispose();
  });

  it('draws the trails up to the moment and no further', () => {
    const path = Float32Array.from([0, 0, 1, 0, 2, 0, 3, 0, 4, 0]);
    const trails = new WheelTrails([{ path, widthM: 0.2 }, { path, widthM: 0.2 }], { color: '#fff', from: 1 });
    const { drawRange, attributes } = trails.mesh.geometry;
    expect(drawRange.count).toBe(0);
    trails.upTo(2.6);
    expect(trails.mesh.geometry.drawRange.count).toBe(12);
    trails.upTo(99);
    expect(trails.mesh.geometry.drawRange.count).toBe(trails.mesh.geometry.index!.count);
    // 0.2 m wide across the way, and it faces up.
    const [a, b] = [0, 1].map((i) => new THREE.Vector3().fromBufferAttribute(attributes.position as THREE.BufferAttribute, i)) as [THREE.Vector3, THREE.Vector3];
    expect(a.distanceTo(b)).toBeCloseTo(2, 6);
    expect(a.z).toBeCloseTo(-10, 6);
    trails.dispose();
  });

  it('leans a body with its left side up by a positive roll', () => {
    const holder = new THREE.Group();
    leanBody(holder, new THREE.Vector3(0, 5, 0), 0, 0, 0.1);
    holder.updateMatrix();
    // The left of a car that looks along −Z is −X.
    expect(new THREE.Vector3(-7, 5, 0).applyMatrix4(holder.matrix).y).toBeCloseTo(5 + 7 * Math.sin(0.1), 6);
    expect(new THREE.Vector3(0, 5, 0).applyMatrix4(holder.matrix).distanceTo(new THREE.Vector3(0, 5, 0))).toBeLessThan(1e-9);
  });

  it('sums the friction ellipse over the wheels of an axle', () => {
    const g = axleGrip({ fx: [600, 0, 0, 0], fy: [300, -200, 0, 0], dx: [1000, 1000, 0, 0], dy: [900, 900, 0, 0] } as never, 0, newAxleGrip());
    expect(g.sideN).toBe(500);
    expect(g.mostN).toBe(1800);
    expect(g.leftN).toBeCloseTo(900 * 0.8 + 900, 9);
  });
});
