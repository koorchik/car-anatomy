// The drive of a build (stage C6a, the owner's amendment of 2026-11-13): #/car/<car>?m=drive and
// #/car/designer/<code>?m=drive open the same drive, and a build from a link gives the drive the mass, the gears and
// the torque the car builder computed for it, with its sump, tyres and final drive.

import { describe, expect, it } from 'vitest';
import { applyRung } from '../src/audio/load-ladder.ts';
import { synthConfig } from '../src/audio/synth.ts';
import { DONORS, factoryBuild } from '../src/car-designer/build.ts';
import { decodeBuild, encodeBuild } from '../src/car-designer/codec.ts';
import { driveOf, driveOfPerformance } from '../src/car-designer/drive.ts';
import { evaluateBuild } from '../src/car-designer/evaluate.ts';
import { resolveBuild } from '../src/car-designer/resolve.ts';
import { carDesignerRoute, driveProblem, driveRoute } from '../src/car-designer/routes.ts';
import { forgetHeldBuild, keepBuild, keptBuild, resetBuildStore } from '../src/car-designer/store.ts';
import { factoryDesign, resolveDriveline } from '../src/drive-layout/designer/constraints.ts';
import type { DrivelineDesign } from '../src/drive-layout/designer/design.ts';
import { presetById } from '../src/drive-layout/designer/presets.ts';
import { overallRatio, primaryRadius } from '../src/drivetrain/awd.ts';
import { Hertz, KMH_PER_MPS, NewtonMetres, Seconds } from '../src/shared/units.ts';
import type { RouteTarget } from '../src/shell/router.ts';
import { formatRoute, parseRoute, type Route } from '../src/shell/routes.ts';
import { isDriveRoute } from '../src/ui/car/overview-cars.ts';
import { LoadedCrank } from '../src/engine/loaded-crank.ts';
import { EngineSim } from '../src/engine/sim.ts';
import { peakTorque } from '../src/engine/torque-map.ts';
import { VehicleLoad } from '../src/vehicle/vehicle-load.ts';
import { designFromSpec } from '../src/designer/presets.ts';
import { engineById } from '../src/data/engines.ts';
import type { CarId } from '../src/data/ids.ts';

/** Builds as links carry them: a swap, a designer engine with another sump, new tyres and a final drive. */
const BUILDS = {
  'the Civic as made': factoryBuild('civic-type-r-fk8'),
  'the 911 with the Civic\'s engine': resolveBuild({ donor: 'porsche-911-carrera-t-992', engine: { catalogue: 'i4/civic-type-r-k20c1' } }),
  'the Civic on slicks with a dry sump and a short final drive': resolveBuild({
    donor: 'civic-type-r-fk8', tyre: { id: 'slick', size: '245/30 R20' }, lubrication: { sump: 'dry', oilL: 7 }, finalDrive: 4.6,
  }),
  'the Civic with an engine from the engine designer': resolveBuild({
    donor: 'civic-type-r-fk8', engine: { design: { ...designFromSpec(engineById('i4/civic-type-r-k20c1')!), factory: null, boostBar: 1.2 } },
  }),
  // A donor that drives both axles (stage V3a2), and builds that put a donor on others than its own.
  'the WRX STI as made': factoryBuild('subaru-wrx-sti-va'),
  'the WRX STI with the Civic\'s engine, a short final drive and semi-slicks': resolveBuild({
    donor: 'subaru-wrx-sti-va', engine: { catalogue: 'i4/civic-type-r-k20c1' }, finalDrive: 4.3, tyre: { id: 'semi', size: '245/40 R18' },
  }),
  'the WRX STI on its rear axle': resolveBuild({ donor: 'subaru-wrx-sti-va', driveline: { driven: 'rear' } }),
  'the Civic with both axles driven': resolveBuild({ donor: 'civic-type-r-fk8', driveline: { driven: 'both', frontShare: 0.4 } }),
  // Drives of the drivetrain designer (stage V9c).
  'the Civic with a designed all-wheel drive': resolveBuild({ donor: 'civic-type-r-fk8', driveline: { design: presetById('civic-awd-30-70')!.design() } }),
  'the GT4 designed to pull with its front wheels': resolveBuild({ donor: 'porsche-718-cayman-gt4', driveline: { design: presetById('gt4-fwd')!.design() } }),
};

describe.each(Object.entries(BUILDS))('the drive of %s from a link', (_name, build) => {
  const linked = decodeBuild(encodeBuild(build))!;
  const designer = evaluateBuild(linked);
  const drive = driveOf(linked);
  const road = drive.spec.chassis.kind === 'road' ? drive.spec.chassis.core : null;

  it('is the same build the designer evaluated', () => {
    expect(drive.build).toEqual(designer.build);
  });

  it('has the designer\'s mass and road load on its chassis', () => {
    expect(road).not.toBeNull();
    expect(road!.chassis.massKg).toBeCloseTo(designer.massKg, 6);
    expect(road!.chassis.spec.longitudinal.roadLoad).toEqual(designer.vehicle.roadLoad);
    expect(road!.chassis.frontShare).toBeCloseTo(designer.frontShare, 6);
  });

  it('has the designer\'s gears and final drive: the same speed per 1000 rpm in every gear', () => {
    const cd = drive.cd;
    const gears = cd.gears;
    const overall = (g: (typeof gears)[number]): number => ('awd' in cd ? overallRatio(cd, g.name) : g.ratio * cd.axle.ratio);
    const radius = 'awd' in cd ? primaryRadius(cd) : cd.radius[cd.driven[0]]!;
    expect(gears.length).toBe(designer.gearbox.gears.length);
    gears.forEach((g, k) => {
      const kmhPer1000 = ((1000 * Math.PI) / 30 / overall(g)) * radius * KMH_PER_MPS;
      expect(kmhPer1000, `gear ${g.name}`).toBeCloseTo(designer.gearbox.gears[k]!.kmhPer1000, 6);
    });
  });

  it('has the designer\'s engine torque and its sump', () => {
    expect(peakTorque(drive.map).nm).toBeCloseTo(designer.engine.peakNm, 6);
    expect(drive.engine.spec.systems?.sump ?? null).toEqual(designer.engine.spec.systems?.sump ?? null);
  });
});

describe('the axles a build drives on the road', () => {
  const drivenOf = (name: keyof typeof BUILDS): string => {
    const cd = driveOf(BUILDS[name]).cd;
    return 'awd' in cd ? `both ${cd.awd.centre.frontShare}` : cd.driven[0] === 0 ? 'front' : 'rear';
  };

  it('are the donor\'s, or the ones the build names', () => {
    expect(drivenOf('the Civic as made')).toBe('front');
    expect(drivenOf('the WRX STI as made')).toBe('both 0.41');
    expect(drivenOf('the WRX STI on its rear axle')).toBe('rear');
    expect(drivenOf('the Civic with both axles driven')).toBe('both 0.4');
    expect(drivenOf('the Civic with a designed all-wheel drive')).toBe('both 0.3');
    expect(drivenOf('the GT4 designed to pull with its front wheels')).toBe('front');
  });

  it('carry the control of the centre in the load only where both turn', () => {
    expect(driveOf(BUILDS['the WRX STI as made']).spec.driveline).toBeTruthy();
    expect(driveOf(BUILDS['the WRX STI on its rear axle']).spec.driveline ?? null).toBeNull();
  });
});

// The audio thread steps the car by whole samples, whatever the shafts ask: at 44.1 kHz 16 of them are 0.36 ms.
const FS = 44100;

/** The launch's 0–100 km/h as the audio thread steps it, s. */
function liveTo100(raw: unknown): { live: number; panel: number; maxStepS: number } {
  const drive = driveOf(resolveBuild(raw));
  const sim = new EngineSim(synthConfig(drive.engine).sim);
  const load = new VehicleLoad(structuredClone(drive.spec));
  sim.attach(new LoadedCrank(drive.map, load));
  sim.startImmediately();
  const synth = { stepSamples: 16, lightGears: false };
  applyRung(synth, 0, load.maxStepS(), Hertz(FS));
  const dt = synth.stepSamples / FS;
  const run = (s: number): void => {
    for (let t = 0; t < s; t += dt) sim.step(Seconds(dt));
  };
  run(1);
  load.command({ kind: 'vehicle', action: 'launch', on: true });
  for (let t = 0; t < 25 && load.frame().launch !== 'off'; t += 0.25) run(0.25);
  return { live: load.frame().straight!.to100!, panel: drive.perf.zeroTo100S!, maxStepS: load.maxStepS() };
}

describe('a designed drive on the road (stage V9c)', () => {
  const design = (donor: CarId, patch: Partial<DrivelineDesign>) => ({ donor, driveline: { design: resolveDriveline({ ...factoryDesign(donor), ...patch }) } });

  it.each([
    ['the Civic with a designed all-wheel drive', BUILDS['the Civic with a designed all-wheel drive']],
    ['the GT4 designed to pull with its front wheels', BUILDS['the GT4 designed to pull with its front wheels']],
    // A clutch that needs time, one too small for the tyres, a viscous one, and one the driver engages.
    ['a clutch to the Civic\'s rear axle that needs slip', design('civic-type-r-fk8', { driven: 'both', cls: 'coupling', couplingMode: 'slip', couplingNm: NewtonMetres(300) })],
    ['a viscous coupling to the Civic\'s rear axle', design('civic-type-r-fk8', { driven: 'both', cls: 'coupling', couplingMode: 'viscous' })],
    // A clutch for each wheel, in place of the differential and on it, which the load's control steps (stage V8c).
    ['a clutch for each rear wheel of the Civic', design('civic-type-r-fk8', { driven: 'both', cls: 'coupling', deviceR: 'twin-clutch' })],
    ['a superposition unit on the WRX STI\'s rear axle', design('subaru-wrx-sti-va', { deviceR: 'superposition' })],
    ['a part-time drive in the 911', design('porsche-911-carrera-t-992', { driven: 'both', cls: 'part-time', dogEngaged: true })],
  ])('%s: 0–100 km/h is the panel\'s', (_name, raw) => {
    const { live, panel } = liveTo100(raw);
    expect(Math.abs(live / panel - 1)).toBeLessThan(0.06);
  });
});

describe('a dual-clutch donor on both axles, whose shafts turn at wheel speed', () => {
  const GT4 = 'porsche-718-cayman-gt4';

  it.each([0.35, 0.9])('drives without the solver diverging, on a front share of %f', (frontShare) => {
    const { live, panel } = liveTo100({ donor: GT4, driveline: { driven: 'both', frontShare } });
    expect(Math.abs(live / panel - 1)).toBeLessThan(0.06);
  });

  it('with an ideal box in its place gets the shafts of a transaxle, which turn at the pinions\' speed', () => {
    const { live, panel, maxStepS } = liveTo100({ donor: GT4, driveline: { driven: 'both', frontShare: 0.35 }, gearbox: { ideal: { gears: 6, spread: 4.3 } } });
    expect(maxStepS).toBeGreaterThan(16 / FS);
    expect(Math.abs(live / panel - 1)).toBeLessThan(0.06);
  });
});

/** A router's target as the address the router would write: no null keys. */
const asRoute = (target: RouteTarget): Route => ({
  ...target,
  query: Object.fromEntries(Object.entries(target.query ?? {}).filter((e): e is [string, string] => e[1] !== null)),
});

describe('the way into the drive', () => {
  it('opens a link\'s build on the overview page, not the builder, and the builder keeps its own address', () => {
    const build = BUILDS['the 911 with the Civic\'s engine'];
    const route = parseRoute(formatRoute(asRoute(driveRoute(build))));
    expect(route.section).toBe('car');
    expect(route.page).toBe('designer');
    expect(isDriveRoute(route)).toBe(true);
    expect(decodeBuild(route.path[0]!)).toEqual(build);
    expect(isDriveRoute(parseRoute(formatRoute(asRoute(carDesignerRoute(build)))))).toBe(false);
    // A ready car as made drives as the overview's car.
    expect(parseRoute(formatRoute(asRoute(driveRoute(BUILDS['the Civic as made']))))).toMatchObject({ page: 'overview', path: ['civic-type-r-fk8'], query: { m: 'drive' } });
  });

  it('says why a build cannot drive, and driveOf refuses it rather than drive something else', () => {
    for (const build of Object.values(BUILDS)) expect(driveProblem(evaluateBuild(build))).toBeNull();
    // Every donor of the builder is an overview car now (the M3 E30 came with stage C8a), so each drives as made.
    for (const donor of DONORS) expect(driveProblem(evaluateBuild(factoryBuild(donor.id))), donor.id).toBeNull();
    const civic = evaluateBuild(BUILDS['the Civic as made']);
    // A donor without the overview's 3D: none is left among the donors, so one is made up.
    const away = { ...civic, donor: { ...civic.donor, id: 'no-such-car' as CarId } };
    expect(driveProblem(away)).toBe('donor');
    expect(() => driveOfPerformance(away)).toThrow();
    expect(driveProblem({ ...civic, chassisDesign: null })).toBe('chassis');
    expect(driveProblem({ ...civic, gearboxDesign: { ...civic.gearboxDesign, type: 'dog' } })).toBe('gearbox');
  });

  it('takes «My build» from the builder\'s store, in the builder\'s own format, so neither breaks the other', () => {
    const items = new Map<string, string>();
    resetBuildStore(() => ({ getItem: (k) => items.get(k) ?? null, setItem: (k, v) => void items.set(k, v) }));
    try {
      const build = BUILDS['the Civic on slicks with a dry sump and a short final drive'];
      keepBuild(build);
      forgetHeldBuild();
      expect(resolveBuild(keptBuild())).toEqual(build);
    } finally {
      resetBuildStore(() => null);
    }
  });
});
