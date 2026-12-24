// The pages of a car with both axles driven (stage V7a): the scene 'Power flow' shows the powers the solver has, the
// panel's setup stays inside its ranges and comes back to the car as made, and no control of the panel is dead.
import { describe, expect, it, vi } from 'vitest';
import { centreLevelsOf } from '../src/data/centre-levels.ts';
import { cgHeightOf, layoutPage, type DriveLayoutId } from '../src/data/drive-layouts.ts';
import { carEngineSpec } from '../src/data/car-engine.ts';
import { buildTwoAxleDrive, drivelineRecords } from '../src/data/driveline-drive.ts';
import { FOUR_CLUTCHES, fourShaftScales, TwoAxleFlow, type FourFlowReadings } from '../src/drive-layout/awd-flow.ts';
import { newDrivelineFrame } from '../src/drive-layout/driveline-frame.ts';
import { centreHold, FOUR_AXLE_DEVICES, FOUR_RANGES, nominalSplit, shownNumbers, type FourNumber, type FourWheelSetup } from '../src/drive-layout/edit-awd.ts';
import { editDriveline, isStock, type DrivelineChange, type DrivelineSetup, type FourGrounds } from '../src/drive-layout/edit-driveline.ts';
import { newOverlayFrame, overlayCarOf, twistEnergyJ } from '../src/drive-layout/overlay-frame.ts';
import { AwdRig } from '../src/drivetrain/awd-rig.ts';
import { gearboxSpec } from '../src/drivetrain/catalogue.ts';
import { levelNm } from '../src/drivetrain/control/centre-level.ts';
import { CLUTCH } from '../src/drivetrain/core.ts';
import { twoAxleDrive } from '../src/drivetrain/driveline.ts';
import { buildEngine } from '../src/engine/kinematics.ts';
import { DrivelineModel } from '../src/scene/driveline/model.ts';
import { DrivelineOverlays } from '../src/scene/driveline/overlays.ts';
import { DRIVELINE_PARTS } from '../src/scene/driveline/parts.ts';
import { parseRoute } from '../src/shell/routes.ts';
import { layoutArticleHtml } from '../src/ui/drivetrains/layout/article.ts';
import { shaftText } from '../src/ui/drivetrains/layout/awd-figures.ts';
import { fourStrip, fourStripLabel, fourStripSvg } from '../src/ui/drivetrains/layout/awd-strip.ts';
import { linkedParts, pageLinks } from '../src/ui/drivetrains/layout/links.ts';
import { clutchesOf, shaftsOf } from '../src/ui/drivetrains/layout/stage.ts';
import { LAYOUT_ROWS } from '../src/ui/drivetrains/pages.ts';
import { wheelEnergy } from '../src/vehicle/wheel.ts';
import type { BodyCarId } from '../src/data/ids.ts';
import { partIn } from '../src/scene/parts-registry.ts';
import { Metres, NewtonMetres, Seconds } from '../src/shared/units.ts';

// The cast-aluminium texture is painted on a canvas; the tests need only the geometry.
const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });

const PAGES = ['part-time', 'full-time', 'centre-lsd', 'hang-on', 'hang-on-rear', 'vectoring'] as const satisfies readonly DriveLayoutId[];
type Page = (typeof PAGES)[number];
/** The levels of the STI's centre lock, the ones its drive and its lift have. */
const LEVELS = centreLevelsOf('subaru-wrx-sti-va')!;
const carOf = (id: Page): string => layoutPage(id)!.car;
const flowOf = (id: Page): TwoAxleFlow => {
  const records = drivelineRecords(carOf(id) as BodyCarId);
  return new TwoAxleFlow(records, { cgHeightM: Metres(cgHeightOf(records.car).m), levels: centreLevelsOf(records.car.id) });
};
/** The rig of the page with a change made, going. */
const going = (id: Page, change: DrivelineChange, seconds = 0): TwoAxleFlow => {
  const rig = flowOf(id);
  rig.apply(editDriveline(rig.setup, change, rig.stock));
  rig.go(true);
  if (seconds > 0) rig.advance(Seconds(seconds));
  return rig;
};
const total = (a: ArrayLike<number>): number => Array.from(a).reduce((s, v) => s + v, 0);
const FRONT_ON_ICE: FourGrounds = ['ice', 'ice', 'dry', 'dry'];
const DIAGONAL: FourGrounds = ['air', 'dry', 'dry', 'air'];

describe.each(PAGES)('the flow of power on the page %s', (id) => {
  // The clutch and the centre slip, a wheel past its axle's device runs away and the brakes hold it: what can turn power into heat does.
  const slipping: Record<Page, { grounds: FourGrounds; input: number; four: Partial<FourWheelSetup> }> = {
    'part-time': { grounds: ['ice', 'dry', 'ice', 'dry'], input: 0.4, four: { centre: 'locked', rearDevice: 'plate' } },
    'full-time': { grounds: ['ice', 'ice', 'ice', 'dry'], input: 0.7, four: { centre: 'torsen' } },
    'centre-lsd': { grounds: ['ice', 'dry', 'air', 'dry'], input: 0.3, four: { level: 1, frontDevice: 'plate', rearDevice: 'open' } },
    'hang-on': { grounds: ['ice', 'dry', 'air', 'dry'], input: 0.7, four: { frontDevice: 'plate', couplingNm: NewtonMetres(50) } },
    'hang-on-rear': { grounds: ['dry', 'air', 'ice', 'dry'], input: 0.7, four: { centre: 'viscous', rearDevice: 'plate' } },
    vectoring: { grounds: ['ice', 'dry', 'air', 'dry'], input: 0.7, four: { frontDevice: 'plate', lead: 0.08 } },
  };

  it('equals the powers of the solver’s elements within 1 %', () => {
    const { four, ...road } = slipping[id];
    const rig = going(id, { ...road, four: { ...four, edl: true } }, 0.1);
    const { veh } = rig.rig;
    const { solver, bus } = veh;
    const { ids } = solver.core.elements;
    const axles = [rig.rig.ad.front, rig.rig.ad.rear];
    const held = (): number => solver.kineticEnergy() + [0, 1, 2, 3].reduce((s, i) => s + twistEnergyJ(NewtonMetres(bus.driveNm[i]! / (axles[i >> 1]!.hubRatio ?? 1)), axles[i >> 1]!.halfshaftStiffness), 0);
    let [clutch, device, centre, gears, before] = [0, 0, 0, 0, held()];
    const count = (sign: number): void => {
      ids.forEach((name, e) => {
        const joules = sign * solver.energy[e]!;
        if (name === CLUTCH) clutch += joules;
        else if (/^(front|rear)-/.test(name)) device += joules;
        else centre += joules;
      });
      gears += sign * solver.lossEnergy;
    };
    count(-1);
    const spinBefore = wheelEnergy(bus, veh.wheelInertia);
    // Whole windows of the meter, so that its averages cover exactly the time between the two counts.
    const window = 0.1;
    const shown = { engine: 0, clutch: 0, centre: 0, device: 0, gears: 0, hubs: 0, stored: 0, spin: 0, tyres: 0, push: 0, brakes: 0, axles: 0, finals: 0 };
    for (let n = 0; n < 8; n++) {
      rig.advance(Seconds(window));
      const f = rig.flow;
      shown.engine += f.engineW * window;
      shown.clutch += f.clutchW * window;
      shown.centre += f.centreW * window;
      shown.device += f.deviceW * window;
      shown.gears += (f.gearboxW + f.finalDriveW) * window;
      shown.finals += (f.finalDriveW - total(f.axleFinalW)) * window;
      shown.hubs += total(f.wheelW) * window;
      shown.axles += (f.deviceW - total(f.axleDeviceW)) * window;
      shown.stored += f.storedW * window;
      shown.spin += f.spinW * window;
      shown.tyres += total(f.tyreW) * window;
      shown.push += total(f.pushW) * window;
      shown.brakes += total(f.brakeW) * window;
    }
    count(1);
    const near = (a: number, b: number): void => expect(Math.abs(a - b)).toBeLessThan(0.01 * shown.engine);
    expect(shown.engine).toBeGreaterThan(1000);
    expect(shown.clutch).toBeCloseTo(clutch, 3);
    // A viscous coupling heats its fluid and no plates: the solver keeps no count of it, and the balance of what is stored holds it to the rest.
    if (four.centre !== 'viscous') expect(shown.centre).toBeCloseTo(centre, 3);
    expect(shown.device).toBeCloseTo(device, 3);
    expect(shown.gears).toBeCloseTo(gears, 3);
    expect(shown.finals).toBeCloseTo(0, 6);
    expect(shown.axles).toBeCloseTo(0, 6);
    // The Land Cruiser's axles have nothing that slips, and a dog between the axles holds or is out; the Focus RS has a plain shaft there.
    const idle = { 'full-time': 'device', 'part-time': 'centre', vectoring: 'centre' } as Partial<Record<Page, string>>;
    for (const part of ['clutch', 'centre', 'device', 'gears', 'brakes'] as const) if (part !== idle[id]) expect(shown[part], part).toBeGreaterThan(1);
    // What the meter calls stored is what the shafts gained in spin and twist, the damping's little heat with it.
    near(shown.stored, held() - before);
    // At the hubs the power goes to the wheels' spin, the brakes, the sliding and the push, and to nothing else.
    near(shown.spin, wheelEnergy(bus, veh.wheelInertia) - spinBefore);
    near(shown.hubs, shown.push + shown.tyres + shown.spin + shown.brakes);
  });

  it('stands its driveline in the car with the overlays on its own shafts, wheels and clutches', () => {
    const records = drivelineRecords(carOf(id) as BodyCarId);
    const engine = buildEngine(carEngineSpec(records.car.engine)!);
    const model = new DrivelineModel({ car: records.car, driveline: records.driveline, engine, gearbox: gearboxSpec(records.gearbox) }, { quality: 'low' });
    const { plan } = model;
    const scales = fourShaftScales(twoAxleDrive(records));
    const shafts = shaftsOf(plan, scales.fullNm, scales.stiffness);
    const clutches = clutchesOf(plan, engine, records.driveline);
    expect(clutches.map((c) => c.id)).toEqual([...FOUR_CLUTCHES, ...(id === 'vectoring' ? ['rear-side-clutch-left', 'rear-side-clutch-right'] : [])]);
    const rig = flowOf(id);
    rig.props = plan.shafts.map((s) => s.axle);
    const car = overlayCarOf(records.car, shafts, clutches);
    const overlay = newOverlayFrame(car);
    const pose = newDrivelineFrame();
    rig.go(true);
    rig.advance(Seconds(0.8));
    rig.overlay(overlay);
    rig.frame(pose);
    // The halfshafts first, then the shafts the picture has: a shaft more or less would leave a label without its torque.
    expect(shafts.map((s) => s.id)).toEqual(['front-left', 'front-right', 'rear-left', 'rear-right', ...rig.props.map((axle) => `prop-${axle}`)]);
    expect(overlay.shaftNm).toHaveLength(shafts.length);
    const readings = rig.readings() as FourFlowReadings;
    // The overlay reads the torque the step applied, the readings the shaft's own after it: a step's twist apart.
    rig.props.forEach((axle, k) => expect(overlay.shaftNm[4 + k]).toBeCloseTo(axle === 'front' ? readings.frontNm : readings.rearNm, 1));
    model.update(pose);
    const overlays = new DrivelineOverlays(car).seat('gearbox', plan.midX);
    overlays.update(overlay);
    expect(overlays.labels.map((l) => l.torqueNm)).toEqual([...overlay.shaftNm]);
    overlays.dispose();
    model.dispose();
  });

  it('has an article with its sources, and links that open', async () => {
    const records = drivelineRecords(carOf(id) as BodyCarId);
    const article = await LAYOUT_ROWS[id].article();
    const links = pageLinks(records);
    const html = layoutArticleHtml({ article, records, stock: flowOf(id).stock, links, compareHref: null });
    expect(article.sources.length).toBeGreaterThan(0);
    for (const { href } of links) expect(parseRoute(href).section).not.toBe('not-found');
    expect(html).not.toMatch(/undefined|NaN/);
    for (const [key, part] of Object.entries(linkedParts(links))) {
      expect(part.text, key).toContain('<a href="#/');
      if (key.startsWith('drv.')) expect(partIn(DRIVELINE_PARTS, key), key).toBeDefined();
    }
  });
});

describe('the rig of these pages', () => {
  it('is the demonstration’s own, bit for bit, while the visitor asks for no input, mass or level', () => {
    // The section of the gearboxes demonstrates these three; the 911 is this section's own.
    for (const id of ['full-time', 'centre-lsd', 'hang-on'] as const) {
      const car = carOf(id);
      const [a, b] = [0, 1].map(() => new AwdRig({ build: (o) => buildTwoAxleDrive(car as BodyCarId, o) })) as [AwdRig, AwdRig];
      b.setMass({});
      b.setInput(null);
      b.setCentreLevel(0);
      b.setBrakeControl(null);
      for (const rig of [a, b]) {
        rig.setGround(0, 'ice');
        rig.setGrade(0.05);
        rig.go(true);
        rig.advance(Seconds(4));
      }
      expect(b.readings(), id).toEqual(a.readings());
    }
  });

  it('steps the two clutches of the Focus RS straight on: shares alike, more to the rear while the front spins, and their heat on their wheels', () => {
    const dry = going('vectoring', { input: 0.6 }, 1);
    const ice = going('vectoring', { input: 0.6, grounds: FRONT_ON_ICE }, 1);
    const rearOf = (rig: TwoAxleFlow): number => {
      const r = rig.readings() as FourFlowReadings;
      return r.rearNm / (r.frontNm + r.rearNm);
    };
    const [left, right] = (dry.readings() as FourFlowReadings).sideNm!;
    expect(left).toBeGreaterThan(100);
    expect(left).toBeCloseTo(right, 6);
    expect(rearOf(dry)).toBeGreaterThan(0.2);
    expect(rearOf(dry)).toBeLessThan(0.7);
    expect(rearOf(ice)).toBeGreaterThan(rearOf(dry));
    const pose = newDrivelineFrame();
    ice.frame(pose);
    expect(pose.sideClutches![2]).toBeGreaterThan(0.1);
    const f = newOverlayFrame({ shafts: [], clutches: Array.from({ length: FOUR_CLUTCHES.length + 2 }) as never });
    // Eight per cent of lead is more than the tyres can creep: the clutches slip, and what they burn is theirs, not the unit's.
    const hot = going('vectoring', { input: 1, four: { lead: 0.08 } }, 1);
    hot.props = [];
    hot.overlay(f);
    expect(f.clutchW[4]! + f.clutchW[5]!).toBeGreaterThan(100);
    expect(f.clutchW[3]).toBe(0);
    // No device goes in the place of the clutches, or between the axles.
    const { stock } = dry;
    expect(editDriveline(stock, { four: { rearDevice: 'open', centre: 'open' } }, stock)).toEqual(stock);
  });

  it('lets a faster shaft drive a slower one and never the other way', () => {
    // The GR Yaris on ice in front: the coupling takes torque back; the STI's clutch and the Torsen do the same.
    for (const [id, four] of [['hang-on', { couplingNm: NewtonMetres(300) }], ['centre-lsd', { level: 2 }], ['full-time', { centre: 'torsen' }]] as const) {
      const r = going(id, { grounds: FRONT_ON_ICE, input: 1, four }, 1).readings() as FourFlowReadings;
      expect(r.frontOmega, id).toBeGreaterThan(r.rearOmega + 1);
      expect(r.centreNm, id).toBeGreaterThan(40);
      expect(r.rearNm, id).toBeGreaterThan(r.frontNm);
    }
  });

  it('holds the car on a hill until the drive pulls more than the hill, and three seconds at the most', () => {
    // What the rear tyres hold the car with while they stand on the brakes is no pull of the drive.
    const start = (id: Page, change: DrivelineChange): { least: number; heldS: number; rig: TwoAxleFlow } => {
      const rig = flowOf(id);
      rig.apply(editDriveline(rig.setup, { input: 1, grade: 0.3, ...change }, rig.stock));
      // Standing on the hill first, as on the page: its weight settles into the tyres.
      rig.advance(Seconds(0.5));
      rig.go(true);
      let [least, heldS] = [0, 0];
      for (let n = 0; n < 400; n++) {
        rig.advance(Seconds(0.01));
        const r = rig.readings();
        least = Math.min(least, r.v);
        if (r.held) heldS += 0.01;
      }
      return { least, heldS, rig };
    };
    for (const id of ['centre-lsd', 'hang-on'] as const) {
      const { least, heldS, rig } = start(id, {});
      expect(least, id).toBeGreaterThan(-0.1);
      expect(heldS, id).toBeGreaterThan(0.2);
      expect(heldS, id).toBeLessThan(1.5);
      expect(rig.readings().v, id).toBeGreaterThan(3);
    }
    // Free centre gears with the front on ice never pull that much: the brakes let go on time, and the car runs back.
    const back = start('centre-lsd', { grounds: FRONT_ON_ICE });
    expect(back.heldS).toBeCloseTo(3, 1);
    expect(back.rig.readings().v).toBeLessThan(-0.5);
  });

  it('starts from rest in the other range, and as many times slower at the same engine speed', () => {
    const rig = going('full-time', {}, 5);
    const high = rig.readings().v;
    rig.apply(editDriveline(rig.setup, { four: { range: 'low' } }, rig.stock));
    expect(rig.readings().v).toBeLessThan(0.05);
    rig.advance(Seconds(5));
    const { transfer } = rig.rig.ad.awd;
    // Both roll at the engine's 2000 rpm in first by then.
    expect(high / rig.readings().v).toBeCloseTo(transfer!.low / transfer!.high, 1);
  });

  it('leaves a car with every wheel in the air where it hangs, whatever the grade', () => {
    const rig = going('hang-on', { grade: 0.3, grounds: ['air', 'air', 'air', 'air'] }, 2);
    expect(rig.readings().v).toBe(0);
    expect(rig.rig.veh.bus.omega[0]).toBeGreaterThan(5);
  });
});

describe('the strip of power of two axles', () => {
  const size = { width: 700, height: 170 };
  const names = ['FL', 'FR', 'RL', 'RR'];

  it('carries the powers of the meter from node to node, each less what is lost before it', () => {
    for (const id of PAGES) {
      const { flow } = going(id, { grounds: FRONT_ON_ICE }, 0.6);
      const s = fourStrip(flow);
      const [engine, gearbox, centre] = s.trunk;
      expect(gearbox!.w).toBeCloseTo(engine!.w - engine!.loss.w, 6);
      expect(centre!.w).toBeCloseTo(gearbox!.w - gearbox!.loss.w, 6);
      // Past the centre only its friction and what the turning parts store stand before the two axles' own nodes.
      expect(Math.abs(centre!.w - centre!.loss.w - s.axles[0] - s.axles[1])).toBeLessThan(0.25 * engine!.w);
      expect(total(s.wheels.map((w) => w.w))).toBeCloseTo(total(flow.wheelW) - total(flow.brakeW), 6);
    }
  });

  it('draws every state without a broken number, the power running back too', () => {
    const rig = going('centre-lsd', { grounds: FRONT_ON_ICE }, 0.6);
    const s = fourStrip(rig.flow);
    const minus = (w: number): number => -Math.abs(w);
    const back = { ...s, trunk: s.trunk.map((n) => ({ ...n, w: minus(n.w) })), axles: s.axles.map(minus) as [number, number], wheels: s.wheels.map((w) => ({ ...w, w: minus(w.w) })) as typeof s.wheels };
    for (const f of [s, back, fourStrip(flowOf('hang-on').flow)]) {
      const svg = fourStripSvg(f, rig.fullW, size, names);
      expect(svg).not.toMatch(/NaN|undefined|Infinity/);
      for (const [, x] of svg.matchAll(/ x="([-\d.]+)"/g)) expect(Number(x)).toBeLessThanOrEqual(size.width);
      for (const [, y] of svg.matchAll(/ y="([-\d.]+)"/g)) expect(Number(y)).toBeLessThanOrEqual(size.height);
      expect(fourStripLabel(f)).not.toMatch(/NaN|undefined/);
    }
    expect(fourStripSvg(back, rig.fullW, size, names)).toContain('dlp-strip-back');
    expect(fourStripSvg(s, rig.fullW, size, names)).not.toContain('dlp-strip-back');
  });
});

describe('the setup of the four-wheel drives', () => {
  const stockOf = (id: Page): DrivelineSetup => flowOf(id).stock;

  it('starts from the car as made', () => {
    const [luaz, lc, sti, yaris] = PAGES.map((id) => stockOf(id).four!) as [FourWheelSetup, FourWheelSetup, FourWheelSetup, FourWheelSetup];
    // Its rear axle out: two driven wheels until the driver engages it.
    expect(luaz).toMatchObject({ centre: 'open', creeper: false, rearLock: false, edl: false });
    expect(luaz.car).toMatchObject({ modes: ['open', 'locked'], partTime: true, creeper: true, rearLock: true, lowRange: false, levels: null });
    expect(nominalSplit(luaz)).toBeNull();
    expect(lc).toMatchObject({ centre: 'open', split: 0.5, frontDevice: 'open', rearDevice: 'open', range: 'high', edl: false });
    expect(lc.car).toMatchObject({ lowRange: true, levels: null });
    expect(sti).toMatchObject({ centre: 'open', split: 0.41, level: 0, frontDevice: 'helical', rearDevice: 'helical' });
    // The STI locks by the top level of its dial, not by a mode of its own.
    expect(sti.car).toMatchObject({ lowRange: false, levels: LEVELS });
    expect(sti.car.modes).not.toContain('locked');
    expect(yaris).toMatchObject({ centre: 'coupling', couplingNm: 1300, frontDevice: 'open', rearDevice: 'open' });
    expect(nominalSplit(sti)).toBe(0.41);
    expect(nominalSplit(yaris)).toBeNull();
    for (const id of PAGES) expect(isStock(stockOf(id), stockOf(id))).toBe(true);
  });

  it('keeps every figure inside its range and what is no figure as it was', () => {
    for (const id of PAGES) {
      const stock = stockOf(id);
      const edit = (four: Partial<FourWheelSetup>): FourWheelSetup => editDriveline(stock, { four }, stock).four!;
      for (const key of Object.keys(FOUR_RANGES) as FourNumber[]) {
        const { min, max } = FOUR_RANGES[key];
        const fixed = (key === 'level' && id !== 'centre-lsd') || (key === 'split' && (id === 'hang-on' || id === 'hang-on-rear' || id === 'part-time'));
        expect(edit({ [key]: 1e9 })[key], `${id} ${key}`).toBe(fixed ? stock.four![key] : max);
        expect(edit({ [key]: -1e9 })[key], `${id} ${key}`).toBe(fixed ? stock.four![key] : min);
        expect(edit({ [key]: Number.NaN })[key], `${id} ${key}`).toBe(stock.four![key]);
      }
      const odd = editDriveline(stock, { four: { centre: 'magic' as never, control: 'magic' as never, frontDevice: 'magic' as never, range: 'magic' as never, edl: 'yes' as never } }, stock);
      expect(odd).toEqual(stock);
      expect(editDriveline(odd, {}, stock)).toEqual(odd);
    }
    expect(editDriveline(stockOf('hang-on'), { four: { range: 'low' } }, stockOf('hang-on')).four!.range).toBe('high');
    expect(editDriveline(stockOf('hang-on'), { four: { centre: 'torsen' } }, stockOf('hang-on')).four!.centre).toBe('coupling');
  });

  it('takes the creeper only with the rear axle in, and the lock only in the differential that has it', () => {
    const stock = stockOf('part-time');
    const edit = (four: Partial<FourWheelSetup>): FourWheelSetup => editDriveline(stock, { four }, stock).four!;
    expect(edit({ creeper: true }).creeper).toBe(false);
    expect(edit({ creeper: true, centre: 'locked' }).creeper).toBe(true);
    expect(edit({ rearLock: true, rearDevice: 'plate' }).rearLock).toBe(false);
    expect(edit({ centre: 'torsen' }).centre).toBe('open');
    // The levers are the driver's: the car is still the one it was made as.
    expect(isStock(editDriveline(stock, { four: { centre: 'locked', creeper: true, rearLock: true } }, stock), stock)).toBe(true);
    const others = stockOf('full-time');
    expect(editDriveline(others, { four: { creeper: true, rearLock: true } }, others)).toEqual(others);
  });

  it('brings the figures of the centre back to the stock ones when another device goes in', () => {
    const stock = stockOf('centre-lsd');
    const tuned = editDriveline(stock, { four: { level: 4, split: 0.5 }, grade: 0.1 }, stock);
    expect(isStock(tuned, stock)).toBe(false);
    const coupling = editDriveline(tuned, { four: { centre: 'coupling' } }, stock);
    expect(coupling.four).toMatchObject({ level: 0, split: 0.41 });
    expect(coupling.grade).toBe(0.1);
    expect(isStock(editDriveline(coupling, { four: { centre: 'open' } }, stock), stock)).toBe(true);
  });

  it('keeps the lead of the hung axle when another coupling goes in: it is in the final drive, not in the coupling', () => {
    const stock = stockOf('hang-on-rear');
    const tuned = editDriveline(stock, { four: { overspeed: 0.03, couplingNm: NewtonMetres(200) } }, stock);
    const viscous = editDriveline(tuned, { four: { centre: 'viscous' } }, stock);
    expect(viscous.four).toMatchObject({ overspeed: 0.03, couplingNm: stock.four!.couplingNm });
    const flow = flowOf('hang-on-rear');
    flow.apply(viscous);
    expect(flow.rig.ad.centre).toMatchObject({ device: { kind: 'viscous' }, overspeed: 0.03 });
  });

  it('says the gears’ split holds whatever is under the wheels only where it does: the rear’s share on ice in front', () => {
    const cases: Array<[Page, Partial<FourWheelSetup>, ReturnType<typeof centreHold>]> = [
      ['part-time', {}, 'none'], ['part-time', { centre: 'locked' }, 'whole'],
      ['full-time', {}, 'none'], ['full-time', { centre: 'torsen' }, 'some'], ['full-time', { centre: 'locked' }, 'whole'],
      ['centre-lsd', {}, 'none'], ['centre-lsd', { level: 2 }, 'some'], ['centre-lsd', { level: 6 }, 'whole'],
    ];
    for (const [id, four, hold] of cases) {
      const rig = going(id, { grounds: FRONT_ON_ICE, input: 1, four }, 1);
      expect(centreHold(rig.four), `${id} ${JSON.stringify(four)}`).toBe(hold);
      const r = rig.readings() as FourFlowReadings;
      // With its rear axle out the LuAZ pulls by the front alone.
      const geared = id === 'part-time' ? 1 : (nominalSplit(rig.four) ?? 0.5);
      if (hold === 'none') expect(r.frontPart).toBeCloseTo(geared, 1);
      else expect(r.frontPart).toBeLessThan(geared - 0.1);
      expect(Math.abs(r.frontOmega - r.rearOmega) < 0.5, `${id} ${hold}`).toBe(hold === 'whole');
    }
  });

  it('closes the DCCD’s clutch by its level, evenly up to the lock', () => {
    const at = (level: number): FourFlowReadings => going('centre-lsd', { grounds: FRONT_ON_ICE, input: 1, four: { level } }, 1).readings() as FourFlowReadings;
    for (const level of [1, 2]) expect(at(level).centreNm).toBeCloseTo(levelNm(LEVELS, level), 0);
    // Closed further than this start needs, the plates stick, and the shafts turn as one.
    for (const level of [4, 5]) expect(at(level).frontOmega, String(level)).toBeCloseTo(at(level).rearOmega, 1);
    const top = at(LEVELS.levels);
    expect(top.locked).toBe(true);
    expect(top.frontOmega).toBeCloseTo(top.rearOmega, 1);
    expect(at(0).centreNm).toBe(0);
  });
});

describe.each(PAGES)('no control is dead on the page %s', (id) => {
  const figures = (change: DrivelineChange, seconds = 1.2): number[] => {
    const rig = going(id, change, seconds);
    const r = rig.readings() as FourFlowReadings;
    return [r.v, r.frontN, r.rearN, r.frontNm, r.rearNm, r.centreNm, r.couplingNm, ...rig.flow.wheelW, ...rig.flow.tyreW, rig.flow.clutchW];
  };
  const moved = (a: number[], b: number[]): boolean => a.some((v, i) => Math.abs(v - b[i]!) > 0.02 * Math.max(1, Math.abs(v)));
  const { stock } = flowOf(id);
  const four = stock.four!;

  it.each<[string, DrivelineChange, DrivelineChange]>([
    ['input', { grounds: FRONT_ON_ICE }, { input: 0.2 }],
    ['grade', { grounds: FRONT_ON_ICE }, { grade: 0.2 }],
    ['cgHeightM', { input: 1 }, { cgHeightM: Metres(0.9) }],
    ['frontShare', { input: 1 }, { frontShare: 0.7 }],
    ['edl', { grounds: DIAGONAL }, { four: { edl: true } }],
    ...(four.car.partTime
      ? ([
          ['creeper', { four: { centre: 'locked' } }, { four: { creeper: true } }],
          ['rearLock', { grounds: ['ice', 'dry', 'ice', 'dry'], four: { centre: 'locked' } }, { four: { rearLock: true } }],
        ] as Array<[string, DrivelineChange, DrivelineChange]>)
      : []),
  ])('%s', (_key, base, change) => {
    expect(moved(figures(base), figures({ ...base, ...change, four: { ...base.four, ...change.four } }))).toBe(true);
  });

  it('every centre device and every figure of it the panel shows', () => {
    const base: DrivelineChange = { grounds: FRONT_ON_ICE, input: 1 };
    const seen = four.car.modes.map((centre) => figures({ ...base, four: { centre } }));
    for (let i = 0; i < seen.length; i++) for (let j = 0; j < i; j++) expect(moved(seen[i]!, seen[j]!), `${four.car.modes[i]} ${four.car.modes[j]}`).toBe(true);
    const values: Record<FourNumber, number> = { split: 0.55, level: 4, couplingNm: 100, lagS: 0.5, overspeed: 0.05, lead: 0.08 };
    for (const centre of four.car.modes) {
      const own = editDriveline(stock, { four: { centre } }, stock).four!;
      // The lag shows while the coupling closes, the rest once the car goes.
      for (const key of shownNumbers(own)) {
        const seconds = key === 'lagS' ? 0.4 : 1.2;
        expect(moved(figures({ ...base, four: { centre } }, seconds), figures({ ...base, four: { centre, [key]: values[key] } }, seconds)), `${centre} ${key}`).toBe(true);
      }
      if (centre === 'coupling') expect(moved(figures({ ...base, four: { centre, control: 'slip' } }, 0.4), figures({ ...base, four: { centre, control: 'predictive' } }, 0.4))).toBe(true);
    }
  });

  it('what stands in each axle’s differential, and the range', () => {
    // The rear axle of a part-time drive has something to share only while it is engaged.
    const together: Partial<FourWheelSetup> = four.car.partTime ? { centre: 'locked' } : {};
    for (const [key, grounds] of [['frontDevice', ['ice', 'dry', 'dry', 'dry']], ['rearDevice', ['dry', 'dry', 'ice', 'dry']]] as const) {
      // The rear wheels' own clutches give way to nothing.
      if (key === 'rearDevice' && four.car.twinClutch) continue;
      const seen = FOUR_AXLE_DEVICES.map((device) => figures({ grounds, input: 1, four: { ...together, [key]: device } }));
      for (let i = 0; i < seen.length; i++) for (let j = 0; j < i; j++) expect(moved(seen[i]!, seen[j]!), `${key} ${FOUR_AXLE_DEVICES[i]} ${FOUR_AXLE_DEVICES[j]}`).toBe(true);
    }
    if (four.car.lowRange) expect(moved(figures({}), figures({ four: { range: 'low' } }))).toBe(true);
  });
});

describe('the articles of the four-wheel drives', () => {
  const words = async (id: Page): Promise<string> => {
    const a = await LAYOUT_ROWS[id].article();
    return [a.lead, a.how, a.why, a.car, a.verify, ...a.pros, ...a.cons, ...a.others].map((f) => f()).join(' ');
  };
  const uk = (v: number, digits = 0): string => v.toFixed(digits).replace('.', ',');

  it('tell the figures of the records and of the model', async () => {
    for (const id of PAGES) expect(await words(id), id).toContain(`${uk(cgHeightOf(drivelineRecords(carOf(id) as BodyCarId).car).m, 2)} м`);
    const { awd } = twoAxleDrive(drivelineRecords(carOf('full-time') as BodyCarId));
    expect(await words('full-time')).toContain(uk(awd.transfer!.low / awd.transfer!.high, 3));
    const sti = await words('centre-lsd');
    const front = flowOf('centre-lsd').four.split;
    expect(sti).toContain(`${uk(100 * front)}:${uk(100 * (1 - front))}`);
    expect(sti).toContain(`рівні частки від ${LEVELS.clutchNm} Н·м`);
    for (const [id, lead] of [['hang-on', 'на {n} % повільніше'], ['hang-on-rear', 'на {n} % понад різницю']] as const) {
      const { couplingNm, lagS, overspeed } = flowOf(id).four;
      expect(await words(id)).toContain(`${couplingNm} Н·м і запізнення ${String(lagS).replace('.', ',')} с`);
      expect(await words(id)).toContain(lead.replace('{n}', uk(100 * overspeed, overspeed < 0.01 ? 1 : 0)));
    }
  });

  it('and the STI’s words about the weight hold: 41:59 on a dry road at full throttle, nose-heavy on snow', () => {
    // The share of the load each axle carries at the hardest pull of a dry start and of one on snow.
    const share = (ground: 'dry' | 'snow'): number => {
      const rig = going('centre-lsd', { grounds: [ground, ground, ground, ground], input: 1 });
      let least = 1;
      for (let n = 0; n < 24; n++) {
        rig.advance(Seconds(0.05));
        const r = rig.readings();
        least = Math.min(least, r.frontN / (r.frontN + r.rearN));
      }
      return least;
    };
    expect(Math.abs(share('dry') - 0.41)).toBeLessThan(0.06);
    expect(share('snow')).toBeGreaterThan(0.5);
  });
});

describe('the line under the torques between the axles', () => {
  it('speaks of axles against each other only when both shafts carry more than drag', () => {
    const shafts = (frontNm: number, rearNm: number): string => shaftText({ frontNm, rearNm, frontOmega: 20, rearOmega: 20 }, 'locked');
    expect(shafts(-160, 161)).toContain('одна проти одної');
    expect(shafts(141, -0.4)).toContain('100 : 0');
    expect(shafts(-0.4, 31)).not.toContain('одна проти одної');
  });
});
