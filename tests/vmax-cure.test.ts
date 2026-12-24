// Advice on a car its rev limiter holds (stage N4): the number the diagnosis names is one the model has tried, so whoever
// sets it gets the speed it promises. A rule ("a taller final drive") cannot know: on the limiter of a middle gear a little
// taller final drive makes the car slower, and a shorter one makes it slower at first too.
import { describe, expect, it } from 'vitest';
import { factoryBuild, FINAL_DRIVE } from '../src/car-designer/build.ts';
import { diagnoseBuild } from '../src/car-designer/diagnostics.ts';
import { evaluateBuild, type CarPerformance } from '../src/car-designer/evaluate.ts';
import { resolveBuild } from '../src/car-designer/resolve.ts';
import { DEFAULT_GEARBOX_DESIGN, type GearboxDesign } from '../src/gearbox-designer/design.ts';
import { resolveGearboxDesign } from '../src/gearbox-designer/constraints.ts';
import { diagnoseGearbox } from '../src/gearbox-designer/diagnostics.ts';
import { editGearboxDesign } from '../src/gearbox-designer/edit.ts';
import { evaluateGearbox } from '../src/gearbox-designer/evaluate.ts';
import { catalogueGearboxPresets } from '../src/gearbox-designer/presets.ts';
import { assessGearbox } from '../src/gearbox-designer/reliability.ts';
import { vmaxCure } from '../src/gearbox-designer/vmax-cure.ts';
import type { CarId } from '../src/data/ids.ts';

const DONORS = ['bmw-m3-e30', 'civic-type-r-fk8', 'porsche-718-cayman-gt4', 'porsche-911-carrera-t-992', 'subaru-wrx-sti-va'] as const;
const build = (donor: CarId, finalDrive: number): CarPerformance => evaluateBuild(resolveBuild({ ...factoryBuild(donor), finalDrive }));

describe('the advice of the car builder', () => {
  it('names the gear the car is held in, and a final drive that gives the speed it promises', () => {
    let held = 0;
    for (const donor of DONORS) {
      for (const finalDrive of [2, 2.6, 3.4, 4.05, 5]) {
        const p = build(donor, finalDrive);
        const at = `${donor} ${finalDrive}`;
        const said = diagnoseBuild(p).find((d) => d.id === 'limiter' || d.id === 'gap');
        const cure = p.gearbox.vmaxCure;
        expect(!!said, at).toBe(!!cure);
        if (!cure) continue;
        held++;
        expect(p.vmaxAtLimiter, at).toBe(true);
        // Top gear is blamed only when the car is in it.
        expect(said!.id, at).toBe(p.vmaxGear === p.gearbox.gears.length ? 'limiter' : 'gap');
        expect(cure.final!.value, at).toBeGreaterThanOrEqual(FINAL_DRIVE.min);
        const after = build(donor, cure.final!.value).vmaxKmh;
        expect(Math.abs(after - cure.final!.kmh), at).toBeLessThan(1);
        expect(after, at).toBeGreaterThan(p.vmaxKmh);
      }
    }
    expect(held).toBeGreaterThan(5);
  }, 120_000);

  it('is silent where no gearing is faster: the limiter then costs nothing', () => {
    for (const donor of DONORS) {
      const best = Math.max(...[2, 2.5, 3, 3.5, 4, 4.5].map((fd) => build(donor, fd).vmaxKmh));
      for (const fd of [2, 2.5, 3, 3.5, 4, 4.5]) {
        const p = build(donor, fd);
        if (p.vmaxAtLimiter && !p.gearbox.vmaxCure) expect(best - p.vmaxKmh, `${donor} ${fd}`).toBeLessThan(0.6);
      }
    }
  }, 120_000);
});

describe('the advice of the gearbox designer', () => {
  const tall = resolveGearboxDesign({ ...DEFAULT_GEARBOX_DESIGN, gears: 5, topRatio: 0.5, directGear: 0, progression: 0, finalDrive: 3.6 });

  it('raises the top speed by either lever', () => {
    let gaps = 0;
    for (const finalDrive of [2.6, 3, 3.4, 3.8, 4.2, 4.6, 5]) {
      const d = editGearboxDesign(tall, { finalDrive });
      const e = evaluateGearbox(d);
      const cure = e.vmaxCure;
      const said = diagnoseGearbox(d, e, assessGearbox(e)).find((x) => x.id === 'gap' || x.id === 'limiter');
      expect(!!said, `${finalDrive}`).toBe(!!cure);
      if (!cure) continue;
      if (e.vmaxGear < d.gears) gaps++;
      const tried: Array<[Partial<GearboxDesign>, number]> = [];
      if (cure.final) tried.push([{ finalDrive: cure.final.value }, cure.final.kmh]);
      if (cure.ratio) tried.push([{ ratios: Array.from({ length: d.gears }, (_, i) => (i === cure.ratio!.gear - 1 ? cure.ratio!.value : (d.ratios[i] ?? null))) }, cure.ratio.kmh]);
      expect(tried.length).toBeGreaterThan(0);
      for (const [patch, kmh] of tried) {
        const after = evaluateGearbox(editGearboxDesign(d, patch)).vmaxKmh;
        expect(after, `${finalDrive} ${JSON.stringify(patch)}`).toBeGreaterThan(e.vmaxKmh);
        expect(Math.abs(after - kmh), `${finalDrive} ${JSON.stringify(patch)}`).toBeLessThan(2.5);
      }
    }
    expect(gaps).toBeGreaterThan(0);
  }, 60_000);
});

describe('the advice on a copy of a real gearbox', () => {
  it('names only numbers the designer can set, so each lever gains', () => {
    for (const { design } of catalogueGearboxPresets()) {
      let levers = 0;
      for (const finalDrive of [2, 3.2, 3.95, 5.4]) {
        const d = editGearboxDesign(design, { finalDrive });
        const e = evaluateGearbox(d);
        if (!e.vmaxCure) continue;
        const { final, ratio } = e.vmaxCure;
        const at = `${d.car} ${d.type} ${finalDrive}`;
        levers++;
        if (final) {
          const after = evaluateGearbox(editGearboxDesign(d, { finalDrive: final.value })).vmaxKmh;
          expect(after, at).toBeGreaterThan(e.vmaxKmh);
          expect(Math.abs(after - final.kmh), at).toBeLessThan(1);
        }
        if (!ratio) continue;
        const ratios = Array.from({ length: d.gears }, (_, i) => (i === ratio.gear - 1 ? ratio.value : (d.ratios[i] ?? null)));
        expect(evaluateGearbox(editGearboxDesign(d, { ratios })).vmaxKmh, `${at}, gear ${ratio.gear}`).toBeGreaterThan(e.vmaxKmh);
      }
      expect(levers, `${design.car} ${design.type}`).toBeGreaterThan(0);
    }
  }, 60_000);
});

describe('vmaxCure', () => {
  // The limiter gives 800 / i, the drag 50 · i: the two meet at an overall ratio of 4, at 200 km/h.
  const topKmh = (_: number, overall: number): number => Math.min(800 / overall, 50 * overall);
  const car = { directGear: 0, finalDrive: 4, finalRange: { min: 2, max: 8.5 }, cutFinal: (ratio: number): number => ratio, topKmh };

  it('brings a gear to where the limiter and the drag meet, by the smaller change of the final drive', () => {
    const cure = vmaxCure({ ...car, gears: [{ ratio: 1.5, overall: 6 }, { ratio: 0.5, overall: 2 }], vmaxKmh: 800 / 6, vmaxGear: 1 })!;
    expect(cure.final!.value).toBeCloseTo((4 * 4) / 6, 1);
    expect(cure.final!.kmh).toBeCloseTo(200, 0);
    expect(cure.ratio).toMatchObject({ gear: 2 });
    expect(cure.ratio!.value).toBeCloseTo(1, 1);
    // The other way when the lengthening is out of the final drive's range.
    const short = vmaxCure({ ...car, finalRange: { min: 3, max: 8.5 }, gears: [{ ratio: 1.5, overall: 6 }, { ratio: 0.5, overall: 2 }], vmaxKmh: 800 / 6, vmaxGear: 1 })!;
    expect(short.final!.value).toBeCloseTo(8, 0);
  });

  it('promises what the teeth that can be cut give, not the number asked for', () => {
    // Wheels of a ten-tooth pinion: 2.67 becomes 2.7.
    const cutFinal = (ratio: number): number => Math.round(ratio * 10) / 10;
    const cure = vmaxCure({ ...car, cutFinal, gears: [{ ratio: 1.5, overall: 6 }], vmaxKmh: 800 / 6, vmaxGear: 1 })!;
    expect(cure.final!.kmh).toBeCloseTo(topKmh(0, (6 * cutFinal(cure.final!.value)) / 4), 9);
    expect(cure.final!.kmh).toBeGreaterThan(195);
  });

  it('leaves a direct gear alone, for its shafts are locked together and it has no teeth to change', () => {
    const cure = vmaxCure({ ...car, directGear: 1, gears: [{ ratio: 1, overall: 6 }], vmaxKmh: 800 / 6, vmaxGear: 1 })!;
    expect(cure.ratio).toBeNull();
    expect(cure.final!.kmh).toBeCloseTo(200, 0);
  });

  it('has none for a car as fast as its power', () => {
    expect(vmaxCure({ ...car, gears: [{ ratio: 1, overall: 4 }], vmaxKmh: 200, vmaxGear: 1 })).toBeNull();
  });
});
