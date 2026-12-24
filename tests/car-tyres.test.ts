// The tyres of a build (src/car-designer/tyres.ts): a size and a pressure for each axle, what links say of them, the
// bound of the drive between the axles, and what the tyres do to the figures, the diagnoses and the chain of effects.
import { describe, expect, it } from 'vitest';
import { DONORS, factoryBuild, type CarBuild } from '../src/car-designer/build.ts';
import { decodeBuild, encodeBuild } from '../src/car-designer/codec.ts';
import { buildControls, editBuild } from '../src/car-designer/controls.ts';
import { plainDesign } from '../src/car-designer/driveline.ts';
import { planPut } from '../src/car-designer/put.ts';
import { withUnit } from '../src/car-designer/store.ts';
import { diagnoseBuild } from '../src/car-designer/diagnostics.ts';
import { evaluateBuild } from '../src/car-designer/evaluate.ts';
import { buildLapPowertrain } from '../src/car-designer/lap.ts';
import { carMetrics } from '../src/car-designer/metrics.ts';
import { resolveBuild, resolveBuildWithNotes } from '../src/car-designer/resolve.ts';
import { diameterBound, drivenTyreSize, pressureRange, resolveTyre, sizesAround, turnAlike, tyresOf } from '../src/car-designer/tyres.ts';
import { CARS } from '../src/data/cars.ts';
import { attackSpec } from '../src/lubrication/attack-scenario.ts';
import { BarGauge, Celsius, Millimetres } from '../src/shared/units.ts';
import { AttackRun } from '../src/tyres/attack.ts';
import { treadMarks } from '../src/tyres/warmth.ts';
import { tyreChain } from '../src/ui/car-designer/tyre-chain.ts';
import { attackHref } from '../src/ui/tyres/pages.ts';
import { chainHtml, oneChange } from '../src/ui/tyres/chain-strip.ts';
import { TYRE_GROUPS } from '../src/vehicle/vehicle.ts';
import type { CarId } from '../src/data/ids.ts';

const donor = (id: CarId) => DONORS.find((d) => d.id === id)!;
const on = (id: CarId, tyre: CarBuild['tyre'], more: Partial<CarBuild> = {}): CarBuild => ({ ...factoryBuild(id), ...more, tyre });
const M3 = 'bmw-m3-e30', FK8 = 'civic-type-r-fk8', GT4 = 'porsche-718-cayman-gt4', STI = 'subaru-wrx-sti-va';

describe('what a link says of the tyres', () => {
  it('reads an old link, a type and one size, as it always did', () => {
    const old = { donor: FK8, engine: { catalogue: donor(FK8).engine }, tyre: { id: 'semi', size: '265/30 R20' } };
    const build = decodeBuild(btoa(JSON.stringify(old)))!;
    expect(build.tyre).toEqual(old.tyre);
    expect(tyresOf(donor(FK8), build.tyre).other).toBe('265/30 R20');
    expect(evaluateBuild(build).car.tyre).toEqual({ ...donor(FK8).tyre, id: 'semi', size: '265/30 R20' });
  });

  it('brings a second size and the pressures back as they were sent', () => {
    for (const tyre of [
      { id: 'winter', size: '225/50 R15', other: '195/55 R15' },
      { id: 'street', size: '225/50 R15', bar: [BarGauge(2), BarGauge(2.6)] as const },
      { id: 'semi', size: '225/50 R15', other: '215/50 R15', bar: [BarGauge(1.9), BarGauge(2.1)] as const },
    ] as const) {
      const build = resolveBuild(on(M3, tyre));
      expect(build.tyre).toEqual(tyre);
      expect(decodeBuild(encodeBuild(build))).toEqual(build);
      expect(resolveBuild(build)).toEqual(build);
    }
  });

  it('keeps only what differs, and holds the pressures to the range of the type', () => {
    const size = drivenTyreSize(donor(GT4));
    const { id } = donor(GT4).tyre;
    const { min, max } = pressureRange(id);
    expect(resolveBuild(on(GT4, { id, size, other: donor(GT4).tyre.size, bar: tyresOf(donor(GT4), null).bar })).tyre).toBeNull();
    expect(resolveBuild({ ...factoryBuild(GT4), tyre: { id, size, bar: [0, 99] } }).tyre!.bar).toEqual([min, max]);
    expect(resolveBuild({ ...factoryBuild(GT4), tyre: { id, size, bar: 'soft', other: 7 } }).tyre).toBeNull();
  });

  it('keeps the diameters of a car whose axles are geared together, and names the bound', () => {
    const bound = diameterBound(factoryBuild(STI))!;
    expect(bound.by).toBe('centre-gears');
    const { build, notes } = resolveBuildWithNotes(on(STI, { id: 'street', size: '265/35 R18', other: '245/40 R18' }));
    expect(build.tyre).toEqual({ id: 'street', size: '265/35 R18' });
    expect(notes).toEqual([{ id: 'tyre-diameter', ...bound }]);
    expect(resolveBuildWithNotes(build)).toEqual({ build, notes: [] });
    // Nothing ties the axles of a car that drives one of them.
    for (const id of [M3, FK8, GT4] as const) expect(diameterBound(factoryBuild(id))).toBeNull();
    // What its panel offers for the other axle turns alike.
    const control = buildControls(factoryBuild(STI)).find((c) => c.id === 'tyreOther')!;
    if (control.kind !== 'choice') throw new Error('a choice');
    const offered = control.options(factoryBuild(STI));
    expect(offered.length).toBeGreaterThan(1);
    for (const [value] of offered) expect(turnAlike(donor(STI), drivenTyreSize(donor(STI)), value, bound), value).toBe(true);
  });

  it('holds the bound of a car with a size to each axle where the link names one of them alone', () => {
    // No donor of the builder is such a car yet; the all-wheel-drive 911 has the tyres of one.
    const car = CARS['porsche-911-carrera-4-992'];
    const bound = { by: 'centre-gears', share: 0.0025 } as const;
    const resolved = (size: string) => {
      const notes: Parameters<typeof resolveTyre>[3] = [];
      return { tyre: resolveTyre({ id: car.tyre.id, size }, car, bound, notes), notes };
    };
    expect(resolved('305/40 R20')).toEqual({ tyre: null, notes: [{ id: 'tyre-diameter', ...bound }] });
    expect(resolveTyre({ id: car.tyre.id, size: '305/40 R20' }, car, null, [])).toEqual({ id: car.tyre.id, size: '305/40 R20' });
  });

  it('leaves every tyre on its own axle when the drive goes to another one', () => {
    const wide = resolveBuild(on(M3, { id: 'classic', size: '225/50 R15', other: '205/55 R15' }));
    const driveline = { design: plainDesign(M3, 'front') };
    const moved = editBuild(wide, { driveline });
    expect(evaluateBuild(moved).car.tyre).toMatchObject({ size: '205/55 R15', sizeRear: '225/50 R15' });
    // "Put in the car" of the drivetrain designer does the same, and the way back gives the build it was.
    expect(resolveBuild(planPut('driveline', withUnit(wide, { driveline: driveline.design }), wide).raw)).toEqual(moved);
    expect(editBuild(moved, { driveline: null })).toEqual(wide);
    // On another type alone the 295 of the GT4 stays behind.
    const type = resolveBuild(on(GT4, { id: 'slick', size: drivenTyreSize(donor(GT4)) }));
    expect(evaluateBuild(editBuild(type, { driveline: { design: plainDesign(GT4, 'front') } })).car.tyre).toEqual({ ...donor(GT4).tyre, id: 'slick' });
  });

  it('takes a suspension worked out on another drive with its tyres where they were', () => {
    const d = evaluateBuild(factoryBuild(FK8)).chassisDesign!;
    const unit = { suspension: { ...d, drive: 'rwd' as const, tyreWidthMmR: Millimetres(265) } };
    const { raw } = planPut('suspension', withUnit(factoryBuild(FK8), unit), factoryBuild(FK8));
    expect(evaluateBuild(raw).car.tyre).toMatchObject({ size: '245/30 R20', sizeRear: '265/30 R20' });
  });
});

describe('what the tyres do to the figures', () => {
  const zeroTo100 = (build: CarBuild): number => evaluateBuild(build).zeroTo100S!;

  it('+20 mm at the driven axle takes under 3 % off 0–100 of a car short of grip', () => {
    for (const id of [M3, FK8, GT4] as const) {
      const car = donor(id);
      const wider = sizesAround(drivenTyreSize(car)).find((s) => s.change === 20)!.size;
      const change = zeroTo100(on(id, { id: car.tyre.id, size: wider, other: tyresOf(car, null).other })) / zeroTo100(factoryBuild(id)) - 1;
      expect(change, id).toBeLessThan(-0.003);
      expect(change, id).toBeGreaterThan(-0.03);
    }
  });

  it('and nothing off that of a car short of power', () => {
    // Sixty-odd kilowatts on slicks; 225/50 is as tall as 205/55, so the gearing stays too.
    const small = { engine: { catalogue: 'i2' } } as const;
    const change = zeroTo100(on(M3, { id: 'slick', size: '225/50 R15', other: '205/55 R15' }, small)) / zeroTo100(on(M3, { id: 'slick', size: '205/55 R15' }, small)) - 1;
    expect(Math.abs(change)).toBeLessThan(0.0005);
  });

  it('pressure moves the response of the chassis and neither the lap nor 0–100', () => {
    const size = drivenTyreSize(donor(M3));
    const [soft, usual] = [on(M3, { id: 'classic', size, bar: [BarGauge(1.4), BarGauge(1.9)] }), factoryBuild(M3)].map(evaluateBuild) as [ReturnType<typeof evaluateBuild>, ReturnType<typeof evaluateBuild>];
    expect(soft.lap.lapTime).toBe(usual.lap.lapTime);
    expect(soft.zeroTo100S).toBe(usual.zeroTo100S);
    const figures = (p: typeof soft): string => JSON.stringify(carMetrics(p).map((m) => m.value));
    expect(figures(soft)).not.toBe(figures(usual));
  });
});

describe('the diagnoses of the tyres', () => {
  const ids = (build: CarBuild): string[] => diagnoseBuild(evaluateBuild(build)).map((d) => d.id);

  it('has nothing to say of a donor as made', () => {
    for (const { id } of DONORS) expect(ids(factoryBuild(id)).filter((d) => /^(arch|tyre)/.test(d)), id).toEqual([]);
  });

  it('warns of a tyre the arch has no room for, and lets it be', () => {
    const wide = on(GT4, { id: 'street', size: '335/25 R20' });
    expect(resolveBuild(wide).tyre!.size).toBe('335/25 R20');
    const found = diagnoseBuild(evaluateBuild(wide)).filter((d) => d.id.startsWith('arch'));
    expect(found.map((d) => [d.id, d.severity])).toEqual([['arch-rear', 'warning']]);
    // A tall tyre reaches the arch from inside.
    expect(ids(on(FK8, { id: 'street', size: '285/45 R20' }))).toContain('arch-front');
  });

  it('says a winter tyre overheats on the lap, as the model of the heat has it on every donor', () => {
    for (const id of TYRE_GROUPS.winter) {
      expect(ids(on(M3, { id, size: drivenTyreSize(donor(M3)) }))).toContain('tyre-heat');
      for (const car of [M3, GT4] as const) {
        const p = evaluateBuild(on(car, { id, size: drivenTyreSize(donor(car)) }));
        const powertrain = buildLapPowertrain(p.engine.design, p.engine.published, p.vehicle, p.engine.perf, { kind: 'donor' });
        const bar = BarGauge(2.3);
        const run = new AttackRun(attackSpec(p.car, p.vehicle, powertrain, { tyre: id, sizes: null, pressures: [bar, bar], air: Celsius(20), road: Celsius(30), laps: 2, pace: 'flat-out', resetAfter: null }));
        while (!run.advance(100));
        const [first, second] = run.laps;
        expect(Math.max(...first!.surface.subarray(first!.surface.length - 4)), `${car} on ${id}`).toBeGreaterThan(treadMarks(id).to);
        expect(second!.trace.lapTime, `${car} on ${id}`).toBeGreaterThan(first!.trace.lapTime);
      }
    }
    expect(ids(on(M3, { id: 'street', size: drivenTyreSize(donor(M3)) }))).not.toContain('tyre-heat');
  }, 60_000);

  it('leads to the timed laps only where the site has them', () => {
    expect(attackHref('winter', M3, [])).toBeNull();
    const section = { id: 'tyres', pages: [{ key: 'attack', href: '#/tyres/attack' }] } as unknown as Parameters<typeof attackHref>[2];
    expect(attackHref('winter', M3, [section] as never)).toBe(`#/tyres/attack?t=winter&c=${M3}`);
  });
});

describe('the chain of effects of the builder', () => {
  it('is there once the tyres change, and speaks of the axle they changed on', () => {
    expect(tyreChain(evaluateBuild(factoryBuild(M3)))).toBeNull();
    const wide = evaluateBuild(on(M3, { id: 'classic', size: '225/50 R15', other: '205/55 R15' }));
    const chain = tyreChain(wide)!;
    expect(chain.changed).toEqual([expect.objectContaining({ of: 'width', axle: 1 })]);
    // From the change before, not from the factory: the rear width had been there already.
    const soft = evaluateBuild(on(M3, { ...wide.build.tyre!, bar: [BarGauge(1.9), BarGauge(1.5)] }));
    expect(tyreChain(soft, wide.build)!.changed).toEqual([expect.objectContaining({ of: 'pressure', axle: 1 })]);
  });

  it('has no last change of the tyres where another donor or another drive came', () => {
    const winter = resolveBuild(on(M3, { id: 'winter', size: '225/50 R15', other: '205/55 R15' }));
    expect(tyreChain(evaluateBuild(factoryBuild(GT4)), winter)).toBeNull();
    expect(tyreChain(evaluateBuild(editBuild(winter, { driveline: { design: plainDesign(M3, 'front') } })), winter)).toBeNull();
  });

  it('names the axle of the change it tells where the other one changed otherwise', () => {
    const of = (size: string, other?: string) => tyreChain(evaluateBuild(resolveBuild(on(M3, { id: 'classic', size, ...(other ? { other } : {}) }))))!;
    const both = of('225/50 R15');
    expect(oneChange(both)).toBe(true);
    expect(chainHtml(both)).toContain('ширина шин');
    const apart = of('245/45 R15', '195/60 R15');
    expect(oneChange(apart)).toBe(false);
    expect(chainHtml(apart)).toContain('ширина спереду');
  });
});
