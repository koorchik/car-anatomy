// Fuel sprayed into the cylinder (src/combustion/evaporation.ts) and a pre-chamber's jets (prechamber.ts): what each does
// to the charge and to the burn, against a cylinder that breathes a ready mixture and has a plug.

import { describe, expect, it } from 'vitest';
import type { Operating } from '../src/combustion/cylinder.ts';
import { runCycle } from '../src/combustion/cycle.ts';
import { EVAPORATES, evaporatedIn } from '../src/combustion/evaporation.ts';
import { knockOf } from '../src/combustion/knock.ts';
import { findMbt, knockLimitedSpark } from '../src/combustion/mbt.ts';
import { jetDelay } from '../src/combustion/prechamber.ts';
import { FULL_THROTTLE, JETS_MEASURED, jetsAt, SQUARE_HALF_LITRE } from '../src/combustion/reference.ts';
import { FUELS } from '../src/designer/fuels.ts';
import type { CrankDegrees } from '../src/shared/units.ts';
import { evaporationOf, petrolOf } from '../src/ui/cylinder/setup.ts';

const port: Operating = { ...FULL_THROTTLE, fuel: petrolOf('ai95') };
const direct: Operating = { ...port, evaporation: evaporationOf('ai95') };
/** The one gas of the cylinder as its intake closes. */
const chargeAt = (o: Operating, c = SQUARE_HALF_LITRE) => {
  const record = runCycle(c, o);
  return { record, kelvin: record.freshTemperature[Math.floor(c.intake.closes / record.step)]!, air: record.sums.air };
};

describe('fuel sprayed into the cylinder', () => {
  it('cools the charge by the measured 14 K at λ 1, and traps more air', () => {
    const a = chargeAt(port);
    const b = chargeAt(direct);
    const { directCooling } = FUELS.ai95;
    expect(directCooling).toBe(14);
    // The colder air has come in with less of its own heat to give, and the walls have given it more.
    expect(a.kelvin - b.kelvin).toBeGreaterThan(0.8 * directCooling);
    expect(a.kelvin - b.kelvin).toBeLessThan(1.3 * directCooling);
    expect(b.air / a.air).toBeGreaterThan(1.02);
    expect(b.air / a.air).toBeLessThan(1 + 14 / 300);
    expect(b.record.sums.netWork).toBeGreaterThan(a.record.sums.netWork);
  });

  it('takes no more heat than the fuel can: about the 70 % of petrol\'s latent heat that the same measurement found', () => {
    // 350 kJ/kg to turn petrol to vapour (Heywood, table D.4).
    const share = evaporationOf('ai95').heat / 350e3;
    expect(share).toBeGreaterThan(0.6);
    expect(share).toBeLessThan(0.75);
  });

  it('cools E85 by its own measured 49 K, again about 70 % of what its latent heat could, and brings more air than the designer counts', () => {
    const e85: Operating = { ...FULL_THROTTLE, fuel: petrolOf('e85') };
    const [a, b] = [chargeAt(e85), chargeAt({ ...e85, evaporation: evaporationOf('e85') })];
    expect(a.kelvin - b.kelvin).toBeGreaterThan(0.8 * 49);
    expect(a.kelvin - b.kelvin).toBeLessThan(1.3 * 49);
    // 85 % of ethanol by volume with 846 kJ/kg and the rest petrol with 350.
    expect(evaporationOf('e85').heat / (0.86 * 846e3 + 0.14 * 350e3)).toBeCloseTo(0.7, 1);
    // Methanol has 1160 kJ/kg (IEA AMF) and is taken no colder than E85: well under what it could.
    expect(evaporationOf('methanol').heat).toBeLessThan(0.7 * 1160e3);
    // What the designer adds to the density, K, is within what the filling cylinder draws in for it.
    for (const [cold, warm] of [[b, a], [chargeAt(direct), chargeAt(port)]] as const) {
      const more = FULL_THROTTLE.intakeTemperature * (1 - warm.air / cold.air);
      const counted = (8 / 14) * (cold === b ? 49 : 14);
      expect(more / counted).toBeGreaterThan(1);
      expect(more / counted).toBeLessThan(1.4);
    }
  });

  it('cools more with a richer mixture, which brings more fuel', () => {
    const drop = (lambda: number) => chargeAt({ ...port, lambda }).kelvin - chargeAt({ ...direct, lambda }).kelvin;
    expect(drop(0.8)).toBeGreaterThan(1.15 * drop(1.1));
  });

  it('delays knock at equal settings, and lets the spark come earlier', () => {
    const squeezed = { ...SQUARE_HALF_LITRE, compression: 13 };
    const at = (o: Operating) => {
      const most = findMbt(squeezed, o);
      return { knock: knockOf(runCycle(squeezed, { ...o, spark: -20 as CrankDegrees })), limit: knockLimitedSpark(squeezed, { ...o, spark: most.spark }, most.record.sums.next)! };
    };
    const a = at(port);
    const b = at(direct);
    expect(a.knock).not.toBeNull();
    if (b.knock) {
      expect(b.knock.angle).toBeGreaterThan(a.knock!.angle);
      expect(b.knock.share).toBeLessThan(a.knock!.share);
    }
    expect(b.limit).toBeLessThan(a.limit - 1);
  });

  it('takes all of the heat however early the intake closes', () => {
    const e = evaporationOf('ai95');
    for (const shut of [440, 500, 590, 640]) {
      let all = 0;
      for (let a = 340; a < 660; a += 0.125) all += evaporatedIn(e, a, a + 0.125, shut);
      expect(all, `${shut}`).toBeCloseTo(1, 9);
      expect(evaporatedIn(e, shut, 720, shut), `${shut}`).toBe(0);
    }
    expect(EVAPORATES.opens).toBeGreaterThan(360);
  });

  it('leaves the cylinder that breathes a ready mixture as it was', () => {
    const a = runCycle(SQUARE_HALF_LITRE, port);
    const b = runCycle(SQUARE_HALF_LITRE, { ...port, evaporation: undefined, prechamber: false });
    expect(Array.from(b.pressure)).toEqual(Array.from(a.pressure));
  });
});

describe('a pre-chamber', () => {
  const burns = (lambda: number, prechamber: boolean) => {
    const { record, spark } = findMbt(SQUARE_HALF_LITRE, { ...jetsAt(lambda), prechamber });
    expect(Math.abs(record.sums.netPressure / 3.3e5 - 1)).toBeLessThan(0.12);
    return { start: record.sums.ca10! - spark, main: record.sums.ca90! - record.sums.ca10! };
  };

  it('shortens both parts of the burn by as much as the patent measured', () => {
    for (const { lambda, plug: [plugStart, plugMain], jets: [jetStart, jetMain] } of JETS_MEASURED.slice(1)) {
      const plug = burns(lambda, false);
      const jets = burns(lambda, true);
      expect(jets.start, `λ ${lambda}`).toBeLessThan(plug.start);
      expect(jets.main, `λ ${lambda}`).toBeLessThan(plug.main);
      expect(Math.abs(jets.start / plug.start - jetStart / plugStart), `λ ${lambda} start`).toBeLessThan(0.03);
      expect(Math.abs(jets.main / plug.main - jetMain / plugMain), `λ ${lambda} main`).toBeLessThan(0.07);
    }
  });

  it('starts the burn never before its own spark', () => {
    for (let lambda = 0.7; lambda <= 1.5; lambda += 0.05) expect(jetDelay(lambda)).toBeGreaterThanOrEqual(0);
  });
});
