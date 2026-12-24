// The scene 'Why 41:59' of the page centre-lsd (stage V7b): the chart's best split is the one of the traction bound, an
// Audi's device on the STI's chassis stops where Audi says it does, and a locked centre finds the best split by itself.
import { describe, expect, it, vi } from 'vitest';
import { carById } from '../src/data/cars.ts';
import { centreLevelsOf } from '../src/data/centre-levels.ts';
import { cgHeightOf, factorySetup, LAYOUT_CARS } from '../src/data/drive-layouts.ts';
import { CENTRE_LSD_ARTICLE } from '../src/data/drive-layouts/centre-lsd.ts';
import { drivelineRecords } from '../src/data/driveline-drive.ts';
import { CENTRE_DEVICES, centreOf, shareRange } from '../src/drive-layout/centre-devices.ts';
import { newDrivelineFrame } from '../src/drive-layout/driveline-frame.ts';
import { editDriveline, type DrivelineChange } from '../src/drive-layout/edit-driveline.ts';
import { idealFrontShare, launch, launchAt, limitG, newLaunchMoment, tractionLimit } from '../src/drive-layout/launch-bound.ts';
import { launchCarOf } from '../src/drive-layout/launch-car.ts';
import { centreRange, curveG, CURVE_POINTS, RUN_S, SplitRun, splitCar, splitCurve, type SplitCentre, type SplitRoad } from '../src/drive-layout/split-run.ts';
import { gearboxSpec } from '../src/drivetrain/catalogue.ts';
import { engineById } from '../src/data/engines.ts';
import { rangeForces } from '../src/drivetrain/awd-rig.ts';
import { buildEngine } from '../src/engine/kinematics.ts';
import { DrivelineModel } from '../src/scene/driveline/model.ts';
import { G, Metres, MetresPerS, MetricHp, Seconds } from '../src/shared/units.ts';
import { SplitScene } from '../src/ui/drivetrains/layout/split-scene.ts';
import { layoutArticleHtml } from '../src/ui/drivetrains/layout/article.ts';

// The cast-aluminium texture is painted on a canvas; the tests need only the geometry.
const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });

const STI = 'subaru-wrx-sti-va';
const records = drivelineRecords(STI);
const { powerHp } = LAYOUT_CARS[STI]!;
const newRun = (): SplitRun => new SplitRun(records, { cgHeightM: Metres(cgHeightOf(records.car).m), levels: centreLevelsOf(STI), powerHp: MetricHp(powerHp) });
const run = newRun();
const { stock } = run.flow;
/** A whole run with a centre on a road, the share after the first tenths of a second on the way. */
function pull(centre: SplitCentre, road: SplitRoad, change: DrivelineChange = {}): { share: number; thrust: number; g: number; along: number[] } {
  run.set(editDriveline(stock, change, stock), centre, road);
  run.go(true);
  const along: number[] = [];
  while (!run.over) {
    run.advance(Seconds(0.05));
    if (run.time > 0.45) along.push(run.share);
  }
  return { ...run.result!, along };
}

describe('the curve', () => {
  const bound = (surface: 'dry' | 'snow', cgHeightM = cgHeightOf(records.car).m) => launchCarOf(carById(STI)!, MetricHp(powerHp), { ...factorySetup(records.car), surface, cgHeightM: Metres(cgHeightM) });

  it.each(['dry', 'snow'] as const)('has its best split and its top where the traction bound has them, on %s', (road) => {
    const curve = splitCurve(splitCar(records.car, MetricHp(powerHp), stock, road));
    const best = idealFrontShare(bound(road));
    expect(Math.abs(curve.best - best)).toBeLessThan(0.02);
    const top = curve.g.indexOf(Math.max(...curve.g)) / (CURVE_POINTS - 1);
    expect(Math.abs(top - best)).toBeLessThan(0.02);
    for (const s of [0, 0.41, 0.5, 1]) expect(curveG(curve, s)).toBeCloseTo(limitG(bound(road), tractionLimit(bound(road), s)), 9);
  });

  it('matches the factory split on a dry road by our estimates, and leaves it when the centre of mass moves', () => {
    const best = (cgHeightM: number): number => splitCurve(splitCar(records.car, MetricHp(powerHp), { ...stock, cgHeightM: Metres(cgHeightM) }, 'dry')).best;
    const own = stock.four!.split;
    expect(own).toBe(0.41);
    expect(Math.abs(best(stock.cgHeightM) - own)).toBeLessThan(0.03);
    expect(best(0.7)).toBeLessThan(own - 0.04);
    expect(best(0.4)).toBeGreaterThan(own + 0.02);
  });

  it('on snow moves its best forward, and 50:50 beats 41:59', () => {
    const [dry, snow] = (['dry', 'snow'] as const).map((road) => splitCurve(splitCar(records.car, MetricHp(powerHp), stock, road)));
    expect(snow!.best).toBeGreaterThan(dry!.best + 0.1);
    expect(curveG(snow!, 0.5)).toBeGreaterThan(1.15 * curveG(snow!, 0.41));
    expect(curveG(dry!, 0.5)).toBeLessThan(0.95 * curveG(dry!, 0.41));
  });

  it('with one axle on ice has its best near the other axle', () => {
    const best = (road: SplitRoad): number => splitCurve(splitCar(records.car, MetricHp(powerHp), stock, road)).best;
    expect(best('front-ice')).toBeLessThan(0.15);
    expect(best('rear-ice')).toBeGreaterThan(0.85);
  });

  it('knows each axle’s own surface in every moment of a launch', () => {
    const car = splitCar(records.car, MetricHp(powerHp), stock, 'rear-ice');
    const m = launchAt(car, launch(car, 'ideal', 0.5), 0.5, Seconds(0.2), newLaunchMoment());
    // Both axles at their limit together: what they can hold is the thrust itself.
    expect((m.capF + m.capR) / (m.driveF + m.driveR)).toBeCloseTo(1, 6);
    expect(m.capR).toBeLessThan(0.2 * m.capF);
  });
});

describe('the devices of Audi on the STI’s chassis', () => {
  it('have the limits Audi publishes', () => {
    expect(Object.fromEntries(CENTRE_DEVICES.map((d) => [d.id, shareRange(d)]))).toEqual({ 'torsen-t1': [0.25, 0.75], 'self-locking': [0.2, 0.6], 'crown-gear': [0.15, 0.7] });
    expect(CENTRE_DEVICES.map((d) => centreOf(d)).map(({ frontShare, lockToFront, lockToRear }) => [frontShare, lockToFront, lockToRear])).toEqual([
      [0.5, 0.25, 0.25],
      [0.4, 0.2, 0.2],
      [0.4, 0.3, 0.25],
    ]);
  });

  // With an axle on ice the best split lies past every one of them: the share the shafts carry stops at the limit shown.
  it.each(CENTRE_DEVICES.map((d) => [d.id] as const))('%s: the model stops at the limits shown', (id) => {
    const [least, most] = centreRange(id, 0.41);
    const back = pull(id, 'front-ice');
    const forward = pull(id, 'rear-ice');
    expect(Math.abs(back.share - least)).toBeLessThan(0.02);
    expect(Math.abs(forward.share - most)).toBeLessThan(0.02);
    // The plates' static friction takes it a little past, no further.
    for (const s of back.along) expect(s).toBeGreaterThan(least - 0.03);
    for (const s of forward.along) expect(s).toBeLessThan(most + 0.03);
  });

  it('are drawn as what they are, and the car’s own centre comes back', () => {
    const model = new DrivelineModel(
      { car: records.car, driveline: records.driveline, engine: buildEngine(engineById(records.car.engine)!), gearbox: gearboxSpec(records.gearbox) },
      { quality: 'low', centres: new SplitScene().centres },
    );
    const pose = newDrivelineFrame();
    for (const [centre, body, mode] of [['crown-gear', 'crown-gear', 'torsen'], ['self-locking', 'self-locking', 'torsen'], ['torsen-t1', null, 'torsen'], ['free', null, 'open'], ['locked', null, 'locked']] as const) {
      run.set(stock, centre, 'dry');
      run.frame(pose);
      model.update(pose);
      expect(model.shownCentre(), centre).toBe(body);
      expect(pose.mode, centre).toBe(mode);
    }
    model.dispose();
  });
});

describe('the run', () => {
  it('with the DCCD locked on snow, the live share stays near the best split, not at 50:50', () => {
    const { share, g, along } = pull('locked', 'snow');
    const { best, bestG } = run.curve;
    expect(along.length).toBeGreaterThan(10);
    for (const s of along) expect(Math.abs(s - best)).toBeLessThan(0.05);
    expect(Math.abs(share - best)).toBeLessThan(0.02);
    expect(share).toBeGreaterThan(0.52);
    expect(g).toBeGreaterThan(0.9 * bestG);
  });

  it('with open gears holds their split, whatever the road', () => {
    for (const road of ['dry', 'snow', 'front-ice', 'rear-ice'] as const) expect(Math.abs(pull('free', road).share - 0.41), road).toBeLessThan(0.01);
    expect(Math.abs(pull('free', 'snow', { four: { split: 0.5 } }).share - 0.5)).toBeLessThan(0.01);
  });

  it('comes up to the curve and not over it, with any centre', () => {
    for (const road of ['dry', 'snow', 'front-ice', 'rear-ice'] as const) {
      for (const centre of ['free', 'locked', ...CENTRE_DEVICES.map((d) => d.id)] as const) {
        const { share, thrust, g } = pull(centre, road);
        const { car } = run.curve;
        const limit = curveG(run.curve, thrust);
        // The curve is the thrust, the run what is left of it after the rolling resistance.
        const pulled = g + car.resistanceN(MetresPerS(0)) / (car.massKg * G);
        // On the dry road first gear has a tenth less than all four tyres hold, and the engine sets the figure.
        expect(run.engineShort, `${centre} on ${road}`).toBe(road === 'dry');
        expect(pulled / limit, `${centre} on ${road}`).toBeGreaterThan(road === 'dry' ? 0.85 : 0.9);
        expect(g / limit, `${centre} on ${road}`).toBeLessThan(1);
        expect(Math.abs(thrust - share), `${centre} on ${road}`).toBeLessThan(0.025);
      }
    }
  });

  it('on snow pulls harder at 50:50 than at 41:59, and hardest with the axles locked', () => {
    const own = pull('free', 'snow').g;
    const even = pull('free', 'snow', { four: { split: 0.5 } }).g;
    expect(even).toBeGreaterThan(1.1 * own);
    expect(pull('locked', 'snow').g).toBeGreaterThan(even);
  });

  // The run asks for 1.05 of it, as far as the engine has it.
  it('has more torque let in than the tyres hold on snow, so that they and not the clutch set the figure, and all the engine has on the dry road', () => {
    for (const cgHeightM of [stock.cgHeightM, 0.4]) {
      const asked = (road: SplitRoad): number => {
        run.set(editDriveline(stock, { cgHeightM: Metres(cgHeightM) }, stock), 'locked', road);
        const { car, bestG } = run.curve;
        return (run.flow.setup.input * rangeForces(run.flow.rig.ad).high) / (car.massKg * G * bestG);
      };
      expect(asked('snow')).toBeCloseTo(1.05, 6);
      expect(asked('dry')).toBeGreaterThan(0.85);
      expect(asked('dry')).toBeLessThan(1);
    }
  });

  it('ends by itself, holds its last moment, and starts anew', () => {
    const { g } = pull('locked', 'dry');
    const { time } = run;
    expect(time).toBeLessThanOrEqual(RUN_S);
    run.advance(Seconds(1));
    expect(run.time).toBe(time);
    run.go(true);
    expect([run.over, run.isGoing, run.result]).toEqual([false, true, null]);
    while (!run.over) run.advance(Seconds(0.05));
    expect(run.result!.g).toBe(g);
    // A change in the middle of a run stands the car at the start.
    run.go(true);
    run.advance(Seconds(0.3));
    run.set(stock, 'locked', 'snow');
    expect([run.over, run.isGoing, run.time]).toEqual([false, false, 0]);
  });
});

describe('the generations in the article', () => {
  it('tell the figures of the devices and lead to the scene', () => {
    const { timeline } = CENTRE_LSD_ARTICLE;
    const text = (year: number): string => timeline!.steps.find((s) => s.year === year)!.text();
    const pct = (v: number): string => `${Math.round(100 * v)} %`;
    for (const d of CENTRE_DEVICES) {
      expect(text(d.year)).toContain(`${Math.round(100 * d.frontShare)}:${Math.round(100 * (1 - d.frontShare))}`);
      expect(text(d.year)).toContain(pct(d.mostFront));
      expect(text(d.year)).toContain(pct(d.mostRear));
    }
    const html = layoutArticleHtml({ article: CENTRE_LSD_ARTICLE, records, stock, links: [], compareHref: null });
    for (const { year } of timeline!.steps) expect(html).toContain(`<dt>${year}</dt>`);
    expect(html).toContain('href="#/drivetrains/centre-lsd?s=split"');
  });
});
