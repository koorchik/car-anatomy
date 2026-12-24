// The tyres of the car's drive (tyres plan, stage T5a): what a visitor puts on it and its address, and the car's tyres
// painted by their temperature. The heat itself in the load: vehicle-step.test.ts; on the lap: lap-drive.test.ts.

import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { factoryBuild, isFactory } from '../src/car-designer/build.ts';
import { buildTyres, onTyres } from '../src/car-designer/drive-tyres.ts';
import { resolveBuild } from '../src/car-designer/resolve.ts';
import { pressureRange } from '../src/car-designer/tyres.ts';
import { BarGauge, Celsius } from '../src/shared/units.ts';
import { usualPressure } from '../src/tyres/refit.ts';
import { treadMarks } from '../src/tyres/warmth.ts';
import { AS_MADE, queryOfTyres, tyresOfQuery, type DriveTyreState } from '../src/ui/car/drive-tyre-state.ts';
import { TYRE_IDS } from '../src/vehicle/vehicle.ts';

const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });
const { CarAssembly, carInputs } = await import('../src/scene/car/assembly.ts');
const { TyreTint } = await import('../src/scene/car/tyre-tint.ts');

const gt4 = factoryBuild('porsche-718-cayman-gt4');

describe('other tyres on the car of the drive', () => {
  it('leave a car as made that gets none, or its own type', () => {
    expect(onTyres(gt4, {})).toBe(gt4);
    expect(isFactory(onTyres(gt4, { id: buildTyres(gt4).id }))).toBe(true);
  });

  it('come in the car’s own sizes, each type at its usual pressure', () => {
    const { size, other } = buildTyres(gt4);
    for (const id of TYRE_IDS) expect(buildTyres(onTyres(gt4, { id }))).toEqual({ id, size, other, bar: [usualPressure(id), usualPressure(id)] });
  });

  it('keep a build’s own pressures on its own type, and take a stranger’s to what the type allows', () => {
    const build = resolveBuild({ ...gt4, tyre: { id: 'semi', size: buildTyres(gt4).size, bar: [BarGauge(2.1), BarGauge(2.2)] } });
    expect(buildTyres(onTyres(build, { id: 'semi' })).bar).toEqual([2.1, 2.2]);
    const { min, max } = pressureRange('semi');
    expect(buildTyres(onTyres(build, { bar: [BarGauge(0.2), BarGauge(4.9)] })).bar).toEqual([min, max]);
  });
});

describe('the address of the drive’s tyres', () => {
  const asked = (state: DriveTyreState, before = AS_MADE): DriveTyreState => {
    const { t, y } = queryOfTyres(state);
    return tyresOfQuery({ ...(t && { t }), ...(y && { y }) }, before);
  };

  it('is empty for a drive as it opens, and gives back what was set', () => {
    expect(queryOfTyres(AS_MADE)).toEqual({ t: null, y: null });
    const set: DriveTyreState = { on: true, air: Celsius(-4), road: Celsius(31), id: 'slick', bar: [BarGauge(1.9), BarGauge(2)] };
    expect(asked(set)).toEqual(set);
    expect(asked({ ...AS_MADE, id: 'semi' })).toEqual({ ...AS_MADE, id: 'semi' });
  });

  it('keeps the switch and the weather from car to car, but neither the type nor the pressures', () => {
    const before: DriveTyreState = { on: true, air: Celsius(5), road: Celsius(9), id: 'semi', bar: [BarGauge(2), BarGauge(2)] };
    expect(tyresOfQuery({}, before)).toEqual({ on: true, air: 5, road: 9 });
  });

  it('opens a cut or a strange one on what it can read, inside what the panel allows', () => {
    const code = (o: unknown): string => Buffer.from(JSON.stringify(o)).toString('base64url');
    expect(tyresOfQuery({ t: 'square', y: 'eyJ3' }, AS_MADE)).toEqual(AS_MADE);
    expect(tyresOfQuery({ y: code(null) }, AS_MADE)).toEqual(AS_MADE);
    expect(tyresOfQuery({ y: code({ warm: 'yes', air: 900, temperature: 'x', bar: [2] }) }, AS_MADE)).toEqual({ on: false, air: 45, road: 20 });
  });
});

describe('the car’s tyres by their temperature', () => {
  const { chassisModel } = new CarAssembly(carInputs('porsche-718-cayman-gt4'));
  const materials = [chassisModel.front, chassisModel.rear].flatMap((axle) => ([0, 1] as const).map((side) => axle.tyreMaterials!(side)));
  const look = (): string[] => materials.flat().map((m) => `${m.color.getHexString()} ${m.emissive.getHexString()}`);

  it('take each its own colour, whole and in the X-ray, and give the rubber back', () => {
    // A tyre of its own for each wheel, or the last one painted would paint all four.
    expect(new Set(materials.flat()).size).toBe(8);
    const rubber = look();
    const tint = new TyreTint(chassisModel);
    const { cold, from, overheated } = treadMarks('semi');
    tint.show('semi', [cold, from, overheated, from]);
    const [fl, fr, rl, rr] = materials.map(([whole]) => whole!.color);
    expect(new Set([fl, fr, rl].map((c) => c!.getHexString())).size).toBe(3);
    expect(rr!.equals(fr as THREE.Color)).toBe(true);
    for (const [k, m] of look().entries()) expect(m).not.toBe(rubber[k]);
    tint.clear();
    expect(look()).toEqual(rubber);
  });
});
