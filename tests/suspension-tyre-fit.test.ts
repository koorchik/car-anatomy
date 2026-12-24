// The hardpoints stand on the tyre (src/suspension/templates/tyre-height.ts, src/suspension-designer/tyre-fit.ts): a
// taller tyre lifts the hub, and the knuckle, the arms and the subframe with it, so the axle's kinematics stay the
// same. A link made before that keeps the car it was made with. And the hardest spring the panel offers does something.

import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { DEG_PER_RAD, Inches, Millimetres, NewtonsPerMm } from '../src/shared/units.ts';
import { evaluateChassis } from '../src/suspension/evaluate-chassis.ts';
import { TYPICAL_TYRE } from '../src/suspension/templates/tyre-height.ts';
import { catalogueChassis } from '../src/suspension-designer/catalogue.ts';
import { decodeChassis } from '../src/suspension-designer/codec.ts';
import { axleRange, paramRange, resolveChassis, sameDesign } from '../src/suspension-designer/constraints.ts';
import { DEFAULT_CHASSIS } from '../src/suspension-designer/defaults.ts';
import { axleOf, withAxle, type ChassisDesign } from '../src/suspension-designer/design.ts';
import { diagnoseChassis } from '../src/suspension-designer/diagnostics.ts';
import { editChassis } from '../src/suspension-designer/edit.ts';
import { chassisPreset, CHASSIS_PRESETS } from '../src/suspension-designer/presets.ts';
import { rideHz } from '../src/suspension-designer/to-spec.ts';
import { onTypicalPoints } from '../src/suspension-designer/typical-points.ts';

const figuresOf = (d: ChassisDesign) => evaluateChassis(catalogueChassis(d));

/** Road tyres from a small hatchback's to an off-roader's, on the front (the plan's limits: 135–355 mm, 25–85 %). */
const TYRES = [
  [155, 80, 13], [195, 65, 15], [205, 55, 16], [225, 45, 17], [255, 35, 19], [305, 30, 20], [255, 55, 18], [235, 75, 15], [265, 70, 17], [285, 75, 16],
] as const;

describe('a taller tyre carries the hardpoints along', () => {
  it('the typical heights are drawn for the default car\'s own tyre', () => {
    const a = axleOf(DEFAULT_CHASSIS, 'F');
    expect([a.tyreWidthMm, a.tyreAspect, a.rimIn]).toEqual([TYPICAL_TYRE.widthMm, TYPICAL_TYRE.aspect, TYPICAL_TYRE.rimIn]);
  });

  for (const layoutF of ['double-wishbone', 'multilink', 'pushrod'] as const) {
    it(`${layoutF}: an axle keeps gaining negative camber on bump and its roll centre above the road, on every tyre`, () => {
      const base = editChassis(DEFAULT_CHASSIS, { drive: 'rwd', layoutF });
      const own = figuresOf(base).axles[0];
      expect(own.camberGain).toBeLessThan(0);
      for (const [tyreWidthMmF, tyreAspectF, rimInF] of TYRES) {
        const d = editChassis(base, { tyreWidthMmF: Millimetres(tyreWidthMmF), tyreAspectF, rimInF: Inches(rimInF) });
        const a = figuresOf(d).axles[0];
        const tyre = `${tyreWidthMmF}/${tyreAspectF} R${rimInF}`;
        // Same links about the hub: the camber the wheel gains is the axle's, not the tyre's.
        expect(a.camberGain * DEG_PER_RAD, tyre).toBeLessThan(-0.6 * Math.abs(own.camberGain * DEG_PER_RAD));
        expect(a.camberGain * DEG_PER_RAD, tyre).toBeGreaterThan(-1.6 * Math.abs(own.camberGain * DEG_PER_RAD));
        expect(a.rollCentreM, tyre).toBeGreaterThan(0);
        expect(a.rollCentreM, tyre).toBeLessThan(0.25);
        expect(Math.abs(a.bumpSteer * DEG_PER_RAD), tyre).toBeLessThan(10);
      }
    }, 60_000);
  }

  it('the off-roader on leaves has an ordinary front axle: a wheel that leans in on bump, a roll centre above the road', () => {
    const front = figuresOf(chassisPreset('leaf-offroader')!.design()).axles[0];
    expect(front.camberGain * DEG_PER_RAD).toBeLessThan(-10);
    expect(front.rollCentreM).toBeGreaterThan(0.03);
  });

  it('gives the heights back when the old tyre returns, and leaves alone those a change sets itself', () => {
    const d = editChassis(DEFAULT_CHASSIS, { drive: 'rwd', layoutF: 'double-wishbone' });
    const there = editChassis(d, { tyreAspectF: 55 });
    expect(there.lowerBallZMmF).toBeGreaterThan(d.lowerBallZMmF + 15);
    expect(there.tieRodZMmF - d.tieRodZMmF).toBeCloseTo(there.lowerPivotZMmF - d.lowerPivotZMmF, 2);
    const back = editChassis(there, { tyreAspectF: d.tyreAspectF });
    for (const key of ['lowerPivotZMmF', 'lowerBallZMmF', 'upperBallZMmF', 'tieRodZMmF'] as const) expect(back[key], key).toBeCloseTo(d[key], 2);
    expect(editChassis(d, { tyreAspectF: 55, lowerPivotZMmF: Millimetres(200) }).lowerPivotZMmF).toBe(200);
  });
});

describe('a tyre slider dragged there and back', () => {
  for (const layoutF of ['double-wishbone', 'multilink', 'pushrod'] as const) {
    it(`${layoutF}: leaves the axle it found, even over rims too small for its ball joints`, () => {
      const d = editChassis(DEFAULT_CHASSIS, { drive: 'rwd', layoutF });
      let out = d;
      for (const rimInF of [16, 15, 14, 13]) out = editChassis(out, { rimInF: Inches(rimInF) });
      // The upper ball joint has moved in to the 13-inch rim.
      expect(out.upperBallZMmF - out.lowerBallZMmF).toBeLessThan(d.upperBallZMmF - d.lowerBallZMmF - 20);
      for (const rimInF of [14, 15, 16, 17, 20, 17]) out = editChassis(out, { rimInF: Inches(rimInF) });
      for (const key of ['lowerPivotZMmF', 'lowerBallZMmF', 'upperBallZMmF', 'tieRodZMmF'] as const) expect(out[key], key).toBeCloseTo(d[key], 2);
      expect(onTypicalPoints(out, 'F')).toBe(true);
    });
  }

  it('moves the points the visitor set with the hub, and only the rest to the typical ones', () => {
    const d = editChassis(editChassis(DEFAULT_CHASSIS, { drive: 'rwd', layoutF: 'double-wishbone' }), { upperBallZMmF: Millimetres(450) });
    const up = editChassis(d, { rimInF: Inches(18) });
    expect(up.upperBallZMmF - d.upperBallZMmF).toBeCloseTo(up.lowerBallZMmF - d.lowerBallZMmF, 2);
    expect(up.upperBallZMmF - d.upperBallZMmF).toBeGreaterThan(10);
  });
});

describe('links made before the hardpoints moved with the tyre', () => {
  // Codes and figures written by the model as it was before the change, over presets, page cars and random designs.
  // The skidpad figures are of the handling model of stage P1 (steady-turn.ts, car-tyre.ts) without that change.
  const OLD = JSON.parse(readFileSync(new URL('./fixtures/chassis-links-before-tyre-fit.json', import.meta.url), 'utf8')) as Array<{
    id: string;
    code: string;
    figures: { rcF: number; rcR: number; cgF: number; cgR: number; hzF: number; hzR: number; roll: number };
  }>;
  for (const { id, code, figures } of OLD) {
    it(`${id} opens as the same car`, () => {
      const d = decodeChassis(code)!;
      expect(sameDesign(resolveChassis(d), d)).toBe(true);
      const perf = figuresOf(d);
      const [f, r] = perf.axles;
      // A track is the road's since stage P2, so the hubs of a leaning wheel moved in: 2 mm of roll centre a degree at most.
      expect(Math.abs(f.rollCentreM * 1000 - figures.rcF)).toBeLessThan(0.6 + 2 * Math.abs(d.camberDegF));
      expect(Math.abs(r.rollCentreM * 1000 - figures.rcR)).toBeLessThan(0.6 + 2 * Math.abs(d.camberDegR));
      expect(Math.abs(f.camberGain * DEG_PER_RAD - figures.cgF)).toBeLessThan(0.06);
      expect(Math.abs(r.camberGain * DEG_PER_RAD - figures.cgR)).toBeLessThan(0.06);
      // What sits on the tyres moves with the model of the tyres (their stiffness follows their size since stage P2), so
      // these hold only as closely as a tyre is soft next to the springs.
      expect(Math.abs(rideHz(d, 'F') / figures.hzF - 1)).toBeLessThan(0.05);
      expect(Math.abs(rideHz(d, 'R') / figures.hzR - 1)).toBeLessThan(0.05);
      expect(Math.abs((perf.rollPerG * DEG_PER_RAD) / figures.roll - 1)).toBeLessThan(0.1);
    });
  }
});

describe('the hardest spring the panel offers', () => {
  it('still changes the ride: past it the body rides on the tyre', () => {
    for (const preset of CHASSIS_PRESETS) {
      const d = preset.design();
      for (const end of ['F', 'R'] as const) {
        const { max, maxWhy } = axleRange(d, end, 'springNmm');
        const at = (k: number): number => rideHz(withAxle(d, end, { springNmm: NewtonsPerMm(max * k) }), end);
        // A tenth more spring still moves the body's frequency by over 1 %; at 0.9 of the tyre it moved it by 0.5 %.
        expect(at(1) / at(1 / 1.1), `${preset.id} ${end}`).toBeGreaterThan(1.01);
        expect(['tyre-rate', 'ride-frequency']).toContain(maxWhy);
        // Named by what stops it: only a spring that reaches 6 Hz stops at the frequency.
        expect(maxWhy === 'ride-frequency', `${preset.id} ${end}`).toBe(at(1) > 5.99);
      }
    }
  });

  it('keeps a stiffer spring a link brings, and the slider then ends at it', () => {
    const { max } = paramRange(DEFAULT_CHASSIS, 'springNmmF');
    const old = resolveChassis({ ...DEFAULT_CHASSIS, springNmmF: max * 2 });
    expect(old.springNmmF).toBeCloseTo(max * 2, 6);
    expect(paramRange(old, 'springNmmF').max).toBeCloseTo(max * 2, 6);
    expect(sameDesign(resolveChassis(old), old)).toBe(true);
  });
});

describe('a diagnosis that comes from the typical points says so', () => {
  it('a joint a little past its limit is a note on the catalogue car, and a warning on points the visitor moved', () => {
    const car = CHASSIS_PRESETS.find((p) => p.id === 'porsche-718-cayman-gt4')!.design();
    expect(onTypicalPoints(car, 'R')).toBe(true);
    const joint = (d: ChassisDesign) => diagnoseChassis(d, figuresOf(d)).find((x) => x.id === 'joint');
    expect(figuresOf(car).axles[1].jointUse).toBeGreaterThan(1);
    expect(joint(car)?.severity).toBe('note');
    const moved = editChassis(car, { diffOutputYMmR: Millimetres(car.diffOutputYMmR + 40) });
    expect(onTypicalPoints(moved, 'R')).toBe(false);
    expect(joint(moved)?.severity).toBe('warning');
  });

  it('the axles of every catalogue car and typical preset stand on typical points, on their own tyres', () => {
    for (const id of ['bmw-m3-e30', 'civic-type-r-fk8', 'porsche-911-carrera-t-992', 'subaru-wrx-sti-va', 'comfort-sedan', 'leaf-offroader']) {
      const d = CHASSIS_PRESETS.find((p) => p.id === id)!.design();
      expect(onTypicalPoints(d, 'F'), `${id} F`).toBe(true);
      // The off-roader's rear axle hangs on its own leaves.
      if (id !== 'leaf-offroader') expect(onTypicalPoints(d, 'R'), `${id} R`).toBe(true);
    }
  });

  it('a strut\'s strong anti-dive is laid on the template\'s strut, and no control is asked for that it lacks', () => {
    const d = CHASSIS_PRESETS.find((p) => p.id === 'civic-type-r-fk8')!.design();
    const dive = diagnoseChassis(d, figuresOf(d)).find((x) => x.id === 'anti-dive')!;
    expect(dive.severity).toBe('note');
    expect(dive.text).toContain('JTEKT');
    expect(dive.fix).toBeUndefined();
  });
});
