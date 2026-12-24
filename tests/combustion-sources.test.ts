// The constants of the cylinder and of the valve gear against the documents their entries in sources/models/combustion.jsonl
// name: the numbers here are those of the documents, not of the code. What the whole cycle gives with them is held by
// combustion-cycle.test.ts and combustion-diesel.test.ts.

import { describe, expect, it } from 'vitest';
import { laminarSpeed, releasedShare } from '../src/combustion/burn.ts';
import { burntMakeup, DISSOCIATION, newTiedHeat, tiedHeat } from '../src/combustion/dissociation.ts';
import { AIR, burntGas, enthalpy } from '../src/combustion/gas.ts';
import { COMBUSTION_SPEED, SWIRL_CLOSED, SWIRL_OPEN, woschni } from '../src/combustion/heat-loss.ts';
import { AJ133, AJ133_FIRED, DIESEL, F1A, PART_THROTTLE, PETROL } from '../src/combustion/reference.ts';
import { OUTSIDE_AIR } from '../src/engine/cylinder-of.ts';
import { liveTiming, restingState, ruleSchedule, type VariableValves } from '../src/engine/valve-control.ts';
import { CrankDegrees, CrankRpm, type KelvinAbsolute, type MetresPerS, Millimetres } from '../src/shared/units.ts';
import { PA_PER_ATM } from '../src/shared/units.ts';

/** CODATA (NIST). */
const R = 8.314462618;
/** Of nitrogen and oxygen, NIST-JANAF: K, then H − H(298.15 K), kJ/mol. */
const N2_O2 = [[400, 2.971, 3.025], [500, 5.911, 6.084], [700, 11.937, 12.499], [900, 18.223, 19.241], [1100, 24.76, 26.212], [1300, 31.503, 33.344]] as const;

describe('the flame and its gas', () => {
  it('has the laminar speed of Metghalchi and Keck as Conway writes it, equations 3.6 to 3.9', () => {
    const conway = (phi: number, t: number, atm: number, f: number): number =>
      (33.72 - 110.82 * (phi - 1.13) ** 2) * (t / 298) ** (2.18 - 0.8 * (phi - 1)) * atm ** (-0.16 + 0.22 * (phi - 1)) * (1 - 2.1 * f);
    for (const [phi, t, atm, f] of [[1, 298, 1, 0], [1.13, 298, 1, 0], [0.9, 700, 15, 0.05], [1.25, 800, 30, 0.1]] as const) {
      expect(laminarSpeed(1 / phi, t, atm * PA_PER_ATM, f) * 100, `φ ${phi}, ${t} K, ${atm} atm`).toBeCloseTo(conway(phi, t, atm, f), 9);
    }
  });

  it('counts the molecules of burnt CH1.87: its gas constant, its CO2 and the heat a rich mixture keeps', () => {
    const o2PerKgAir = 0.2095 / 0.02897;
    const o2PerCarbon = 1 + 1.87 / 4;
    // One mole of carbon: CO2, 0.935 H2O and the nitrogen of its air with the argon.
    const moles = 1 + 0.935 + o2PerCarbon * 3.773;
    const kg = 0.04401 + 0.935 * 0.018015 + o2PerCarbon * 3.773 * 0.02816;
    expect(burntGas(1).r / ((R * moles) / kg)).toBeCloseTo(1, 2);
    expect(burntMakeup(1, 1 / 14.6, burntGas(1).r).co2 / (o2PerKgAir / (1 + 1 / 14.6) / o2PerCarbon)).toBeCloseTo(1, 2);
    // Every O2 that is missing leaves two CO of 283 kJ; burnt, it would have given its share of the fuel's 43 MJ/kg.
    const kept = (2 * 283e3) / (43e6 / (14.6 * o2PerKgAir));
    for (const richness of [1.1, 1.25]) expect(releasedShare(1 / richness) * richness).toBeCloseTo(richness - kept * (richness - 1), 2);
    expect(releasedShare(1.2)).toBe(1);
  });

  it('compresses air with the enthalpy NIST-JANAF gives its nitrogen and oxygen', () => {
    // Tables N-023 and O-029; argon has 5/2·R. The shares are those of dry air by volume.
    for (const [t, n2, o2] of N2_O2) {
      const h = (0.7808 * n2 + 0.2095 * o2 + (0.0093 * 2.5 * R * (t - 298.15)) / 1000) / 0.028965;
      expect(Math.abs(enthalpy(AIR, t as KelvinAbsolute) / (1000 * h) - 1), `${t} K`).toBeLessThan(0.014);
    }
  });

  it('dissociates by the constants of formation of CO and CO2 of NIST-JANAF', () => {
    // log Kf of CO (table C-093) and of CO2 (C-095).
    for (const [t, co, co2] of [[2000, 7.47, 10.351], [2500, 6.84, 8.275], [3000, 6.404, 6.886]] as const) {
      const p = 40 * PA_PER_ATM;
      const m = burntMakeup(1, 1 / 14.6, burntGas(1).r);
      const y = tiedHeat(m, t, p, newTiedHeat()).heat / 283e3;
      const k = (y * Math.sqrt((y / 2) * m.molarKg * 40)) / (m.co2 - y) / DISSOCIATION;
      expect(Math.abs(Math.log(k) - Math.LN10 * (co - co2)), `${t} K`).toBeLessThan(0.02);
    }
    // ΔfH° of the two at 298 K, kJ/mol.
    expect(-110.527 + 393.522).toBeCloseTo(283, 1);
  });
});

describe('the heat to the walls', () => {
  it('is Woschni as MECCA prints it, in pascals', () => {
    const mecca = (bore: number, p: number, t: number, w: number): number => 0.01297829376 * bore ** -0.2 * p ** 0.8 * t ** -0.53 * w ** 0.8;
    for (const [bore, p, t, w] of [[0.086, 4e6, 2000, 25], [0.0925, 3e5, 600, 11]] as const) {
      expect(woschni(bore, p, t, w as MetresPerS) / mecca(bore, p, t, w)).toBeCloseTo(1, 3);
    }
    expect([SWIRL_OPEN, SWIRL_CLOSED, COMBUSTION_SPEED]).toEqual([6.18, 2.28, 3.24e-3]);
  });
});

describe('what the cycle was held against', () => {
  it('has the engines, the fuels and the operating points the documents give', () => {
    // Conway, table 3.6 and figure 4.25.
    expect([AJ133.bore, AJ133.stroke, AJ133.rod, AJ133.compression]).toEqual([0.0925, 0.093, 0.15, 11.5]);
    expect([AJ133_FIRED.speed, 1 / AJ133_FIRED.lambda, AJ133_FIRED.trapped!.pressure, AJ133_FIRED.trapped!.temperature]).toEqual([1500, 1.25, 1e5, 309]);
    // Politecnico di Torino 2021, table 2.
    expect([F1A.bore, F1A.stroke, F1A.rod, F1A.compression]).toEqual([0.088, 0.094, 0.146, 16.3]);
    // MIT 2.61: lecture 9, page 4, and lecture 15, page 4.
    expect([PART_THROTTLE.speed, PART_THROTTLE.intakePressure, PART_THROTTLE.lambda]).toEqual([1500, 0.38e5, 1]);
    expect([PETROL.airPerFuel, DIESEL.airPerFuel]).toEqual([14.6, 14.5]);
    // EN 590.
    expect(DIESEL.cetane).toBe(51);
  });

  it('counts the outside air as a gas of 101.3 kPa and 298 K', () => {
    expect(OUTSIDE_AIR / ((PA_PER_ATM * 0.02897) / (R * 298))).toBeCloseTo(1, 3);
  });
});

describe('the valve gear', () => {
  const gear = (more: Partial<VariableValves>): VariableValves => ({
    phaser: 'none', intakeRange: CrankDegrees(0), exhaustRange: CrankDegrees(0), wotRpm: [], wotIntake: [], wotExhaust: [], partIntake: CrankDegrees(0), partExhaust: CrankDegrees(0), switching: null, lift: null, deactivation: null, ...more,
  });
  const park = { intakeOpen: CrankDegrees(350), intakeClose: CrankDegrees(590), exhaustOpen: CrankDegrees(130), exhaustClose: CrankDegrees(370) };

  it('lets the lever take a constant bite out of the lobe: open only where sin² stands above it', () => {
    const lever = gear({ lift: { kind: 'continuous', maxLift: Millimetres(10) } });
    for (const share of [0.02, 0.3, 0.8, 1]) {
      const { timing, intakeLift } = liveTiming(park, lever, { ...restingState(), liftShare: share });
      expect(intakeLift).toBeCloseTo(share, 12);
      for (const edge of [timing.intakeOpen, timing.intakeClose]) {
        expect(Math.sin((Math.PI * (edge - park.intakeOpen)) / 240) ** 2, `${share}`).toBeCloseTo(1 - share, 9);
      }
    }
  });

  it('follows Toyota’s account of VVT-i: earlier at part load, an early close at low speed and a later one as it rises', () => {
    const { wotIntake, partIntake, wotRpm } = ruleSchedule('intake', CrankDegrees(50), CrankDegrees(0), CrankRpm(6500));
    expect(partIntake).toBeLessThan(0);
    expect(wotIntake[0]).toBe(-50);
    for (let i = 1; i < wotRpm.length; i++) expect(wotIntake[i]!).toBeGreaterThanOrEqual(wotIntake[i - 1]!);
    expect(wotIntake.at(-1)!).toBeGreaterThan(-50);
  });
});
