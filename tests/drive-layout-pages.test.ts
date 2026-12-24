// The layout pages of the drivetrains section (stage V5b1): every open page builds its rig and its model, the scene
// 'Power flow' shows the powers the solver has, and no control of the panel is dead.
import { describe, expect, it, vi } from 'vitest';
import { linksIn } from './source-links-in.ts';
import { carById } from '../src/data/cars.ts';
import { cgHeightOf, factorySetup, LAYOUT_CARS, layoutPage, LAYOUT_PAGES, scenesOf, type DriveLayoutId } from '../src/data/drive-layouts.ts';
import { drivelineRecords } from '../src/data/driveline-drive.ts';
import { newDrivelineFrame } from '../src/drive-layout/driveline-frame.ts';
import {
  AXLE_DEVICES, defOf, DEVICE_NUMBERS, editDriveline, groundAt, isStock, SETUP_RANGES, setupBias, setupCoastBias, type DrivelineSetup, type FourGrounds, type SetupNumber,
} from '../src/drive-layout/edit-driveline.ts';
import { OneAxleFlow, shaftScales } from '../src/drive-layout/flow-rig.ts';
import { limitG, laneLimit } from '../src/drive-layout/launch-bound.ts';
import { launchCarOf, ownLane } from '../src/drive-layout/launch-car.ts';
import { DiffRig, RIG_STEP, type WheelGround } from '../src/drivetrain/diff-rig.ts';
import { HELICAL_TBR_ESTIMATE, LSD } from '../src/drivetrain/final-drive.ts';
import { buildCarDrive } from '../src/data/car-drive.ts';
import { newOverlayFrame, overlayCarOf, twistEnergyJ } from '../src/drive-layout/overlay-frame.ts';
import { gearboxSpec } from '../src/drivetrain/catalogue.ts';
import { oneAxleDrive } from '../src/drivetrain/driveline.ts';
import { engineById } from '../src/data/engines.ts';
import { buildEngine } from '../src/engine/kinematics.ts';
import { DrivelineModel } from '../src/scene/driveline/model.ts';
import { DrivelineOverlays } from '../src/scene/driveline/overlays.ts';
import { DRIVELINE_PARTS } from '../src/scene/driveline/parts.ts';
import { stateOf } from '../src/shared/state.ts';
import type { RoadSurfaceId } from '../src/vehicle/surface.ts';
import { LAYOUT_PAGE_OF_CAR, LAYOUT_PAGE_OF_VARIANT } from '../src/vehicle/car-systems.ts';
import { wheelEnergy } from '../src/vehicle/wheel.ts';
import { parseRoute } from '../src/shell/routes.ts';
import { compareHref, DRIVETRAIN_CATALOGUE, layoutItemHref, layoutShown } from '../src/ui/drivetrains/catalogue.ts';
import { layoutArticleHtml } from '../src/ui/drivetrains/layout/article.ts';
import { linkedParts, pageLinks } from '../src/ui/drivetrains/layout/links.ts';
import { sceneModule } from '../src/ui/drivetrains/layout/scenes.ts';
import { clutchesOf, shaftsOf } from '../src/ui/drivetrains/layout/stage.ts';
import { stripFigures, stripSvg } from '../src/ui/drivetrains/layout/strip.ts';
import { compareCarOf } from '../src/ui/drivetrains/race.ts';
import { FIRST_LAYOUT, OPEN_LAYOUTS, type OpenLayoutId } from '../src/ui/drivetrains/open-layouts.ts';
import { LAYOUT_ROWS, layoutHref, layoutOfRoute } from '../src/ui/drivetrains/pages.ts';
import type { BodyCarId } from '../src/data/ids.ts';
import { partIn } from '../src/scene/parts-registry.ts';
import { Metres, MetricHp, NewtonMetres, Seconds } from '../src/shared/units.ts';

// The cast-aluminium texture is painted on a canvas; the tests need only the geometry.
const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });

/** The pages of one driven axle, all on the same rig; those of both axles driven have theirs in drive-layout-awd.test.ts. */
const ONE_AXLE = LAYOUT_PAGES.filter((p) => p.group === 'one-axle').map((p) => p.id);
const OPEN = LAYOUT_PAGES.filter((p) => scenesOf(p.id).length > 0).map((p) => p.id);
const carOf = (id: DriveLayoutId): string => layoutPage(id)!.car;
const flowOf = (car: string): OneAxleFlow => new OneAxleFlow(drivelineRecords(car as BodyCarId), { cgHeightM: Metres(cgHeightOf(carById(car)!).m) });
const GT4 = 'porsche-718-cayman-gt4';

describe.each(ONE_AXLE)('the flow of power on the page %s', (id) => {
  it('equals the powers of the solver’s elements within 1 %', () => {
    const rig = flowOf(carOf(id));
    // One wheel on ice and the clutch slipping: every element that can turn power into heat does.
    const slot = rig.axle === 'front' ? 0 : 2;
    rig.apply(editDriveline(rig.setup, { grounds: groundAt(rig.setup, slot, 'ice'), input: 0.7 }, rig.stock));
    rig.go(true);
    rig.advance(Seconds(0.1));
    const { veh } = rig.rig;
    const { solver, bus } = veh;
    const ids = solver.core.elements.ids;
    const k = rig.rig.cd.axle.halfshaftStiffness;
    const held = (): number => solver.kineticEnergy() + [slot, slot + 1].reduce((s, i) => s + twistEnergyJ(NewtonMetres(bus.driveNm[i]!), k), 0);
    let [clutch, device, gears, before] = [0, 0, 0, held()];
    const count = (sign: number): void => {
      ids.forEach((name, e) => {
        if (name === LSD) device += sign * solver.energy[e]!;
        else clutch += sign * solver.energy[e]!;
      });
      gears += sign * solver.lossEnergy;
    };
    count(-1);
    const spinBefore = wheelEnergy(bus, veh.wheelInertia);
    // Whole windows of the meter, so that its averages cover exactly the time between the two counts.
    const seconds = 0.5;
    const window = 0.1;
    const shown = { engine: 0, clutch: 0, device: 0, gears: 0, hubs: 0, stored: 0, spin: 0, tyres: 0, push: 0 };
    let hubs = 0;
    for (let n = 0; n < Math.round(seconds / window); n++) {
      rig.advance(Seconds(window));
      const f = rig.flow;
      const sum = (a: Float64Array): number => a.reduce((s, v) => s + v, 0);
      shown.engine += f.engineW * window;
      shown.clutch += f.clutchW * window;
      shown.device += f.deviceW * window;
      shown.gears += (f.gearboxW + f.finalDriveW) * window;
      shown.hubs += sum(f.wheelW) * window;
      shown.stored += f.storedW * window;
      shown.spin += f.spinW * window;
      shown.tyres += sum(f.tyreW) * window;
      shown.push += sum(f.pushW) * window;
      hubs = sum(f.wheelW);
    }
    count(1);
    const near = (a: number, b: number): void => expect(Math.abs(a - b)).toBeLessThan(0.01 * shown.engine);
    expect(shown.engine).toBeGreaterThan(1000);
    expect(shown.clutch).toBeCloseTo(clutch, 3);
    expect(shown.device).toBeCloseTo(device, 3);
    expect(shown.gears).toBeCloseTo(gears, 3);
    expect(shown.clutch).toBeGreaterThan(0);
    expect(shown.gears).toBeGreaterThan(0);
    if (ids.includes(LSD)) expect(shown.device).toBeGreaterThan(0);
    // What the meter calls stored is what the shafts gained in spin and twist, the damping's little heat with it.
    near(shown.stored, held() - before);
    // At the hubs the power goes to the wheels' spin, the sliding and the push, and to nothing else.
    near(shown.spin, wheelEnergy(bus, veh.wheelInertia) - spinBefore);
    near(shown.hubs, shown.push + shown.tyres + shown.spin);
    expect(hubs).toBeGreaterThan(0);
  });

  it('glows with T·ω of each halfshaft', () => {
    const rig = flowOf(carOf(id));
    rig.go(true);
    rig.advance(Seconds(0.6));
    const { bus } = rig.rig.veh;
    // One window of the meter, 1/60 s, against the average of the solver's own torque times the wheel's speed.
    const own = [0, 0, 0, 0];
    for (let n = 0; n < 50; n++) {
      rig.advance(RIG_STEP);
      for (let i = 0; i < 4; i++) own[i]! += (bus.driveNm[i]! * bus.omega[i]!) / 50;
    }
    const frame = newDrivelineFrame();
    rig.frame(frame);
    const driven = rig.axle === 'front' ? [0, 1] : [2, 3];
    frame.glowWheels.forEach((glow, i) => {
      if (!driven.includes(i)) return expect(glow).toBe(0);
      expect(glow).toBeCloseTo(own[i]! / (rig.fullW / 2), 6);
      expect(glow).toBeGreaterThan(0.05);
    });
    const prop = rig.axle === 'rear' ? frame.glowRear : frame.glowFront;
    if (rig.rig.veh.propshaft >= 0) expect(prop).toBeGreaterThan(frame.glowWheels[driven[0]!]! * 0.9);
    else expect(prop).toBe(0);
  });
});

describe('the rig of the layout pages', () => {
  it('is the differential page’s own rig, bit for bit, while the visitor asks for no input, mass or device', () => {
    const car = 'bmw-m3-e30';
    const a = new DiffRig({ build: (differential) => buildCarDrive(car, { differential }), factory: buildCarDrive(car).axle.differential });
    const b = new DiffRig({ build: (differential) => buildCarDrive(car, { differential }), factory: buildCarDrive(car).axle.differential });
    b.setFreeGround(0, 'dry');
    b.setMass({});
    b.setInput(null);
    for (const rig of [a, b]) {
      rig.setGround(0, 'ice');
      rig.setGrade(0.05);
      rig.go(true);
      rig.advance(Seconds(4));
    }
    expect(stateOf(b.veh)).toEqual(stateOf(a.veh));
  });

  it('lets the clutch pass the torque asked for while it slips, and drives the PDK car in first', () => {
    const rig = flowOf(GT4);
    for (const input of [0.3, 0.6]) {
      rig.apply(editDriveline(rig.setup, { input }, rig.stock));
      rig.restart();
      rig.go(true);
      rig.advance(Seconds(0.7));
      rig.advance(Seconds(0.05));
      const r = rig.readings();
      expect(r.clutchSlips).toBe(true);
      const engineNm = rig.flow.engineW / (rig.fullW / rig.fullNm);
      expect(engineNm / r.inputNm).toBeGreaterThan(0.97);
      expect(engineNm / r.inputNm).toBeLessThan(1.03);
    }
    rig.advance(Seconds(6));
    // First of the PDK at 2000 rpm: 14.15 overall on the 295/30 R20's radius.
    const cd = rig.rig.cd;
    expect(rig.readings().v).toBeCloseTo(((2000 * Math.PI) / 30 / cd.gears[0]!.ratio) * cd.radius[2]!, 1);
  });

  it('loads the GT4’s rear axle most before it moves, and more of it as it pulls away', () => {
    const rig = flowOf(GT4);
    const rest = rig.readings();
    expect(rest.v).toBe(0);
    expect(rest.rearN).toBeGreaterThan(rest.frontN);
    expect(rest.rearN).toBeCloseTo(rest.restRearN, 6);
    rig.go(true);
    rig.advance(Seconds(0.7));
    expect(rig.readings().rearN).toBeGreaterThan(rest.restRearN * 1.1);
  });

  it('holds the car on a grade until it pulls, whichever axle is driven', () => {
    for (const car of [GT4, 'civic-type-r-fk8'] as const) {
      const rig = flowOf(car);
      rig.apply(editDriveline(rig.setup, { grade: 0.2, input: 0.6 }, rig.stock));
      rig.restart();
      rig.go(true);
      let back = 0;
      for (let n = 0; n < 200; n++) {
        rig.advance(Seconds(0.01));
        back = Math.min(back, rig.readings().v);
      }
      expect(back).toBeGreaterThan(-0.15);
      expect(rig.readings().v).toBeGreaterThan(3);
    }
  });

  it('leaves a car with every wheel in the air where it hangs, whatever the grade', () => {
    const rig = flowOf(GT4);
    rig.apply(editDriveline(rig.setup, { grade: 0.3, grounds: ['air', 'air', 'air', 'air'] }, rig.stock));
    rig.go(true);
    rig.advance(Seconds(2));
    expect(rig.readings().v).toBe(0);
    expect(rig.rig.veh.bus.omega[2]).toBeGreaterThan(5);
    // Down on the road again it is on the grade, and the clutch takes it up.
    rig.apply(editDriveline(rig.setup, { grounds: ['dry', 'dry', 'dry', 'dry'] }, rig.stock));
    expect(rig.rig.grade).toBe(0.3);
  });
});

describe('editDriveline', () => {
  const rig = flowOf(GT4);
  const { stock } = rig;

  it('starts from the car as made', () => {
    expect(defOf(stock)).toEqual({ kind: 'plate', lockDrive: 0.3, lockCoast: 0.37 });
    expect(stock.frontShare).toBe(carById(GT4)!.body.frontShare);
    expect(isStock(stock, stock)).toBe(true);
    // Porsche's 30 and 37 per cent as torque bias ratios.
    expect(setupBias(stock)).toBeCloseTo(1.857, 3);
    expect(setupCoastBias(stock)).toBeCloseTo(2.175, 3);
  });

  it('brings a device’s figures back to the stock ones when another device goes in', () => {
    const tuned = editDriveline(stock, { lockDrive: 0.6, preloadNm: NewtonMetres(80) }, stock);
    expect(defOf(tuned)).toEqual({ kind: 'plate', lockDrive: 0.6, lockCoast: 0.37, preloadNm: 80 });
    const open = editDriveline(tuned, { device: 'open' }, stock);
    expect(defOf(open)).toEqual({ kind: 'open' });
    expect(editDriveline(open, { device: 'plate' }, stock)).toEqual(stock);
    // The grade and the grounds are not the device's.
    expect(editDriveline({ ...tuned, grade: 0.2 }, { device: 'locked' }, stock).grade).toBe(0.2);
  });

  it('keeps every figure inside its range and what is no figure as it was', () => {
    for (const key of Object.keys(SETUP_RANGES) as SetupNumber[]) {
      const { min, max } = SETUP_RANGES[key];
      expect(editDriveline(stock, { [key]: 1e9 }, stock)[key]).toBe(max);
      expect(editDriveline(stock, { [key]: -1e9 }, stock)[key]).toBe(min);
      expect(editDriveline(stock, { [key]: Number.NaN }, stock)[key]).toBe(stock[key]);
    }
    const odd = editDriveline(stock, { device: 'magic' as never, grounds: ['dry', 'mud' as never, 'ice', 'dry'] }, stock);
    expect(odd.device).toBe('plate');
    expect(odd.grounds).toEqual(['dry', 'dry', 'ice', 'dry']);
    expect(editDriveline(odd, {}, stock)).toEqual(odd);
  });
});

describe.each(ONE_AXLE)('no control is dead on the page %s', (id) => {
  const car = carOf(id);
  // Each control against the scene it is for: the figures of the page a second into the launch.
  const figures = (setup: DrivelineSetup, seconds: number): number[] => {
    const rig = flowOf(car);
    rig.apply(setup);
    rig.go(true);
    rig.advance(Seconds(seconds));
    const r = rig.readings();
    return [r.v, r.frontN, r.rearN, r.deviceNm, ...rig.flow.wheelW, ...rig.flow.tyreW, rig.flow.clutchW];
  };
  const { stock, axle } = flowOf(car);
  /** The left driven wheel's slot, and the four grounds with these two under the driven pair. */
  const slot = axle === 'front' ? 0 : 2;
  const under = (left: WheelGround, right: WheelGround): FourGrounds => (slot === 0 ? [left, right, 'dry', 'dry'] : ['dry', 'dry', left, right]);
  const split = editDriveline(stock, { grounds: under('ice', 'dry') }, stock);
  const moved = (a: number[], b: number[]): boolean => a.some((v, i) => Math.abs(v - b[i]!) > 0.02 * Math.max(1, Math.abs(v)));

  it.each<[SetupNumber, number, 'open' | 'plate' | 'helical']>([
    ['input', 0.2, 'plate'],
    ['grade', 0.2, 'plate'],
    ['cgHeightM', 0.8, 'plate'],
    ['frontShare', 0.6, 'plate'],
    ['lockDrive', 0.6, 'plate'],
    ['preloadNm', 150, 'plate'],
    ['tbr', 4.5, 'helical'],
  ])('%s', (key, value, device) => {
    // Where the car carries its mass shows in a hard launch on a dry road, the rest with one driven wheel on ice.
    const base = editDriveline(key === 'cgHeightM' || key === 'frontShare' ? editDriveline(stock, { input: 1 }, stock) : split, { device }, stock);
    expect(moved(figures(base, 1), figures(editDriveline(base, { [key]: value }, stock), 1))).toBe(true);
  });

  it('the overrun’s locking value, downhill, where the wheels turn the engine', () => {
    const down = editDriveline(split, { device: 'plate', grade: -0.2, input: 1 }, stock);
    const [asMade, firm] = [down, editDriveline(down, { lockCoast: 0.6 }, stock)].map((setup) => {
      const rig = flowOf(car);
      rig.apply(setup);
      rig.go(true);
      rig.advance(Seconds(4));
      rig.advance(Seconds(0.05));
      expect(rig.flow.engineW).toBeLessThan(-1000);
      const { driveNm } = rig.rig.veh.bus;
      return { ratio: driveNm[slot + 1]! / driveNm[slot]!, v: rig.readings().v, wanted: setupCoastBias(setup) };
    });
    // The pack slips: the wheel that holds brakes the car with its ratio of the torque the wheel on ice has.
    expect(asMade!.ratio).toBeCloseTo(asMade!.wanted, 1);
    expect(firm!.ratio).toBeGreaterThan(asMade!.ratio * 1.3);
    expect(firm!.v).toBeLessThan(asMade!.v - 0.3);
  });

  it('every device and every ground', () => {
    const seen = AXLE_DEVICES.map((device) => figures(editDriveline(split, { device }, stock), 1));
    for (let i = 0; i < seen.length; i++) for (let j = 0; j < i; j++) expect(moved(seen[i]!, seen[j]!), `${AXLE_DEVICES[i]} ${AXLE_DEVICES[j]}`).toBe(true);
    const full = editDriveline(stock, { input: 1 }, stock);
    const grounds = (['dry', 'wet', 'snow', 'ice', 'air'] as const).map((g) => figures({ ...full, grounds: under(g, g) }, 1));
    for (let i = 1; i < grounds.length; i++) expect(moved(grounds[i]!, grounds[i - 1]!), String(i)).toBe(true);
    // The free wheels' ground shows only in what their tyres hold: the overlays' circles.
  });
});

it('every figure of a device is one of the panel’s', () => {
  for (const keys of Object.values(DEVICE_NUMBERS)) for (const key of keys) expect(SETUP_RANGES[key]).toBeDefined();
});

describe('where the weight goes on the pages of one driven axle', () => {
  /** The load on the driven axle over a full launch on a dry road, against its load at rest: the least and the most of it,
   *  and the axle's share of the car's weight, at rest and at the most. */
  const swing = (id: DriveLayoutId): { least: number; most: number; restShare: number; share: number } => {
    const rig = flowOf(carOf(id));
    rig.apply(editDriveline(rig.setup, { input: 1 }, rig.stock));
    rig.go(true);
    const rest = rig.readings();
    const at = rig.axle === 'front' ? rest.restFrontN : rest.restRearN;
    let [least, most] = [Number.POSITIVE_INFINITY, 0];
    for (let n = 0; n < 24; n++) {
      rig.advance(Seconds(0.05));
      const r = rig.readings();
      const now = (rig.axle === 'front' ? r.frontN : r.rearN) / at;
      least = Math.min(least, now);
      most = Math.max(most, now);
    }
    const restShare = at / (rest.restFrontN + rest.restRearN);
    return { least, most, restShare, share: most * restShare };
  };

  it('off the driven axle on the Civic alone, whose bars are the shortest while it accelerates; onto it on the others', () => {
    const { least, most } = swing('fwd');
    expect(least).toBeLessThan(0.9);
    expect(most).toBeLessThan(1);
    for (const id of ['fr', 'mr', 'rr'] as const) {
      const s = swing(id);
      expect(s.most, id).toBeGreaterThan(1.1);
      expect(s.least, id).toBeGreaterThan(1);
    }
  });

  it('most onto the 911’s driven axle, though the Civic’s carries as much of the car before the start', () => {
    const rr = swing('rr');
    expect(rr.restShare).toBeCloseTo(swing('fwd').restShare, 2);
    // The mid-engined car stands on semi-slicks, pulls harder and so moves more weight, but not as much as the 911 carries.
    for (const [id, over] of [['fwd', 0.05], ['fr', 0.05], ['mr', 0.04]] as const) expect(rr.share, id).toBeGreaterThan(swing(id).share + over);
  });

  /** On one tyre for all, for the articles speak of the layouts and the mid-engined car is made on semi-slicks. */
  const boundG = (id: DriveLayoutId, surface: RoadSurfaceId): number => {
    const made = carById(carOf(id))!;
    const car = made.tyre.id === 'semi' ? { ...made, tyre: { ...made.tyre, id: 'street' as const } } : made;
    const own = launchCarOf(car, MetricHp(LAYOUT_CARS[car.id]!.powerHp), { ...factorySetup(car), surface });
    return limitG(own, laneLimit(own, ownLane(car), 0.5));
  };

  it('so the articles’ words hold: the 911 pulls away best of the four, the Civic easier than the E30 on snow, and its lead over a rear-driven twin melts on a dry road', () => {
    for (const surface of ['dry', 'snow'] as const) for (const id of ['fwd', 'fr', 'mr'] as const) expect(boundG('rr', surface), `${id} ${surface}`).toBeGreaterThan(boundG(id, surface));
    expect(boundG('fwd', 'snow')).toBeGreaterThan(boundG('fr', 'snow'));
    // The same car, tyres and weight with its rear axle driven instead.
    const civic = carById(carOf('fwd'))!;
    const lead = (surface: RoadSurfaceId): number => {
      const car = launchCarOf(civic, MetricHp(LAYOUT_CARS[civic.id]!.powerHp), { ...factorySetup(civic), surface });
      return laneLimit(car, 'fwd', 0.5).thrustN / laneLimit(car, 'rwd', 0.5).thrustN;
    };
    expect(lead('snow')).toBeGreaterThan(1.3);
    expect(lead('dry')).toBeLessThan(lead('snow') - 0.2);
  });

  it('and the E30’s limited slip pulls harder than an open differential with one wheel on ice', () => {
    const push = (device: 'plate' | 'open'): number => {
      const rig = flowOf(carOf('fr'));
      rig.apply(editDriveline(rig.setup, { device, input: 1, grounds: ['dry', 'dry', 'ice', 'dry'] }, rig.stock));
      rig.go(true);
      rig.advance(Seconds(3));
      const { fx } = rig.rig.veh.bus;
      return fx[2]! + fx[3]!;
    };
    // (1 + 1.67)/2 of the open one's by the torques; the wheel on ice spins up meanwhile and its tyre holds a little less.
    expect(push('plate') / push('open')).toBeGreaterThan(1.2);
    expect(push('plate') / push('open')).toBeLessThan(1.34);
  });
});

describe('the articles', () => {
  const text = async (id: OpenLayoutId): Promise<string> => {
    const a = await LAYOUT_ROWS[id].article();
    return [a.lead, a.how, a.why, a.car, a.verify, ...a.pros, ...a.cons, ...a.others].map((f) => f()).join(' ');
  };
  const uk = (v: number, digits = 0): string => v.toFixed(digits).replace('.', ',');

  it.each(['fwd', 'fr', 'mr', 'rr'] as const)('%s tells the figures of the records', async (id) => {
    const { car } = drivelineRecords(carOf(id) as BodyCarId);
    const words = await text(id);
    const { stock } = flowOf(car.id);
    expect(words).toContain(`${uk(100 * car.body.frontShare)}:${uk(100 * (1 - car.body.frontShare))}`);
    expect(words).toContain(`${uk(cgHeightOf(car).m, 2)} м`);
    if (stock.device === 'plate') expect(words).toContain(`${uk(setupBias(stock), 2)} раза`);
    else expect(words).toContain(`у моделі ${uk(HELICAL_TBR_ESTIMATE, 1)}`);
    if (id !== 'mr') expect(words).toContain(`${LAYOUT_CARS[car.id]!.powerHp} к. с.`);
  });

  it('name the Ukrainian cars of their kinds, quoted by the plants’ manuals', async () => {
    expect(await text('fwd')).toContain('ЗАЗ-1102 «Таврія»');
    const rr = await text('rr');
    expect(rr).toContain('ЗАЗ-968М');
    expect(rr).toContain('За заводським посібником з експлуатації (1984)');
    expect(rr).toMatch(/38 % і 62 %/);
    for (const id of OPEN_LAYOUTS) {
      const article = await LAYOUT_ROWS[id].article();
      expect(`${await text(id)} ${linksIn(article.sources).join(' ')}`, id).not.toMatch(/рул[ьеё]|рулём|zr\.ru|журнал/i);
    }
  });
});

describe('the pages and their addresses', () => {
  it('open exactly the layouts that have a scene, in the registry’s order', () => {
    expect([...OPEN_LAYOUTS]).toEqual(OPEN);
    expect(Object.keys(LAYOUT_ROWS)).toEqual(OPEN);
    expect(OPEN).toContain(FIRST_LAYOUT);
  });

  it('every scene shown has its module, so ?s= never opens an empty page', () => {
    for (const id of OPEN) for (const scene of scenesOf(id)) expect(sceneModule(scene, id), `${id} ${scene}`).toBeDefined();
  });

  it('read the page and the car, and give an unknown car the page’s own', () => {
    expect(layoutOfRoute(parseRoute('#/drivetrains/mr'))).toEqual({ id: 'mr', car: GT4 });
    expect(layoutOfRoute(parseRoute(`#/drivetrains/mr/${GT4}`))).toEqual({ id: 'mr', car: GT4 });
    expect(layoutOfRoute(parseRoute('#/drivetrains/mr/bmw-m3-e30'))).toEqual({ id: 'mr', car: GT4 });
    expect(layoutOfRoute(parseRoute('#/drivetrains/nothing'))).toBeNull();
    expect(layoutHref('mr', GT4)).toBe('#/drivetrains/mr');
  });

  it('take every page with its own car named or not', () => {
    for (const id of OPEN_LAYOUTS) {
      const car = carOf(id);
      expect(layoutOfRoute(parseRoute(layoutHref(id)))).toEqual({ id, car });
      expect(layoutOfRoute(parseRoute(`#/drivetrains/${id}/${car}?s=flow`))).toEqual({ id, car });
    }
    expect(ONE_AXLE.every((id) => (OPEN_LAYOUTS as readonly string[]).includes(id))).toBe(true);
  });

  it('are the ones the shell knows before the section’s data: the page of each car of the site’s own layouts', () => {
    expect(LAYOUT_PAGE_OF_CAR).toEqual(Object.fromEntries(OPEN_LAYOUTS.map((id) => [carOf(id), id])));
    expect(LAYOUT_PAGE_OF_VARIANT).toEqual(Object.fromEntries(LAYOUT_PAGES.flatMap((p) => p.variants.map((car) => [car, p.id]))));
  });

  it('take over the old addresses of the gearboxes’ page of the four-wheel drives', () => {
    const at = (hash: string) => {
      const route = parseRoute(hash);
      expect(route.section, hash).toBe('drivetrains');
      return { ...layoutOfRoute(route)!, query: route.query };
    };
    const [sti, yaris, lc] = ['subaru-wrx-sti-va', 'toyota-gr-yaris', 'toyota-land-cruiser-100'] as const;
    expect(at('#/gearboxes/awd')).toEqual({ id: 'centre-lsd', car: sti, query: {} });
    expect(at(`#/gearboxes/awd/${sti}`)).toEqual({ id: 'centre-lsd', car: sti, query: {} });
    expect(at(`#/gearboxes/awd/${yaris}`)).toEqual({ id: 'hang-on', car: yaris, query: {} });
    expect(at(`#/gearboxes/awd/${lc}`)).toEqual({ id: 'full-time', car: lc, query: {} });
    expect(at('#/gearboxes/awd/nothing')).toEqual({ id: 'centre-lsd', car: sti, query: {} });
    // The demonstration is the scene now, on the page of the car it was opened on; the way back to the car stays.
    expect(at('#/gearboxes/awd?demo=ice')).toEqual({ id: 'centre-lsd', car: sti, query: { s: 'ice' } });
    expect(at(`#/gearboxes/awd/${lc}?demo=ice&m=table&car=${sti}&ret=car`)).toEqual({ id: 'full-time', car: lc, query: { s: 'ice', car: sti, ret: 'car' } });
    expect(at(`#/gearboxes/awd/${yaris}?m=table&t=real`).query).toEqual({ t: 'real' });
  });

  it('the catalogue leads to a layout’s page when it is open and to the comparison until then', () => {
    const items = DRIVETRAIN_CATALOGUE.items();
    for (const item of items) {
      const id = item.id as DriveLayoutId;
      expect(item.href).toBe(OPEN.includes(id) ? layoutHref(id) : compareHref(carOf(id) as BodyCarId));
      expect(item.href).toBe(layoutItemHref(id));
      expect(DRIVETRAIN_CATALOGUE.locate(parseRoute(item.href!))?.item).toBe(id);
    }
    // Two groups: one driven axle, then both.
    expect(new Set(items.map((i) => i.group?.())).size).toBe(2);
  });

  it('a layout with neither a page nor a car in the comparison is linked from nowhere: its link would open another car', () => {
    for (const { id, car } of LAYOUT_PAGES) {
      const at = parseRoute(layoutItemHref(id));
      const opens = at.page === 'compare' ? compareCarOf(at.query) : layoutOfRoute(at)!.car;
      expect(layoutShown(id), id).toBe(opens === car);
    }
  });
});

describe.each(ONE_AXLE)('the page %s', (id) => {
  const records = drivelineRecords(carOf(id) as BodyCarId);

  it('stands its driveline in the car with the overlays on its own shafts, wheels and clutch', () => {
    const engine = buildEngine(engineById(records.car.engine)!);
    const model = new DrivelineModel({ car: records.car, driveline: records.driveline, engine, gearbox: gearboxSpec(records.gearbox) }, { quality: 'low' });
    const { plan } = model;
    const scales = shaftScales(oneAxleDrive(records));
    const shafts = shaftsOf(plan, scales.fullNm, scales.stiffness);
    const flow = flowOf(carOf(id));
    const car = overlayCarOf(records.car, shafts, clutchesOf(plan, engine));
    const overlay = newOverlayFrame(car);
    const pose = newDrivelineFrame();
    flow.go(true);
    flow.advance(Seconds(0.5));
    // A shaft more or less than the rig writes would leave a label without its torque.
    flow.overlay(overlay);
    flow.frame(pose);
    expect(shafts.map((s) => s.id)).toHaveLength(overlay.shaftNm.length);
    expect(Math.abs(overlay.shaftNm[0]!)).toBeGreaterThan(100);
    model.update(pose);
    const overlays = new DrivelineOverlays(car).seat('gearbox', plan.midX);
    overlays.update(overlay);
    expect(overlays.labels.map((l) => l.torqueNm)).toEqual([...overlay.shaftNm]);
    // The device sits between the driven wheels, the clutch between the engine and the gearbox: both inside the wheelbase or just past the axle.
    for (const { at } of car.clutches) expect(at[0]).toBeLessThan(0.5);
    overlays.dispose();
    model.dispose();
  });

  it('has an article with its sources, and links that open', async () => {
    const article = await LAYOUT_ROWS[id as keyof typeof LAYOUT_ROWS].article();
    const links = pageLinks(records);
    const html = layoutArticleHtml({ article, records, stock: flowOf(carOf(id)).stock, links, compareHref: compareHref(carOf(id) as BodyCarId) });
    expect(article.sources.length).toBeGreaterThan(0);
    for (const { href } of links) expect(parseRoute(href).section).not.toBe('not-found');
    for (const other of article.seeAlso) expect(html.includes(`href="${layoutItemHref(other).replaceAll('&', '&amp;')}"`), other).toBe(layoutShown(other));
    expect(html).not.toMatch(/undefined|NaN/);
    for (const [key, part] of Object.entries(linkedParts(links))) {
      expect(part.text, key).toContain('<a href="#/');
      if (key.startsWith('drv.')) expect(partIn(DRIVELINE_PARTS, key), key).toBeDefined();
    }
    // The propshaft leads to the differentials' page only from the car that page shows it on.
    expect('drv.prop-rear' in linkedParts(links)).toBe(id === 'fr');
  });
});

describe('the strip of power', () => {
  const size = { width: 700, height: 170 };
  const names = ['RL', 'RR'] as const;
  const figuresOf = (change: Partial<DrivelineSetup>, seconds: number) => {
    const rig = flowOf(GT4);
    rig.apply(editDriveline(rig.setup, change, rig.stock));
    rig.go(true);
    rig.advance(Seconds(seconds));
    return { rig, figures: stripFigures(rig.flow, [2, 3]) };
  };

  it('carries the powers of the meter from node to node, each less what is lost before it', () => {
    const { rig, figures } = figuresOf({ grounds: ['dry', 'dry', 'ice', 'dry'] }, 0.4);
    const [engine, gearbox, axle, wheels] = figures.nodes;
    expect(engine!.w).toBe(rig.flow.engineW);
    expect(gearbox!.w).toBeCloseTo(engine!.w - engine!.loss.w, 6);
    expect(axle!.w).toBeCloseTo(gearbox!.w - gearbox!.loss.w, 6);
    // The axle's friction and the spin of what turns: nothing else stands between the axle and the hubs.
    expect(wheels!.w).toBeCloseTo(axle!.w - axle!.loss.w - rig.flow.storedW, 3);
    expect(figures.wheels[0].w + figures.wheels[1].w).toBeCloseTo(wheels!.w, 6);
    expect(figures.wheels[0].slideW).toBeGreaterThan(figures.wheels[1].slideW);
  });

  it('draws every state without a broken number, the power running back too', () => {
    const { rig, figures } = figuresOf({}, 0.5);
    const back = { ...figures, nodes: figures.nodes.map((n) => ({ ...n, w: -Math.abs(n.w) })), wheels: figures.wheels.map((w) => ({ ...w, w: -Math.abs(w.w) })) as typeof figures.wheels };
    const still = stripFigures(flowOf(GT4).flow, [2, 3]);
    for (const f of [figures, back, still]) {
      const svg = stripSvg(f, rig.fullW, size, names);
      expect(svg).not.toMatch(/NaN|undefined|Infinity/);
      for (const [, x] of svg.matchAll(/ x="([-\d.]+)"/g)) expect(Number(x)).toBeLessThanOrEqual(size.width);
    }
    expect(stripSvg(back, rig.fullW, size, names)).toContain('dlp-strip-back');
    expect(stripSvg(figures, rig.fullW, size, names)).not.toContain('dlp-strip-back');
  });
});
