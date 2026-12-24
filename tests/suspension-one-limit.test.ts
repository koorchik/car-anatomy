// One truth about a car's handling (stage P1 of the audit of 2026-12-23): the designer's quick estimate, the free car of
// the handling scene and the lap take one tyre and one set of terms, so they may not disagree about the same car. What
// is asserted is physical or published, never a number of this model:
// - a production car understeers in the linear range, so none has a critical speed (Milliken: a car with a positive
//   gradient is stable at any speed), the swing-axle Corvair included (NHTSA found it understeering up to about 0.4 g);
// - μ is what a typical whole car holds, whichever model holds it;
// - the gradient of a skidpad comes from the rise through 0.1–0.4 g, not from what follows the loss of the circle.

import { describe, expect, it } from 'vitest';
import { SUSPENSION_PAGES } from '../src/data/suspensions.ts';
import { Degrees, Gravities, Millimetres, RAD_PER_DEG } from '../src/shared/units.ts';
import { DEFAULT_CHASSIS } from '../src/suspension-designer/defaults.ts';
import type { ChassisDesign } from '../src/suspension-designer/design.ts';
import { editChassis } from '../src/suspension-designer/edit.ts';
import { CHASSIS_CATALOGUE, catalogueChassis } from '../src/suspension-designer/catalogue.ts';
import { diagnoseChassis } from '../src/suspension-designer/diagnostics.ts';
import { HANDLING_HOT_HATCH, rollChassis, rollSpec } from '../src/suspension-designer/roll-cars.ts';
import { chassisTyres } from '../src/suspension/chassis-tyres.ts';
import { evaluateChassis } from '../src/suspension/evaluate-chassis.ts';
import { COMPLIANCE_ILLUSTRATIVE } from '../src/suspension/free-car.ts';
import { typicalPeaks } from '../src/suspension/lap.ts';
import { peaksLimit } from '../src/suspension/limit-breakdown.ts';
import { runSkidpad } from '../src/suspension/skidpad.ts';
import { runStepSteer } from '../src/suspension/step-steer.ts';
import { UndersteerBreakdown } from '../src/suspension/understeer-breakdown.ts';
import { PEAK_OVER_MU, TYRE_MU } from '../src/vehicle/tyre-data.ts';
import { TYRES, type TyreId } from '../src/vehicle/vehicle.ts';

const G = 9.80665;

/** Every real car of the suspension section, once: the catalogue's and the pages'. */
const CARS_SHOWN = new Map<string, ChassisDesign>();
for (const e of CHASSIS_CATALOGUE) CARS_SHOWN.set(`catalogue ${e.id}`, e.design);
for (const page of SUSPENSION_PAGES) for (const c of page.cars) if (![...CARS_SHOWN.values()].includes(c.design)) CARS_SHOWN.set(`${page.id} ${c.link.car}`, c.design);

const estimate = (d: ChassisDesign) => evaluateChassis(catalogueChassis(d));
const free = (d: ChassisDesign) => rollChassis(rollSpec(d, d.car));

describe('one truth about understeer', () => {
  it('no production car is unstable at speed, the ones with the engine behind the rear axle included', () => {
    expect(CARS_SHOWN.size).toBeGreaterThan(20);
    for (const [name, d] of CARS_SHOWN) {
      const perf = estimate(d);
      if (d.car === null && name.endsWith('chevrolet-corvair')) {
        // Chevrolet asked for softer front tyres to keep it from oversteering, and the model fills all four alike: near
        // neutral, with a critical speed no such car reached.
        expect(Math.abs(perf.understeerPerG) / RAD_PER_DEG, name).toBeLessThan(0.5);
        expect(perf.criticalSpeedMs * 3.6, name).toBeGreaterThan(200);
      } else {
        expect(perf.understeerPerG, name).toBeGreaterThan(0);
        expect(perf.criticalSpeedMs, name).toBe(Infinity);
      }
      expect(diagnoseChassis(d, perf).filter((x) => x.severity === 'fatal').map((x) => x.id), name).toEqual([]);
    }
  });

  it('nor on the narrow tyres of the 1980s', () => {
    for (const [name, d] of CARS_SHOWN) {
      if (d.tyre === 'slick') continue;
      const classic = { ...d, tyre: 'classic' as const };
      expect(diagnoseChassis(classic, estimate(classic)).filter((x) => x.id === 'unstable'), name).toEqual([]);
    }
  });

  it('the estimate has the terms the free car has, each as large', () => {
    for (const id of ['civic-type-r-fk8', 'porsche-911-carrera-t-992', 'subaru-wrx-sti-va']) {
      const d = CARS_SHOWN.get(`catalogue ${id}`)!;
      const quick = estimate(d);
      const run = new UndersteerBreakdown(free(d)).finish();
      const t = quick.understeerTerms;
      expect(Object.values(t).reduce((s, v) => s + v, 0), id).toBeCloseTo(quick.understeerPerG, 10);
      expect(Math.abs(t.aligning - run.shares.aligning) / RAD_PER_DEG, id).toBeLessThan(0.1);
      expect(Math.abs(t.compliance / run.shares.compliance - 1), id).toBeLessThan(0.1);
      // The rest is the skidpad's own speeding up (steady-turn.ts): the free car reads a little more, never less.
      const gap = (run.total - quick.understeerPerG) / RAD_PER_DEG;
      expect(gap, id).toBeGreaterThan(0);
      expect(gap, id).toBeLessThan(0.5);
    }
  }, 60_000);

  it('the skidpad reads its gradient before the car leaves the circle, on every tyre', () => {
    for (const d of [HANDLING_HOT_HATCH, CARS_SHOWN.get('catalogue bmw-m3-e30')!, CARS_SHOWN.get('trailing-arm citroen-2cv')!]) {
      for (const tyre of ['classic', 'street', 'semi', 'slick'] as const) {
        const chassis = free({ ...d, tyre });
        const whole = runSkidpad(chassis).result.gradient;
        // The same car stopped just past the linear range has no loss of the circle to read.
        const stopped = runSkidpad(chassis, { untilG: Gravities(0.45) }).result.gradient;
        expect(whole / stopped, `${d.car} ${tyre}`).toBeCloseTo(1, 2);
      }
    }
  }, 60_000);
});

describe('one meaning of the tyre’s μ', () => {
  it('its peaks are the lap’s rule on a typical car', () => {
    for (const id of Object.keys(PEAK_OVER_MU) as TyreId[]) {
      const p = typicalPeaks(TYRES[id]);
      expect(p.across / TYRE_MU[id], id).toBeCloseTo(PEAK_OVER_MU[id].across, 3);
      expect(p.along / TYRE_MU[id], id).toBeCloseTo(PEAK_OVER_MU[id].along, 3);
    }
  });

  it('the tyres of a catalogue car, each at its peak, hold the lap’s μ within a tenth, and slicks within a sixth', () => {
    // The lap leaves out how the wheels lean in the turn, which costs a tyre some per cent, more at a slick’s loads, and
    // that the tyres slow the car they turn, which the skidpad counts (tests/suspension-limit.test.ts).
    for (const e of CHASSIS_CATALOGUE) {
      for (const tyre of [e.design.tyre, 'slick'] as const) {
        const chassis = free({ ...e.design, tyre });
        const held = peaksLimit(chassis, chassisTyres(chassis)) / G / TYRE_MU[tyre];
        expect(Math.abs(held - 1), `${e.id} ${tyre} ${held.toFixed(3)}`).toBeLessThan(tyre === 'slick' ? 1 / 6 : 0.1);
      }
    }
  });

  it('the bars still move the limit: no refit hides a car that puts all its transfer on one axle', () => {
    for (const id of ['catalogue subaru-wrx-sti-va', 'catalogue porsche-718-cayman-gt4', 'double-wishbone mazda-mx5-nd']) {
      const d = CARS_SHOWN.get(id)!;
      const nose = { ...d, barMmF: Millimetres(40), barMmR: Millimetres(0) };
      expect(estimate(nose).frontTransferShare, id).toBeGreaterThan(estimate(d).frontTransferShare + 0.05);
      expect(estimate(nose).skidpadAcc, id).toBeLessThan(0.98 * estimate(d).skidpadAcc);
    }
  });

  it('a stiff rear bar raises the limit of a front-driven car, in the estimate as in the free car', () => {
    // It keeps load on the inner front wheel, which is the one that runs out of pull: why such cars lift a rear wheel.
    const d = CARS_SHOWN.get('catalogue civic-type-r-fk8')!;
    const [none, stiff] = [0, 40].map((barMmR) => ({ ...d, barMmF: Millimetres(0), barMmR: Millimetres(barMmR) }));
    const gain = [
      estimate(stiff!).skidpadAcc / estimate(none!).skidpadAcc,
      runSkidpad(free(stiff!)).result.limitAy / runSkidpad(free(none!)).result.limitAy,
    ];
    expect(Math.min(...gain)).toBeGreaterThan(1.05);
    expect(Math.abs(gain[0]! - gain[1]!)).toBeLessThan(0.02);
  }, 60_000);
});

describe('the lean of the tyres at the limit', () => {
  // A tyre that leans into the turn pushes that way (camber thrust), one that leans out of it pushes the other way, so
  // more negative static camber raises the limit of a car on an ordinary road tyre and positive camber lowers it.
  const at = (camber: number) => editChassis(DEFAULT_CHASSIS, { camberDegF: Degrees(camber), camberDegR: Degrees(camber) });

  it('every degree of negative camber adds to the limit, by as much in the estimate as in the free car', () => {
    const cambers = [-3, -2, -1, 0, 1];
    const quick = cambers.map((c) => estimate(at(c)).skidpadAcc);
    for (let i = 1; i < quick.length; i++) expect(quick[i]!, `${cambers[i]}°`).toBeLessThan(quick[i - 1]!);
    for (const tyre of ['touring', 'street'] as const) {
      const [low, high] = [-3, 1].map((c) => ({ ...at(c), tyre }));
      const driven = (d: ChassisDesign): number => runSkidpad(free(d)).result.limitAy;
      expect(Math.abs(estimate(low!).skidpadAcc / estimate(high!).skidpadAcc - driven(low!) / driven(high!)), tyre).toBeLessThan(0.02);
    }
  }, 60_000);
});

describe('the step of the steering', () => {
  it('more understeer: less turn for the same steer, sooner there, with more overshoot', () => {
    // The bicycle model: a larger gradient raises the yaw frequency and lowers its damping, while the gain
    // u/(L + K·u²) falls (Milliken & Milliken, Race Car Vehicle Dynamics, ch. 5–6).
    const chassis = free(CARS_SHOWN.get('catalogue civic-type-r-fk8')!);
    const at = (k: number) =>
      runStepSteer(chassis, { car: { compliance: { ...COMPLIANCE_ILLUSTRATIVE, steerPerN: [COMPLIANCE_ILLUSTRATIVE.steerPerN[0] * k, 0] } } }).result;
    const [none, some, twice] = [at(0), at(1), at(2)];
    expect(some.yawGain).toBeLessThan(none.yawGain);
    expect(twice.yawGain).toBeLessThan(some.yawGain);
    expect(some.overshoot).toBeGreaterThan(none.overshoot);
    expect(twice.overshoot).toBeGreaterThan(some.overshoot);
    expect(some.responseTime).toBeLessThan(none.responseTime);
    expect(twice.responseTime).toBeLessThan(some.responseTime);
  });
});
