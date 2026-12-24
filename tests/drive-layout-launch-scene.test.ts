// The launch scene of the layout pages and the race of the comparison page (stage V5c) without the page: the steps'
// captions are read from the same K2 runs the picture plays, the speed all-wheel drive leads to is launch-bound.ts's own,
// and the 3D is posed from the record.

import * as THREE from 'three';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { awdCarById } from '../src/data/awd-cars.ts';
import { cgHeightOf, DRIVE_SCENES, LAYOUT_CARS, layoutPage } from '../src/data/drive-layouts.ts';
import { engineById } from '../src/data/engines.ts';
import { gearboxById } from '../src/data/gearboxes.ts';
import { carBodyById } from '../src/data/car-bodies.ts';
import { carById } from '../src/data/cars.ts';
import { k2RunOf, type K2Request } from '../src/data/k2-car.ts';
import { isStandIn, k2ChassisDesign } from '../src/data/k2-chassis.ts';
import { anyK2RunOf } from '../src/data/k2-electric.ts';
import { electricCarById } from '../src/data/electric-cars.ts';
import { drivelineById } from '../src/data/drivelines.ts';
import { gearboxSpec } from '../src/drivetrain/catalogue.ts';
import { buildEngine } from '../src/engine/kinematics.ts';
import { newDrivelineFrame } from '../src/drive-layout/driveline-frame.ts';
import { newK2Moment, sampleK2, type K2Record } from '../src/drive-layout/k2-record.ts';
import { LAUNCH_LANES, laneLimit, newLaunchMoment, powerCrossover } from '../src/drive-layout/launch-bound.ts';
import { launchCarOf } from '../src/drive-layout/launch-car.ts';
import { LaunchPose } from '../src/drive-layout/launch-pose.ts';
import { curveAt } from '../src/drive-layout/launch-replay.ts';
import { newOverlayFrame } from '../src/drive-layout/overlay-frame.ts';
import { leanBody } from '../src/scene/driveline/car-body.ts';
import { LAUNCH_HOME, launchFrame, LaunchLanes, STRIP, type GhostPose } from '../src/scene/driveline/launch-lanes.ts';
import { planDriveline } from '../src/scene/driveline/plan.ts';
import { G, Kilowatts, Metres, MetricHp, NewtonMetresPerRad, Seconds } from '../src/shared/units.ts';
import { crossoverText, gapsText, launchRaceOf, launchSteps, motorLimits, stockFigures, variantName, variantsToM, wayDeltaS, type LaunchSurface } from '../src/ui/drivetrains/layout/launch-race.ts';
import { boundRuns, k2RaceRequests, k2RaceRuns } from '../src/ui/drivetrains/k2-race.ts';
import { K2Dropped, K2Runner, k2Key } from '../src/ui/drivetrains/k2-runner.ts';
import { raceOf, shortOf100, type Race } from '../src/ui/drivetrains/race.ts';
import { num, pct } from '../src/ui/drivetrains/words.ts';
import { drivingMassKg } from '../src/vehicle/car.ts';
import { tyreFor } from '../src/vehicle/tyre.ts';
import type { BodyCarId } from '../src/data/ids.ts';

const GT4 = 'porsche-718-cayman-gt4';
const STI = 'subaru-wrx-sti-va';
const TESLA = 'tesla-model-3-lr-awd';
const LUAZ = 'luaz-969m';

const kept = new Map<string, K2Record>();
/** A run, whole, as the worker works it out. */
function recordOf(request: K2Request): K2Record {
  const key = k2Key(request);
  let record = kept.get(key);
  if (!record) {
    const run = anyK2RunOf(request);
    while (!run.advance());
    kept.set(key, (record = run.record));
  }
  return record;
}
const raceIn = (id: BodyCarId, surface: LaunchSurface): Race => launchRaceOf(id, surface, stockFigures(carBodyById(id)!));
const runsOf = (race: Race) => k2RaceRuns(race, k2RaceRequests(race).map(recordOf));
const sceneRunsOf = (race: Race) => k2RaceRuns(race, k2RaceRequests(race, Metres(variantsToM(race))).map(recordOf));

/** Every run the tests read, worked out before them: a second each. */
beforeAll(() => {
  for (const surface of ['dry', 'snow'] as const) sceneRunsOf(raceIn(GT4, surface));
  k2RaceRequests(raceOf(GT4)).forEach(recordOf);
}, 120_000);

describe('the lanes of the scene', () => {
  it('put the car as made first and leave out the variant that would be it once more', () => {
    expect(raceIn(GT4, 'dry').lanes.map((l) => l.lane)).toEqual(['rwd', 'fwd', 'ideal']);
    expect(raceIn('civic-type-r-fk8', 'snow').lanes.map((l) => l.lane)).toEqual(['fwd', 'rwd', 'ideal']);
    expect(raceIn(STI, 'dry').lanes.map((l) => l.lane)).toEqual(['split', 'fwd', 'rwd', 'ideal']);
  });

  it('is open on every page the section has open whose car has a chassis to drive and gears between its axles, or motors', () => {
    // A coupling holds no split of its own for the race to keep: the bound would run the car on its front axle alone.
    const coupled = (id: BodyCarId): boolean => awdCarById(id)?.centre.device.kind === 'coupling';
    const drives = (car: BodyCarId): boolean => (!!k2ChassisDesign(car) && !coupled(car)) || !!electricCarById(car);
    const open = DRIVE_SCENES.find((s) => s.id === 'flow')!.shown.filter((id) => drives(layoutPage(id)!.car));
    expect(open).toContain('centre-lsd');
    expect(DRIVE_SCENES.find((s) => s.id === 'launch')!.shown).toEqual(open);
  });
});

describe('the steps on the GT4', () => {
  it('say what the runs say: the gaps and the weight moved back', () => {
    for (const step of launchSteps(GT4)) {
      const race = raceIn(GT4, step.surface);
      const runs = sceneRunsOf(race);
      expect(runs.full).toBe(true);
      const { text } = step.words(race, runs);
      expect(text, step.id).not.toMatch(/NaN|undefined|\{/);
      if (step.id !== 'crossover') {
        expect(step.words(race, null).text, step.id).not.toBe(text);
        expect(text, step.id).toContain(gapsText(race, runs));
        const own = runs.runs[0]!.to100KmhS!;
        runs.runs.slice(1).forEach((run) => expect(text, step.id).toContain(`на ${num(Math.abs(run.to100KmhS! - own), 1)} с`));
      }
      if (step.id === 'dry') {
        const m = runs.runs[0]!.at(Seconds(1), newLaunchMoment());
        const front = m.loadF / (m.loadF + m.loadR);
        expect(front).toBeLessThan(race.car.frontShare - 0.05);
        expect(text).toContain(`${pct(front)} % ваги`);
      }
    }
  });

  it('has the front-driven one lose and the all-wheel one win, on both roads', () => {
    for (const surface of ['dry', 'snow'] as const) {
      const runs = sceneRunsOf(raceIn(GT4, surface));
      expect(runs.deltaS[0]).toBe(0);
      expect(runs.deltaS[1]!, surface).toBeGreaterThan(1);
      // On a dry road the semi-slicks of its rear axle alone hold nearly all the engine gives.
      expect(runs.deltaS[2]!, surface).toBeLessThan(surface === 'dry' ? -0.3 : -0.5);
    }
  });

  it('keeps the others driving until the own car is over the strip, on the slowest cars and roads too', { timeout: 240_000 }, () => {
    const M3 = 'bmw-m3-e30';
    // The last ones with the weight the visitor put on the axle that does not drive, to the panel's end.
    for (const [id, surface, frontShare] of [[GT4, 'dry'], [GT4, 'snow'], ['civic-type-r-fk8', 'snow'], [M3, 'snow'], [GT4, 'dry', 0.7], ['civic-type-r-fk8', 'snow', 0.3]] as const) {
      const stock = stockFigures(carById(id)!);
      const { runs } = sceneRunsOf(launchRaceOf(id, surface, { ...stock, frontShare: frontShare ?? stock.frontShare }));
      for (const run of runs.slice(1)) expect(run.endS, `${id} ${surface} ${frontShare} ${run.lane}`).toBeGreaterThan(runs[0]!.to100MS!);
    }
  });

  it('speaks of a locked centre beside a car with both axles driven already', () => {
    const race = raceIn(STI, 'snow');
    const runs = sceneRunsOf(race);
    const text = launchSteps(STI).find((s) => s.id === 'snow')!.words(race, runs).text;
    expect(text).toContain('g із заблокованим міжосьовим');
    expect(text).not.toContain('з повним');
    expect(runs.deltaS[3]!).toBeLessThan(0);
    expect(runs.deltaS[1]!).toBeGreaterThan(1);
  });

  it('says which of the two did not reach 100 km/h within the run', () => {
    const race = raceIn(GT4, 'snow');
    const runs = sceneRunsOf(race);
    const never = (lane: number) => ({ ...runs, runs: runs.runs.map((r, i) => (i === lane ? { ...r, to100KmhS: null } : r)) });
    // The own drive never got there: no lane has a difference, but the others did arrive.
    const ownOut = gapsText(race, { ...never(0), deltaS: race.lanes.map(() => null) });
    expect(ownOut).toContain('з повним приводом доходить, а з власним приводом');
    expect(ownOut).not.toContain('не доходить');
    expect(gapsText(race, { ...never(1), deltaS: [Seconds(0), null, runs.deltaS[2]!] })).toContain('з переднім приводом за час заїзду не доходить');
  });

  it('races the LuAZ as it goes on a road, by its front axle, over the strip it has the power for', { timeout: 240_000 }, () => {
    const dry = raceIn(LUAZ, 'dry');
    expect(dry.own).toBe('fwd');
    expect(dry.lanes.map((l) => l.lane)).toEqual(['fwd', 'rwd', 'ideal']);
    // It never gets to 100 km/h, so no run waits for it and the words speak of the strip.
    expect(shortOf100(dry)).toBe(true);
    expect(k2RaceRequests(dry).every((r) => (r.run as { toKmh?: number }).toKmh === 0)).toBe(true);
    expect(k2RaceRequests(raceIn(GT4, 'dry')).every((r) => r.run === undefined)).toBe(true);
    for (const surface of ['dry', 'snow'] as const) {
      const race = raceIn(LUAZ, surface);
      const runs = sceneRunsOf(race);
      const engaged = wayDeltaS(runs, 2)!;
      // On dry its 40 hp hardly need the second axle, on snow it gives seconds.
      if (surface === 'dry') expect(Math.abs(engaged)).toBeLessThan(0.5);
      else expect(engaged).toBeLessThan(-2);
      const { text } = launchSteps(LUAZ).find((s) => s.id === surface)!.words(race, runs);
      expect(text).toContain('Перші 100 м проти власного приводу');
      expect(text).toContain(`з повним приводом на ${num(-engaged, -engaged < 0.05 ? 2 : 1)} с швидше`);
      expect(text).not.toMatch(/сотні|NaN|undefined|\{/);
    }
  });

  it("only the GT4 has the step against its own other layouts", () => {
    expect(launchSteps(GT4).map((s) => s.id)).toEqual(['dry', 'snow', 'crossover', 'owner']);
    expect(launchSteps('bmw-m3-e30').map((s) => s.id)).toEqual(['dry', 'snow', 'crossover']);
  });
});

describe('a car with a motor on each axle', () => {
  it('races itself with one motor, each with that motor’s own torque and power', { timeout: 240_000 }, () => {
    const race = raceIn(TESLA, 'dry');
    expect(race.lanes.map((l) => l.lane)).toEqual(['ideal', 'fwd', 'rwd']);
    expect(race.lanes.map((l) => variantName(l.lane, race.own))).toEqual(['Обидва мотори', 'Лише передній', 'Лише задній']);
    const { runs, deltaS } = sceneRunsOf(race);
    for (const surface of ['dry', 'snow'] as const) {
      const d = surface === 'dry' ? deltaS : sceneRunsOf(raceIn(TESLA, surface)).deltaS;
      expect(d[0]).toBe(0);
      expect(d[1]!, surface).toBeGreaterThan(d[2]!);
      expect(d[2]!, surface).toBeGreaterThan(1);
    }
    // The model's own time stands near the bound of its two limits: torque off the line, power after.
    expect(runs[0]!.to100KmhS! / race.lanes[0]!.trace.toSpeedS!).toBeCloseTo(1.05, 0);
    // The rear motor alone is the stronger, and the car gains on it all the way, past the speed where the power sets in too.
    const gap = (s: number): number => runs[0]!.at(Seconds(s), newLaunchMoment()).v - runs[2]!.at(Seconds(s), newLaunchMoment()).v;
    for (let s = 1; s <= 5; s++) expect(gap(s), `${s} s`).toBeGreaterThan(gap(s - 1));
  });

  it('starts at the motors’ torque on dry road, and at its tyres’ limit on snow', () => {
    const [dry, snow] = [motorLimits(raceIn(TESLA, 'dry')), motorLimits(raceIn(TESLA, 'snow'))];
    expect(dry.motorsG).toBeLessThan(dry.tyresG);
    expect(snow.motorsG).toBeGreaterThan(snow.tyresG);
    // Peak power over peak thrust.
    expect(dry.powerKmh).toBeGreaterThan(70);
    expect(dry.powerKmh).toBeLessThan(80);
  });

  it('is split off the line by the size of the motors on dry road, and says so', () => {
    const race = raceIn(TESLA, 'dry');
    const m = newK2Moment();
    sampleK2(recordOf(k2RaceRequests(race, Metres(variantsToM(race)))[0]!), Seconds(1), m);
    const [front, rear] = [m.driveNm[0]! + m.driveNm[1]!, m.driveNm[2]! + m.driveNm[3]!];
    // Both give all their torque: 219 N·m of 545, more than the front axle carries of the weight then.
    expect(front / (front + rear)).toBeCloseTo(219 / (219 + 326), 2);
    expect(m.fz[0]! + m.fz[1]!).toBeLessThan(0.395 * (m.fz[0]! + m.fz[1]! + m.fz[2]! + m.fz[3]!));
    expect(launchSteps(TESLA)[0]!.words(race, sceneRunsOf(race)).text).toContain('а не програма');
    // With the weight far back the front tyres cannot take their motor's torque, and the program holds it.
    const tail = launchRaceOf(TESLA, 'dry', { ...stockFigures(electricCarById(TESLA)!), frontShare: 0.35 });
    expect(launchSteps(TESLA)[0]!.words(tail, sceneRunsOf(tail)).text).toContain('на межі шин');
  });

  it('has steps of its own, whose words come from the runs and name no engine’s crossover', () => {
    expect(launchSteps(TESLA).map((s) => s.id)).toEqual(['dry', 'snow', 'crossover']);
    for (const step of launchSteps(TESLA)) {
      const race = raceIn(TESLA, step.surface);
      const runs = sceneRunsOf(race);
      const { text } = step.words(race, runs);
      expect(text, step.id).not.toMatch(/NaN|undefined|\{|передач/);
      if (step.id !== 'crossover') expect(text, step.id).toContain(gapsText(race, runs));
    }
  });

  it('poses both rotors from the record, and only the one a lane has', () => {
    const electric = electricCarById(TESLA)!;
    const race = raceIn(TESLA, 'dry');
    const [own, front] = k2RaceRequests(race, Metres(variantsToM(race))).map(recordOf);
    const of = (record: K2Record, motorKw: readonly [Kilowatts, Kilowatts]) =>
      new LaunchPose(
        { car: electric, driveline: drivelineById(TESLA)!, tyre: tyreFor(electric).set, surfaceMu: 1, ground: 'dry', shafts: [], clutches: [], stiffness: { half: NewtonMetresPerRad(1e4), prop: NewtonMetresPerRad(1e4) }, fullW: race.car.wheelPowerW, motorKw },
        record,
      );
    const out = newDrivelineFrame();
    const both = of(own!, [Kilowatts(137), Kilowatts(180)]);
    both.read(Seconds(2));
    both.frame(out);
    expect(out.motors![0]).toBeGreaterThan(0.3);
    expect(out.motors![1]).toBeGreaterThan(0.3);
    expect(out.motors![1]).toBeLessThanOrEqual(1);
    const one = of(front!, [Kilowatts(137), Kilowatts(0)]);
    one.read(Seconds(2));
    one.frame(out);
    expect(out.motors![1]).toBe(0);
  });
});

describe('up to what speed all-wheel drive leads', () => {
  it('is the crossover of launch-bound.ts for every car of the section', () => {
    for (const id of Object.keys(LAYOUT_CARS)) {
      // A car with motors has words of its own: less power, not a crossover, sets the other lanes back.
      if (electricCarById(id)) continue;
      const race = raceIn(id as BodyCarId, 'dry');
      const car = carById(id)!;
      const { frontShare } = car.body;
      const own = race.own;
      const bound = launchCarOf(car, MetricHp(LAYOUT_CARS[id as BodyCarId]!.powerHp), { surface: 'dry', massKg: drivingMassKg(car), frontShare, cgHeightM: Metres(cgHeightOf(car).m), splitFront: race.factory.splitFront });
      const kmh = (lane: typeof own): string => num(3.6 * powerCrossover(bound, laneLimit(bound, lane, race.factory.splitFront).thrustN));
      const text = crossoverText(race);
      expect(text, id).toContain(`від ${kmh(own)} км/год`);
      if (own !== 'split') expect(text, id).toContain(`від ${kmh('ideal')} км/год`);
    }
  });

  it('says so when the tyres never let go of the limit', () => {
    const race = raceIn('bmw-m3-e30', 'snow');
    expect(race.vOwnKmh).toBeGreaterThan(carById('bmw-m3-e30')!.published.vmaxKmh!);
    expect(crossoverText(race)).toContain('весь час');
  });
});

describe('the race of the comparison page on the whole car', () => {
  it('asks for the own lane first, and for the split as made once the visitor moves it', () => {
    expect(k2RaceRequests(raceOf(GT4)).map((r) => r.lane)).toEqual(['rwd', 'fwd', 'split', 'ideal']);
    const moved = k2RaceRequests(raceOf(STI, { splitFront: 0.7 }));
    expect(moved.map((r) => r.lane)).toEqual(['split', 'fwd', 'rwd', 'ideal', 'split']);
    expect(moved[0]!.splitFront).toBe(0.7);
    expect(moved[4]!.splitFront).toBe(raceOf(STI).factory.splitFront);
  });

  // The slider goes to both ends, and no differential divides 100:0: the race must play there all the same.
  it.each([GT4, 'civic-type-r-fk8', STI] as const)('at the ends of the slider %s races a fixed split as the one axle it leaves', (car) => {
    for (const [splitFront, axle] of [[0, 'rwd'], [1, 'fwd']] as const) {
      const race = raceOf(car, { splitFront });
      const requests = k2RaceRequests(race);
      const at = [race.own, ...LAUNCH_LANES.filter((l) => l !== race.own)].indexOf('split');
      expect(requests[at], `${splitFront}`).toMatchObject({ lane: axle });
      for (const r of requests) expect(() => k2RunOf(r), `${car} ${splitFront} ${r.lane}`).not.toThrow();
      // The bound beside it says the same: 0 is the rear axle's own time.
      const bound = (lane: string) => race.lanes.find((l) => l.lane === lane)!;
      expect(bound('split').limitG).toBeCloseTo(bound(axle).limitG, 6);
    }
  });

  it('plays the runs in the order of the lanes, slower than the bound, with the shifts in the chart', () => {
    const race = raceOf(GT4);
    const runs = runsOf(race);
    const bound = boundRuns(race);
    expect(runs.runs.map((r) => r.lane)).toEqual(LAUNCH_LANES);
    expect(bound.deltaS).toEqual(race.lanes.map((l) => l.deltaS));
    runs.runs.forEach((run, i) => {
      expect(run.to100MS!, run.lane).toBeGreaterThan(bound.runs[i]!.to100MS!);
      const at = run.at(run.to100MS!, newLaunchMoment());
      expect(at.x).toBeCloseTo(100, 0);
      expect(at.driveF * (run.lane === 'rwd' ? 1 : 0)).toBe(0);
      // Never more than the tyres hold, but for the first shock of the clutch.
      const m = run.at(Seconds(1), newLaunchMoment());
      expect(m.driveF + m.driveR).toBeLessThan(1.05 * (m.capF + m.capR));
    });
  });

  it('evens the acceleration out without losing speed', () => {
    const { curve } = runsOf(raceOf(GT4)).runs[1]!;
    let v = 0;
    for (let t = 0; t < 3; t += 0.01) v += curveAt(curve!, Seconds(t)) * 0.01;
    const i = Math.round(3 / curve!.stepS);
    expect(v / curve!.v[i]!).toBeCloseTo(1, 1);
  });
});

describe('a car whose suspension stands in', () => {
  it('is marked as one: a car with typical axles, or with motors, whose chassis the site has not', () => {
    for (const [id, { standInChassis }] of Object.entries(LAYOUT_CARS)) expect(!!standInChassis, id).toBe(isStandIn(id) || !!electricCarById(id));
  });
});

describe('the pose of the page’s car', () => {
  const race = raceIn(GT4, 'dry');
  const record = recordOf(k2RaceRequests(race)[0]!);
  const car = carById(GT4)!;
  const pose = new LaunchPose(
    { car, driveline: drivelineById(GT4)!, tyre: tyreFor(car).set, surfaceMu: 1, ground: 'dry', shafts: ['rear-left', 'rear-right'], clutches: ['clutch', 'device'], stiffness: { half: NewtonMetresPerRad(1e4), prop: NewtonMetresPerRad(1e4) }, fullW: race.car.wheelPowerW },
    record,
  );

  it('turns the crankshaft by its recorded speed and the wheels by their recorded angles', () => {
    const [a, b] = [newDrivelineFrame(), newDrivelineFrame()];
    const m = newK2Moment();
    pose.read(Seconds(2));
    pose.frame(a);
    pose.read(Seconds(2.01));
    pose.frame(b);
    sampleK2(record, Seconds(2.005), m);
    expect((b.angles.engine! - a.angles.engine!) / 0.01 / ((m.rpm * Math.PI) / 30)).toBeCloseTo(1, 1);
    sampleK2(record, Seconds(2.01), m);
    expect(b.angles.wheels[2]).toBeCloseTo(m.angle[2]!, 6);
    expect(b.angles.roads[0]).toBeCloseTo(m.x, 6);
    // The pinion before the final drive turns faster than the case behind it.
    expect(b.angles.axles[1]!.pinion / b.angles.axles[1]!.diffCase).toBeCloseTo(drivelineById(GT4)!.rear!.finalDrive.ratio, 6);
    expect(b.glowWheels[2]).toBeGreaterThan(0.2);
    expect(b.glowWheels[0]).toBe(0);
  });

  it('stands level on the line and squats in first gear', () => {
    pose.read(Seconds(-0.5));
    expect(pose.body()).toEqual({ heaveM: 0, pitch: 0 });
    pose.read(Seconds(1));
    expect(pose.body().pitch).toBeLessThan(-0.005);
  });

  it('hands the overlays loads that add up to the car, and forces inside the friction circles or slipping', () => {
    const out = newOverlayFrame({ shafts: ['rear-left', 'rear-right'], clutches: ['clutch', 'device'] } as unknown as Parameters<typeof newOverlayFrame>[0]);
    pose.read(Seconds(3));
    pose.overlay(out);
    const sum = [0, 1, 2, 3].reduce((s, k) => s + out.fz[k]!, 0);
    expect(sum / (race.car.massKg * G)).toBeCloseTo(1, 1);
    for (const k of [2, 3]) expect(Math.abs(out.fx[k]!)).toBeLessThanOrEqual(1.001 * out.dx[k]!);
    expect(out.shaftNm[0]).toBeGreaterThan(0);
  });
});

describe('the ghosts on their lanes', () => {
  const car = carById(GT4)!;
  const plan = planDriveline({ car, driveline: drivelineById(GT4)!, engine: buildEngine(engineById(car.engine)!), gearbox: gearboxSpec(gearboxById(car.gearbox!)!) });
  const ghosts = [
    { color: '#5fc0ea', drivesFront: true, drivesRear: false },
    { color: '#eee8d8', drivesFront: true, drivesRear: true },
  ];
  const pose = (aheadM: number, pitch = 0): GhostPose => ({ aheadM, angle: [0, 0, 0, 0], heaveM: 0, pitch });

  it('stand beside the car, ahead of it and behind it by the gap in metres', () => {
    const lanes = new LaunchLanes(plan, ghosts, { snow: false, noseM: 0.9, cg: [-1.4, 0, 0.47] });
    lanes.setView('xray');
    lanes.update(20, [pose(-5), pose(8)]);
    const [behind, ahead] = [lanes.roof(0, new THREE.Vector3()), lanes.roof(1, new THREE.Vector3())];
    // Forward is −Z, ten units a metre.
    expect(behind.z).toBeCloseTo(50, 6);
    expect(ahead.z).toBeCloseTo(-80, 6);
    expect(behind.x).toBeCloseTo(-10 * STRIP.laneM, 6);
    expect(ahead.x).toBeCloseTo(-20 * STRIP.laneM, 6);
    // Eight draws a glass body, and the strip, all the wheels and all the shafts one each: a phone's budget is 250.
    expect(lanes.calls).toBeLessThanOrEqual(3 + 8 * ghosts.length);
    lanes.dispose();
  });

  it('are all in the picture on the line, one over the other', () => {
    for (const place of ['wide', 'beside', 'phone', 'sheet'] as const) {
      for (const n of [2, 3]) {
        const lanes = new LaunchLanes(plan, Array.from({ length: n }, () => ghosts[1]!), { snow: false, noseM: 0.9, cg: [-1.4, 0, 0.47] });
        lanes.update(0, Array.from({ length: n }, () => pose(0)));
        const sphere = launchFrame(n, place).getBoundingSphere(new THREE.Sphere());
        const camera = new THREE.PerspectiveCamera(28, 1);
        camera.position.copy(sphere.center).addScaledVector(new THREE.Vector3(...LAUNCH_HOME).normalize(), sphere.radius / Math.sin((14 * Math.PI) / 180));
        camera.lookAt(sphere.center);
        camera.updateMatrixWorld(true);
        let below = -1;
        for (let k = 0; k < n; k++) {
          const at = lanes.roof(k, new THREE.Vector3()).project(camera);
          expect(Math.max(Math.abs(at.x), Math.abs(at.y)), `${n} ghosts, ${k}`).toBeLessThan(1);
          expect(at.y).toBeGreaterThan(below);
          below = at.y;
        }
        lanes.dispose();
      }
    }
  });

  it('lean about the centre of mass: the nose goes up with a negative pitch', () => {
    const holder = new THREE.Group();
    const cg = new THREE.Vector3(0, 4.7, 1);
    leanBody(holder, cg, 0, -0.03);
    holder.updateMatrixWorld(true);
    expect(cg.clone().applyMatrix4(holder.matrixWorld).distanceTo(cg)).toBeLessThan(1e-9);
    expect(new THREE.Vector3(0, 4.7, -19).applyMatrix4(holder.matrixWorld).y).toBeGreaterThan(5.2);
  });
});

describe('the runner of a race', () => {
  afterEach(() => void vi.unstubAllGlobals());

  it('gives a race its lanes in order, and drops what an earlier race still waits for', async () => {
    const posted: string[] = [];
    const workers: FakeWorker[] = [];
    class FakeWorker {
      onmessage: ((e: { data: unknown }) => void) | null = null;
      onerror = null;
      job = 0;
      constructor() {
        workers.push(this);
      }
      postMessage({ id, request }: { id: number; request: K2Request }): void {
        this.job = id;
        posted.push(`${request.car} ${request.lane}`);
      }
      terminate(): void {}
      answer(): void {
        this.onmessage!({ data: { id: this.job, record: { of: this.job } } });
      }
    }
    vi.stubGlobal('Worker', FakeWorker);
    vi.stubGlobal('navigator', { hardwareConcurrency: 8 });
    const runner = new K2Runner();
    const counts: number[] = [];
    const first = runner.race(k2RaceRequests(raceOf(GT4)));
    const dropped = first.catch((e: unknown) => e);
    expect(posted).toEqual([`${GT4} rwd`, `${GT4} fwd`]);
    const second = runner.race(k2RaceRequests(raceOf(STI)), (n) => counts.push(n));
    expect(await dropped).toBeInstanceOf(K2Dropped);
    for (let i = 0; i < 6; i++) {
      workers[i % 2]!.answer();
      await Promise.resolve();
    }
    expect(await second).toHaveLength(4);
    expect(counts).toEqual([1, 2, 3, 4]);
    expect(posted.slice(2)).toEqual([`${STI} split`, `${STI} fwd`, `${STI} rwd`, `${STI} ideal`]);
    // Seen before: no new work.
    await runner.race(k2RaceRequests(raceOf(STI)));
    expect(posted).toHaveLength(6);
  });
});

