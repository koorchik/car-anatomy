// Stage W1 (docs/superpowers/plans/2026-12-23-awd-layouts.md, «Одна система»): a twin-clutch box whose drive leaves ahead
// of its final drive, where a coupling sits, the halfshaft that lets an axle go and the control that works it. The car is
// made up (longitudinal-car.ts); every limit comes from the law of the part.
import { describe, expect, it } from 'vitest';
import { synthConfig } from '../src/audio/synth.ts';
import { buildAwdDrive, buildCarDrive } from '../src/data/car-drive.ts';
import { engineById } from '../src/data/engines.ts';
import { ALL_GEARBOXES } from '../src/data/gearboxes.ts';
import { DCT } from '../src/data/gearboxes/dct.ts';
import { laneDriveline } from '../src/drive-layout/k2-lanes.ts';
import { awdRunMasses } from '../src/drivetrain/launch-spec.ts';
import {
  awdDriveOf, awdVehicle, CENTRE_CASE, CENTRE_FRONT, CENTRE_REAR, COUPLING, couplingIds, FRONT_SHAFT, REAR, REAR_SHAFT, setDecoupler, withoutFinalDrive, type AwdDrive,
} from '../src/drivetrain/awd.ts';
import { vehicleLoadSpec } from '../src/drivetrain/car-load.ts';
import { gearboxSpec } from '../src/drivetrain/catalogue.ts';
import { CouplingControl, DECOUPLE_ESTIMATE, type CouplingDef } from '../src/drivetrain/control/coupling.ts';
import { CRANK, elementIndex, memberIndex } from '../src/drivetrain/core.ts';
import {
  awdCarOf, driveCarOf, drivelineDrive, drivelineOfAwdCar, drivelineOfDriveCar, oneAxleDrive, twoAxleDrive, type Driveline, type InterAxleLink, type TwoAxleDrive,
} from '../src/drivetrain/driveline.ts';
import { DECOUPLED_DRAG, DIFF_CASE, HALFSHAFT_LEFT, HALFSHAFT_RIGHT, HUB_LEFT, HUB_LOCK_LEFT, HUB_LOCK_RIGHT, PINION, PROP_FRONT } from '../src/drivetrain/final-drive.ts';
import { dctSpec, type DctDesc } from '../src/drivetrain/layouts/dct.ts';
import { stableStep } from '../src/drivetrain/modes.ts';
import { DrivetrainSolver, LOCKED, OPEN, SLIP } from '../src/drivetrain/solver.ts';
import { buildGearbox, stateByName } from '../src/drivetrain/topology.ts';
import { buildEngine } from '../src/engine/kinematics.ts';
import type { CrankInput } from '../src/engine/load.ts';
import { LoadedCrank } from '../src/engine/loaded-crank.ts';
import { createLoad } from '../src/engine/loads.ts';
import { EngineSim } from '../src/engine/sim.ts';
import { stateSize } from '../src/shared/state.ts';
import { CrankNm, CrankRadPerS, Degrees, Metres, Millimetres, NewtonMetres, Radians, Seconds } from '../src/shared/units.ts';
import type { VehicleCommand, VehicleLoad } from '../src/vehicle/vehicle-load.ts';
import { FL, FR, RL, RR } from '../src/vehicle/wheel-bus.ts';
import { coupling, COUPLING_NM, lineOf, longitudinal, oneShaftDesc, records, SELF_LOCKING, ultra } from './longitudinal-car.ts';

const H = 1 / 3000;

const at = (s: DrivetrainSolver, id: string): number => s.memberSpeed(memberIndex(s.core, id));
const shaft = (s: DrivetrainSolver, id: string): number => s.springApplied[s.core.springs.ids.indexOf(id)]!;
const element = (s: DrivetrainSolver, id: string): number => elementIndex(s.core, id);

describe('a twin-clutch box whose drive leaves ahead of the final drive', () => {
  it('names the pair on the output shaft, and is the same box otherwise', () => {
    const { finalDrive, ...rest } = dctSpec(oneShaftDesc(true));
    expect(finalDrive).toEqual({ pinion: 'final-pinion-1', ring: 'final-ring', shaft: 'output-1', kind: 'bevel', side: -1 });
    const plain = dctSpec(oneShaftDesc());
    expect(plain).not.toHaveProperty('finalDrive');
    expect(rest).toEqual(plain);
    expect(dctSpec(oneShaftDesc(false))).toEqual(plain);
  });

  it('without the pair the gears end at the output shaft, turning against the crank', () => {
    const whole = dctSpec(oneShaftDesc(true));
    const box = buildGearbox(withoutFinalDrive(whole));
    expect(box.spec.kind).toBe('dct');
    expect(box.spec.output).toBe('output-1');
    for (const [i, { teeth }] of oneShaftDesc().speeds.entries()) {
      const own = stateByName(box, String(i + 1)).ratio!;
      expect(own).toBeCloseTo(-teeth[1] / teeth[0], 12);
      // With the pair in, the case turns with the crank by both.
      expect(stateByName(buildGearbox(whole), String(i + 1)).ratio!).toBeCloseTo((-own * 43) / 11, 10);
    }
  });

  it('refuses the flag where the drive has nothing to leave ahead of', () => {
    const one = oneShaftDesc(true);
    const pdk = DCT.base.layout;
    if (pdk.kind !== 'dct' || pdk.desc.final.kind !== 'bevel') throw new Error('the PDK ends in a bevel pair');
    const helical = { kind: 'helical', pinions: [15], ring: 60, module: Millimetres(2.5), helix: Degrees(25), faceWidth: Millimetres(30), side: 1, outputAhead: true } as DctDesc['final'];
    expect(() => dctSpec({ ...one, final: helical })).toThrow(/only of a bevel pair/);
    expect(() => dctSpec({ ...pdk.desc, final: { ...pdk.desc.final, outputAhead: true } as DctDesc['final'] })).toThrow(/transfer/);
    const { transfer: _, ...bevel } = pdk.desc.final;
    expect(() => dctSpec({ ...pdk.desc, final: { ...bevel, outputAhead: true } })).toThrow(/this box has two/);
  });

  it('of the site\'s boxes only the three SUVs\' ask for it (stage W3), so no other names a pair it did not name before', () => {
    const all = ALL_GEARBOXES.filter((r) => r.layout.kind === 'dct');
    const ahead = all.filter((r) => r.layout.kind === 'dct' && r.layout.desc.final.kind === 'bevel' && r.layout.desc.final.outputAhead);
    expect(ahead.map((r) => r.id)).toEqual(['audi-0b5', 'audi-0cj', 'porsche-macan-pdk']);
    const boxes = all.filter((r) => !ahead.includes(r));
    expect(boxes.length).toBeGreaterThanOrEqual(3);
    for (const r of boxes) {
      if (r.layout.kind !== 'dct') continue;
      expect(gearboxSpec(r), r.id).not.toHaveProperty('finalDrive');
      expect(withoutFinalDrive(gearboxSpec(r)), r.id).toEqual(gearboxSpec(r));
    }
  });

  it('the lanes of the K2 runs treat it as any transaxle: the shafts turn at pinion speed, not at the wheels\'', () => {
    const { car, driveline: own, gearbox } = records(SELF_LOCKING);
    // The car with its front axle alone, given the other one.
    const front: Driveline = { ...own, driven: 'front', link: null, front: { ...own.front!, shaft: null }, rear: null };
    const lane = (ahead: boolean) => {
      const { finalDrive, ...spec } = gearboxSpec(gearbox);
      return laneDriveline(front, 'split', { car, box: ahead ? { ...spec, finalDrive } : spec });
    };
    for (const end of ['front', 'rear'] as const) {
      expect(lane(true)[end]!.finalDrive.ratio).toBeCloseTo(43 / 11, 6);
      expect(lane(false)[end]!.finalDrive.ratio).toBeCloseTo(1, 6);
    }
    // One axle takes the box's own pair.
    for (const [name, end] of [['fwd', 'front'], ['rwd', 'rear']] as const) {
      const one = laneDriveline({ ...own, driveline: { ...own.driveline, frontShaft: 'inside' } }, name, { car, box: gearboxSpec(gearbox) });
      expect(one[end]!.shaft).toBeNull();
      const d = oneAxleDrive({ ...records(SELF_LOCKING), driveline: one });
      expect(d.gears[0]!.ratio * d.axle.ratio).toBeCloseTo((41 / 12) * (43 / 11), 10);
    }
  });
});

/**
 * The car's drivetrain on a bench: second gear in through its clutch, a torque on the crank and the wheels turned at set
 * speeds, rad/s, so that the tyres have no say. `each` runs before every step.
 */
function bench(ad: AwdDrive, o: { front: number; rear: number; crankNm: number; seconds: number; each?: (s: DrivetrainSolver) => void }): DrivetrainSolver {
  const s = new DrivetrainSolver(ad.core);
  const second = ad.gears[1]!;
  s.command[element(s, second.element)] = 600;
  s.command[element(s, second.clutch)] = 1;
  setDecoupler(s, ad, true);
  while (s.time < o.seconds) {
    const up = Math.min(1, s.time / 0.3);
    s.anchorSpeed[FL] = s.anchorSpeed[FR] = o.front * up;
    s.anchorSpeed[RL] = s.anchorSpeed[RR] = o.rear * up;
    s.memberTorque[memberIndex(s.core, CRANK)] = o.crankNm * Math.min(1, Math.max(0, s.time / 0.3 - 1));
    o.each?.(s);
    s.step(Seconds(H));
    for (let k = 0; k < 4; k++) s.anchorAngle[k]! += H * s.anchorSpeed[k]!;
  }
  return s;
}

describe('steady torque through the twin-clutch box', () => {
  const CRANK_NM = 150;
  /** At the output shaft: the crank's through second gear and its mesh, less the box's spin loss at the input. */
  const torqueOf = (d: TwoAxleDrive, s: DrivetrainSolver): number => d.gears[1]!.ratio * (CRANK_NM * d.gears[1]!.efficiency - (d.spinLoss.a + d.spinLoss.b * at(s, CRANK)));
  /** The bench until its ringing has died down, and each axle's shaft over the last second. */
  function steady(d: TwoAxleDrive, front: number, rear: number, each?: (s: DrivetrainSolver) => void) {
    const mean = { front: 0, rear: 0 };
    let n = 0;
    const s = bench(d, {
      front, rear, crankNm: CRANK_NM, seconds: 5,
      each: (b) => {
        each?.(b);
        if (b.time < 4) return;
        n++;
        mean.front += shaft(b, FRONT_SHAFT);
        mean.rear += shaft(b, REAR_SHAFT);
      },
    });
    return { s, frontNm: mean.front / n, rearNm: mean.rear / n };
  }
  const I = 43 / 11;

  it.each([['front', 36, 30], ['rear', 30, 36]] as const)('40 : 60 gears that lock a third of the torque: the %s, faster, gives a sixth of it up', (faster, front, rear) => {
    const d = longitudinal(SELF_LOCKING);
    const { s, frontNm, rearNm } = steady(d, front, rear);
    const total = torqueOf(d, s);
    // S = (TBR − 1)/(TBR + 1) = 1/3 of the whole passes from the faster shaft to the slower one, half of it each way.
    const share = 0.4 + (faster === 'front' ? -1 : 1) / 6;
    expect(Math.abs(frontNm / (share * total) - 1)).toBeLessThan(0.005);
    expect(Math.abs(rearNm / ((1 - share) * total) - 1)).toBeLessThan(0.005);
    // Willis: the case turns at the weighted mean, and the crank by second gear against the way the shafts go.
    expect(at(s, CENTRE_CASE)).toBeCloseTo((0.4 * front + 0.6 * rear) * I, 1);
    expect(at(s, CRANK)).toBeCloseTo((0.4 * front + 0.6 * rear) * I * d.gears[1]!.ratio, 0);
    expect(at(s, 'output-1')).toBeCloseTo(-at(s, CENTRE_CASE), 9);
  });

  it.each(['front', 'rear'] as const)('a coupling with the %s driven passes its capacity to the slower axle, and the driven one keeps the rest', (primary) => {
    const d = longitudinal(coupling(primary));
    const [front, rear] = primary === 'front' ? [36, 30] : [30, 36];
    const { s, frontNm, rearNm } = steady(d, front, rear, (b) => void (b.command[element(b, COUPLING)] = 100));
    const [own, other] = primary === 'front' ? [frontNm, rearNm] : [rearNm, frontNm];
    expect(s.state[element(s, COUPLING)]).toBe(SLIP);
    expect(Math.abs(other / 100 - 1)).toBeLessThan(0.005);
    expect(Math.abs(own / (torqueOf(d, s) - 100) - 1)).toBeLessThan(0.005);
    expect(at(s, primary === 'front' ? CENTRE_FRONT : CENTRE_REAR)).toBeCloseTo(at(s, CENTRE_CASE), 9);
    expect(at(s, CRANK)).toBeCloseTo(36 * I * d.gears[1]!.ratio, 0);
  });
});

describe('the records', () => {
  const inside: Driveline = { ...lineOf({ ...ultra(), place: 'gearbox' } as InterAxleLink) };
  const line: Driveline = {
    ...inside, driveline: { ...inside.driveline, frontShaft: { points: [[Metres(-0.9), Metres(-0.1), Metres(0.25)], [Metres(0), Metres(-0.1), Metres(0.25)]] } },
    unverified: ['link.place', 'link.decoupler', 'link.coupling.decouple', 'driveline.frontShaft'],
  };

  it('where the coupling sits, the cut halfshaft and the way to the front final drive come back as they went', () => {
    const awd = awdCarOf(line);
    expect(awd.centre.place).toBe('gearbox');
    expect(awd.rear.decoupler).toBe('left');
    expect(awd.front).not.toHaveProperty('decoupler');
    expect(awd.unverified).toEqual(['centre.place', 'rear.decoupler', 'centre.device.decouple', 'driveline.frontShaft']);
    expect(drivelineOfAwdCar(awd)).toEqual(line);
    const front: Driveline = { ...line, link: { ...coupling('rear', { decouple: DECOUPLE_ESTIMATE }), decoupler: 'right', place: 'axle' } as InterAxleLink };
    expect(awdCarOf(front).front.decoupler).toBe('right');
    expect(drivelineOfAwdCar(awdCarOf(front))).toEqual(front);
  });

  it('the core takes no notice of the place and the front shaft, and both records build one car', () => {
    const bare: Driveline = { ...line, link: ultra(), driveline: { diffOutputs: line.driveline.diffOutputs, propshaft: line.driveline.propshaft } };
    const d = twoAxleDrive({ ...records(ultra()), driveline: line });
    expect(d.core).toEqual(twoAxleDrive({ ...records(ultra()), driveline: bare }).core);
    // awdDriveOf (awd.ts) takes a car with a clutch of its own: the STI's.
    const sti = buildAwdDrive('subaru-wrx-sti-va');
    const own: Driveline = { ...drivelineOfAwdCar(sti.awd), link: line.link, rear: line.rear };
    expect(awdDriveOf({ ...sti, awd: awdCarOf(own) }).core).toEqual(twoAxleDrive({ car: sti.car, driveline: own, gearbox: sti.gearbox, map: sti.map }).core);
  });

  it('refuses what the other record cannot hold', () => {
    const awd = awdCarOf(line);
    const gears = awdCarOf(lineOf(SELF_LOCKING));
    expect(() => drivelineOfAwdCar({ ...gears, centre: { ...gears.centre, place: 'axle' } })).toThrow(/only a coupling has a place/);
    expect(() => drivelineOfAwdCar({ ...gears, rear: { ...gears.rear, decoupler: 'left' } })).toThrow(/behind a coupling/);
    expect(() => drivelineOfAwdCar({ ...awd, front: { ...awd.front, decoupler: 'left' } })).toThrow(/behind a coupling/);
    const { drive } = buildCarDrive('bmw-m3-e30');
    expect(() => drivelineOfDriveCar({ ...drive, driveline: { ...drive.driveline, frontShaft: 'inside' } })).toThrow(/two driven axles/);
    const one = drivelineOfDriveCar(drive);
    expect(() => driveCarOf({ ...one, driveline: { ...one.driveline, frontShaft: 'inside' } })).toThrow(/two driven axles/);
  });

  it('refuses a cut halfshaft the control could not work', () => {
    const awd = awdCarOf(lineOf(ultra()));
    const sti = buildAwdDrive('subaru-wrx-sti-va');
    const build = (change: Partial<typeof awd>) => () => awdDriveOf({ ...sti, awd: { ...sti.awd, centre: awd.centre, front: awd.front, rear: awd.rear, ...change } });
    expect(build({})).not.toThrow();
    expect(build({ front: { ...awd.front, decoupler: 'left' } })).toThrow(/always driven/);
    const { decoupler: _, ...whole } = awd.rear;
    expect(build({ rear: whole })).toThrow(/needs a decoupler/);
    expect(build({ rear: { ...awd.rear, differential: { kind: 'helical' } } })).toThrow(/open differential/);
    expect(build({ rear: { ...awd.rear, hubRatio: 1.2, finalDrive: { ...awd.rear.finalDrive, ratio: awd.rear.finalDrive.ratio / 1.2 } } })).toThrow(/hub reductions/);
    expect(build({ rear: { ...awd.rear, differential: { kind: 'open', lock: true } } })).toThrow(/driver's lock/);
    // The dog waits for the shaft to reach its wheels' speed, which the driven one cannot give a slower-geared axle.
    expect(build({ rear: { ...awd.rear, finalDrive: { ...awd.rear.finalDrive, ratio: awd.rear.finalDrive.ratio * 1.01 } } })).toThrow(/-0\.99 % apart/);
    expect(build({ centre: { ...awd.centre, overspeed: 0.01 } })).toThrow(/1\.00 % apart/);
    // Without the rule the dog stays in, and the axles may be geared apart as behind any coupling.
    const { decouple: _rule, ...always } = awd.centre.device as { kind: 'coupling' } & CouplingDef;
    expect(build({ centre: { ...awd.centre, device: always, overspeed: 0.01 } })).not.toThrow();
    const d = longitudinal(ultra());
    const s = new DrivetrainSolver(d.core);
    const def = (rule: Partial<typeof DECOUPLE_ESTIMATE>): CouplingDef => ({ maxNm: NewtonMetres(600), lagS: Seconds(0.05), control: 'slip', decouple: { ...DECOUPLE_ESTIMATE, ...rule } });
    for (const bad of [{ throttle: 1 }, { slip: 0 }, { holdS: Seconds(0) }, { syncNm: NewtonMetres(700) }]) expect(() => new CouplingControl(s, def(bad), couplingIds(d))).toThrow(/decoupling rule/);
    expect(() => new CouplingControl(s, def({}), { element: COUPLING, front: CENTRE_FRONT, rear: CENTRE_REAR })).toThrow(/needs a dog/);
  });

  it('another device in the coupling\'s place has a whole halfshaft, and so does a coupling that cuts nothing off', () => {
    const open = twoAxleDrive(records(ultra()), { centre: { device: { kind: 'open' }, frontShare: 0.5 } });
    for (const id of [HUB_LOCK_LEFT, HUB_LOCK_RIGHT, DECOUPLED_DRAG]) expect(open.core.elements.ids).not.toContain(REAR + id);
    const { ids } = buildAwdDrive('toyota-gr-yaris').core.elements;
    expect(ids.filter((id) => id.includes('hub-lock') || id.includes(DECOUPLED_DRAG))).toEqual([]);
  });

  it('a standing start counts the axle in: its wheels and shafts turn with the car', () => {
    const masses = (link: InterAxleLink) => awdRunMasses(longitudinal(link));
    const [cut, whole] = [masses(ultra()), masses(coupling('front'))];
    // The dog's outer half is the only part more.
    expect(cut).not.toEqual(whole);
    expect(JSON.parse(JSON.stringify(cut), (_k, v) => (typeof v === 'number' ? Number(v.toPrecision(3)) : v))).toEqual(
      JSON.parse(JSON.stringify(whole), (_k, v) => (typeof v === 'number' ? Number(v.toPrecision(3)) : v)),
    );
  });
});

const rearStands = (s: DrivetrainSolver): number => Math.max(...[PINION, DIFF_CASE, PROP_FRONT].map((id) => Math.abs(at(s, REAR + id))));

describe('the halfshaft that lets the axle go, on the bench', () => {
  /** The car's axle ahead of its coupling turned by its wheels at 100 km/h, the control on `throttle` of the time. */
  const WHEEL = 100 / 3.6 / 0.32;
  function coast(d: TwoAxleDrive, seconds: number, throttle: (t: number) => number, each: (s: DrivetrainSolver, c: CouplingControl) => void = () => {}) {
    const s = new DrivetrainSolver(d.core);
    setDecoupler(s, d, true);
    const { device } = d.centre;
    if (device.kind !== 'coupling') throw new Error('a coupling');
    const c = new CouplingControl(s, device, couplingIds(d));
    while (s.time < seconds) {
      for (let k = 0; k < 4; k++) s.anchorSpeed[k] = WHEEL * Math.min(1, s.time / 0.5);
      c.step(s, Seconds(H), throttle(s.time), 0, 100 / 3.6);
      s.step(Seconds(H));
      for (let k = 0; k < 4; k++) s.anchorAngle[k]! += H * s.anchorSpeed[k]!;
      each(s, c);
    }
    return { s, c };
  }

  it('the coupling opens first, then the dog, and the propshaft and the crown wheel come to rest while the wheels roll', () => {
    const d = longitudinal(ultra());
    const seen: string[] = [];
    const { s, c } = coast(d, 6, () => 0.1, (b, k) => {
      if (seen.at(-1) !== k.phase) seen.push(k.phase);
      if (b.state[element(b, REAR + HUB_LOCK_LEFT)] === OPEN) expect(b.command[element(b, COUPLING)]).toBe(0);
    });
    expect(seen).toEqual(['joined', 'opening', 'apart']);
    expect(c.capacity).toBe(0);
    expect(rearStands(s)).toBeLessThan(1e-9);
    // The wheels do not: the cut one alone, the whole one with its side gear turning the other gear backwards.
    expect(at(s, REAR + HUB_LEFT)).toBeCloseTo(WHEEL, 2);
    expect(at(s, `${REAR}side-right`)).toBeCloseTo(WHEEL, 2);
    expect(at(s, `${REAR}side-left`)).toBeCloseTo(-WHEEL, 2);
    expect(at(s, CENTRE_FRONT)).toBeCloseTo((WHEEL * 43) / 11, 1);
  });

  it('either side, either axle: the axle behind the coupling stands', () => {
    for (const primary of ['front', 'rear'] as const) {
      const d = longitudinal({ ...coupling(primary, { decouple: DECOUPLE_ESTIMATE }), decoupler: 'right' } as InterAxleLink);
      const { s } = coast(d, 5, () => 0);
      const [hung, driven] = primary === 'front' ? [CENTRE_REAR, CENTRE_FRONT] : [CENTRE_FRONT, CENTRE_REAR];
      expect(Math.abs(at(s, hung)), primary).toBeLessThan(1e-9);
      expect(at(s, driven), primary).toBeGreaterThan(300);
    }
  });

  it('without a rule the dog stays in, and the coupling works as one on whole halfshafts', () => {
    const pedal = (t: number): number => (t < 2 ? 0 : 0.5);
    const cut = coast(longitudinal({ ...coupling('front'), decoupler: 'left' } as InterAxleLink), 3, pedal);
    const whole = coast(longitudinal(coupling('front')), 3, pedal);
    expect(cut.c.phase).toBe('joined');
    expect(cut.s.state[element(cut.s, REAR + HUB_LOCK_LEFT)]).toBe(LOCKED);
    expect(cut.c.capacity).toBeCloseTo(whole.c.capacity, 3);
    expect(at(cut.s, CENTRE_REAR)).toBeCloseTo(at(whole.s, CENTRE_REAR), 3);
  });

  it('on demand the shaft comes up, the dog goes in and the coupling clamps, within 0.2 s and with no more than the coupling holds', () => {
    const d = longitudinal(ultra());
    let dogAt = Infinity;
    let phase = '';
    let [propshaft, halves] = [0, 0];
    const { s, c } = coast(d, 5.5, (t) => (t < 5 ? 0 : 1), (b, k) => {
      if (b.time < 5) return;
      if (phase === 'syncing' && k.phase === 'joined') {
        dogAt = b.time;
        // The driver's demand is not on the plates yet: only the synchronising torque was.
        expect(k.capacity).toBeLessThan(DECOUPLE_ESTIMATE.syncNm * 1.2);
      }
      phase = k.phase;
      propshaft = Math.max(propshaft, Math.abs(shaft(b, REAR_SHAFT)));
      halves = Math.max(halves, Math.abs(shaft(b, REAR + HALFSHAFT_LEFT) + shaft(b, REAR + HALFSHAFT_RIGHT)) / (43 / 11));
    });
    expect(dogAt - 5).toBeGreaterThan(0.05);
    expect(dogAt - 5).toBeLessThan(0.2);
    expect(propshaft).toBeLessThan(COUPLING_NM);
    expect(halves).toBeLessThan(COUPLING_NM);
    expect(c.phase).toBe('joined');
    expect(c.capacity).toBeGreaterThan(0.99 * COUPLING_NM);
    expect(Math.abs(at(s, CENTRE_REAR) / at(s, CENTRE_FRONT) - 1)).toBeLessThan(0.01);
  });

  it('a pull that takes the shaft through the dog\'s window within a step still puts it in, under a spinning driven axle', () => {
    for (const primary of ['front', 'rear'] as const) {
      const d = longitudinal({ ...coupling(primary, { maxNm: NewtonMetres(1500), decouple: { ...DECOUPLE_ESTIMATE, syncNm: NewtonMetres(1500) } }), decoupler: 'left' } as InterAxleLink);
      const s = new DrivetrainSolver(d.core);
      const c = new CouplingControl(s, d.centre.device as { kind: 'coupling' } & CouplingDef, couplingIds(d));
      setDecoupler(s, d, true);
      const spinning = primary === 'front' ? [FL, FR] : [RL, RR];
      // The longest step the page's copy of the car takes (VehicleLoadSpec.maxStepS).
      const step = stableStep(d.core);
      let joinedAt = Infinity;
      let seen = c.phase;
      while (s.time < 4) {
        for (let k = 0; k < 4; k++) s.anchorSpeed[k] = WHEEL * Math.min(1, s.time / 0.5) * (s.time > 3 && spinning.includes(k) ? 4 : 1);
        c.step(s, step, s.time < 3 ? 0 : 1, 0, 100 / 3.6);
        if (seen === 'syncing' && c.phase === 'joined') joinedAt = Math.min(joinedAt, s.time);
        seen = c.phase;
        s.step(step);
        for (let k = 0; k < 4; k++) s.anchorAngle[k]! += step * s.anchorSpeed[k]!;
      }
      expect(joinedAt - 3, primary).toBeLessThan(0.1);
      expect(c.phase, primary).toBe('joined');
    }
  });

  it('a demand that passes leaves the axle cut off, and one that comes while the coupling opens keeps it in', () => {
    const d = longitudinal(ultra());
    const passing = coast(d, 8, (t) => (t > 5 && t < 5.04 ? 1 : 0));
    expect(passing.c.phase).toBe('apart');
    expect(rearStands(passing.s)).toBeLessThan(1e-9);
    const phases = new Set<string>();
    let asked = false;
    coast(longitudinal(ultra()), 3, () => (asked ? 1 : 0), (_s, k) => {
      if (k.phase === 'opening') asked = true;
      phases.add(k.phase);
    });
    expect([...phases]).toEqual(['joined', 'opening']);
  });

  it('energy: what the wheels put in is in the motion, the shafts, the plates, the dog and the losses', () => {
    const d = longitudinal(ultra());
    let work = 0;
    let damping = 0;
    const { s } = coast(d, 6, (t) => (t < 4 ? 0 : 1), (b) => {
      const { springs } = b.core;
      springs.ids.forEach((_, j) => {
        if (springs.anchor[j]! >= 0 && springs.anchor[j]! < 4) work -= H * b.springApplied[j]! * b.anchorSpeed[springs.anchor[j]!]!;
        damping += H * springs.damping[j]! * b.springRate(j) ** 2;
      });
    });
    expect(s.state[element(s, REAR + HUB_LOCK_LEFT)]).toBe(LOCKED);
    const wound = s.core.springs.ids.reduce((e, _, j) => e + 0.5 * s.core.springs.stiffness[j]! * s.springTwist(j) ** 2, 0);
    const plates = s.energy.reduce((a, b) => a + b, 0);
    expect(plates).toBeGreaterThan(100);
    expect(Math.abs((s.kineticEnergy() + wound + plates + s.lossEnergy + damping) / work - 1)).toBeLessThan(0.02);
  });
});

interface Rig {
  d: TwoAxleDrive;
  sim: EngineSim;
  load: VehicleLoad;
}

/** The car on its own engine, idling. */
function rig(d: TwoAxleDrive): Rig {
  const sim = new EngineSim(synthConfig(buildEngine(engineById(d.car.engine)!)).sim);
  const load = createLoad(structuredClone(vehicleLoadSpec(d))) as VehicleLoad;
  sim.attach(new LoadedCrank(d.map, load));
  sim.startImmediately();
  return { d, sim, load };
}
function run(r: Rig, seconds: number, each?: () => void): void {
  for (let i = 0, n = Math.round(seconds / H); i < n; i++) {
    r.sim.step(Seconds(H));
    each?.();
  }
}
/** In D from a standstill: `pedal` for so long. */
function away(r: Rig, pedal: number, seconds: number): void {
  r.load.command({ kind: 'vehicle', action: 'gear', gear: '1' });
  run(r, 0.5);
  r.sim.pedal = pedal;
  run(r, seconds);
}
/** Pulled away and coasting lightly until the rear axle stands. */
function cutOff(): Rig {
  const r = rig(longitudinal(ultra()));
  away(r, 0.5, 5);
  r.sim.pedal = 0.1;
  run(r, 4);
  return r;
}

describe('in the car, on its engine', () => {
  it.each([['the self-locking centre', SELF_LOCKING], ['the coupling, front driven', coupling('front')], ['the coupling, rear driven', coupling('rear')]] as const)(
    '%s: the twin-clutch box pulls away, shifts up by itself and drives both axles forward',
    (_name, link) => {
      const r = rig(longitudinal(link));
      away(r, 0.5, 5);
      const f = r.load.frame();
      expect(f.speed).toBeGreaterThan(8);
      expect(Number(f.gear)).toBeGreaterThanOrEqual(3);
      expect(f.driveline!.frontNm).toBeGreaterThan(30);
      expect(f.driveline!.rearNm).toBeGreaterThan(30);
    },
  );

  it('its gears keep the way the output turns, reverse the other one, and the car backs up in it', () => {
    const spec = vehicleLoadSpec(longitudinal(SELF_LOCKING));
    const { dct } = spec.control;
    if (!dct) throw new Error('a twin-clutch box');
    for (const g of dct.gears) expect(g.ratio).toBeLessThan(0);
    expect(dct.reverse.ratio).toBeGreaterThan(0);
    // The road per radian of the output shaft, against the crank: the tyre's radius through the final drive.
    expect(dct.radiusM).toBeCloseTo(-longitudinal(SELF_LOCKING).radius[FL]! / (43 / 11), 3);
    const r = rig(longitudinal(SELF_LOCKING));
    r.load.command({ kind: 'vehicle', action: 'gear', gear: 'R' });
    run(r, 0.5);
    r.sim.pedal = 0.3;
    run(r, 2);
    expect(r.load.frame().speed).toBeLessThan(-0.5);
  });

  it('a car with a whole axle says nothing of cutting it off, and its snapshot keeps its size', () => {
    const plain = rig(longitudinal(coupling('front'))).load;
    expect(plain.frame().driveline).not.toHaveProperty('apart');
    // Of the parts that cut it off: the wait and the phase, the two torques, the grip and the last turn behind.
    expect(stateSize(rig(longitudinal(ultra())).load.driveline!) - stateSize(plain.driveline!)).toBe(6);
  });

  it('starts with the axle in, cuts it off on a light pedal, and slip on the driven axle brings it back', () => {
    const r = rig(longitudinal(ultra()));
    expect(r.load.frame().driveline!.apart).toBe(false);
    away(r, 0.5, 5);
    expect(r.load.frame().driveline!.apart).toBe(false);
    r.sim.pedal = 0.1;
    run(r, 4);
    const s = r.load.vehicle.solver;
    expect(r.load.frame().driveline).toMatchObject({ apart: true, couplingNm: 0 });
    expect(rearStands(s)).toBeLessThan(1e-9);
    for (const w of [RL, RR]) expect(r.load.vehicle.bus.omega[w]!).toBeGreaterThan(20);
    // The pedal just below the rule's: on ice under the driven wheels it is the slip that asks.
    r.load.command({ kind: 'vehicle', action: 'road', gradeRad: Radians(0), surfaceMu: [0.03, 0.03, 1, 1] });
    r.load.command({ kind: 'vehicle', action: 'gear', gear: '2' });
    r.sim.pedal = 0.24;
    let back = -1;
    run(r, 3, () => {
      if (back < 0 && !r.load.driveline!.coupling!.apart) back = r.load.vehicle.solver.time;
    });
    expect(back).toBeGreaterThan(0);
  });

  it('steps within what a step on the audio thread allows: the cut halfshaft makes the core no stiffer', () => {
    const [cut, whole] = [ultra(), coupling('front')].map((l) => stableStep(vehicleLoadSpec(longitudinal(l)).drivetrain));
    expect(cut! / whole!).toBeGreaterThan(0.9);
    expect(cut!).toBeGreaterThan(16 / 48000);
  });
});

/** On a hill with ice under the driven axle, by a pedal below the rule's threshold: a slip has brought the rear axle in and the road keeps it. */
const onIce = (): Rig => {
  const r = cutOff();
  r.load.command({ kind: 'vehicle', action: 'road', gradeRad: Radians(0.12), surfaceMu: [0.1, 0.1, 1, 1] });
  r.load.command({ kind: 'vehicle', action: 'gear', gear: '2' });
  r.sim.pedal = 0.24;
  run(r, 1);
  return r;
};

describe('the cut axle travels between the threads', () => {
  const states: Array<[string, () => Rig, 'joined' | 'opening' | 'apart' | 'syncing', number, VehicleCommand[]]> = [
    ['the dog in, the hold running', () => { const r = rig(longitudinal(ultra())); away(r, 0.5, 5); r.sim.pedal = 0.1; run(r, 0.97); return r; }, 'joined', 0.1, []],
    ['the dog out, the shaft still turning', () => { const r = rig(longitudinal(ultra())); away(r, 0.5, 5); r.sim.pedal = 0.1; run(r, 2.3); return r; }, 'apart', 0.1, []],
    ['the axle standing, asked back later', cutOff, 'apart', 0.6, []],
    ['the axle held in on an icy hill', onIce, 'joined', 0.24, [{ kind: 'vehicle', action: 'brake', value: 0.1 }]],
    ['the shaft coming up', () => { const r = cutOff(); r.sim.pedal = 0.6; run(r, 0.05); return r; }, 'syncing', 0.6, [{ kind: 'vehicle', action: 'brake', value: 0.3 }]],
  ];

  it.each(states)('%s: a copy goes on bit for bit', (_name, make, phase, pedal, later) => {
    const { d, load } = make();
    expect(load.driveline!.coupling!.phase).toBe(phase);
    const fresh = createLoad(structuredClone(load.spec)) as VehicleLoad;
    const elsewhere = rig(d);
    away(elsewhere, 0.7, 1);
    const copies = [fresh, elsewhere.load];
    for (const copy of copies) {
      copy.restore(structuredClone(load.snapshot()));
      expect(copy.snapshot().values).toEqual(load.snapshot().values);
    }
    const input: CrankInput = { omega: CrankRadPerS(0), pedal, engineNm: CrankNm(60), engineInertia: d.map.inertia, state: 'running' };
    const seen = new Set<string>();
    for (let i = 0; i < 6000; i++) {
      input.omega = CrankRadPerS(load.crankSpeed + 0.5 * Math.sin(i / 50));
      if (i === 1000) for (const l of [load, ...copies]) for (const cmd of later) l.command(cmd);
      const t = load.step(input, Seconds(H)).torqueNm;
      for (const copy of copies) if (copy.step(input, Seconds(H)).torqueNm !== t) throw new Error(`step ${i}: the copy's torque differs`);
      seen.add(load.driveline!.coupling!.phase);
    }
    for (const copy of copies) {
      expect(copy.snapshot().values).toEqual(load.snapshot().values);
      expect(copy.frame()).toEqual(load.frame());
    }
    // The change of phase fell inside the run wherever one was due.
    if (phase === 'syncing' || pedal > 0.5) expect(seen).toContain('joined');
    // Held in by the icy road, it does not open, though neither the pedal nor a slip asks for it.
    if (phase === 'joined') expect(seen.has('opening')).toBe(make !== onIce);
  });
});

describe('the runs and the comparisons', () => {
  it('a drivelineDrive of the car stands on its wheels with the axle joined', () => {
    const d = drivelineDrive(records(ultra()));
    if (!('awd' in d)) throw new Error('two driven axles');
    const veh = awdVehicle(d);
    veh.step(H);
    expect(veh.solver.state[element(veh.solver, REAR + HUB_LOCK_LEFT)]).toBe(LOCKED);
  });
});
