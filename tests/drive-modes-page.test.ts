// The drive modes as the pages show them (stage W10): the scene of two cars puts a mode on its rigs and on the two runs of the
// same pedal, the marks stand where the runs shift, and the words name every figure that is ours.

import { describe, expect, it } from 'vitest';
import { driveModesOfBox, driveModesOfCar, MODE_BOXES } from '../src/data/drive-modes.ts';
import { DEFAULT_PAIR } from '../src/data/driveline-pairs.ts';
import { k2RunOf } from '../src/data/k2-car.ts';
import { pairCar } from '../src/data/pair-cars.ts';
import { K2_STRIDE, carChannel, type K2Record } from '../src/drive-layout/k2-record.ts';
import { PAIR_START, type PairReadings } from '../src/drive-layout/pair-rig.ts';
import { upshiftRpm } from '../src/drive-layout/shift-marks.ts';
import { shiftWords } from '../src/ui/car/mode-dash.ts';
import { modePair, pedalRequest } from '../src/ui/drive-modes/pedal-pair.ts';
import { estimateSentence, modeButtonsHtml, modeEstimates, modeSentence } from '../src/ui/drive-modes/words.ts';
import { comparedSide } from '../src/ui/drivetrains/pair/modes.ts';
import type { BodyCarId } from '../src/data/ids.ts';
import { Seconds } from '../src/shared/units.ts';

const [Q5, MACAN] = DEFAULT_PAIR;
const macan = driveModesOfCar(MACAN)!;
const q5 = driveModesOfCar(Q5)!;

/** A car of the pair in a mode, a few seconds on its way. */
function going(car: BodyCarId, mode: string | null, throttle: number): PairReadings {
  const rig = pairCar(car);
  rig.setMode(mode === null ? null : driveModesOfCar(car)!.modes.find((m) => m.id === mode)!);
  rig.apply({ ...PAIR_START, throttle });
  rig.go(true);
  rig.advance(Seconds(5));
  return rig.readings();
}

describe('the rigs of the pair', () => {
  it('bring the Macan’s front axle in on a pedal that leaves it alone in Normal', () => {
    const [normal, plus] = [going(MACAN, 'normal', 0.2), going(MACAN, 'sport-plus', 0.2)];
    expect(Math.abs(normal.frontShare)).toBeLessThan(0.02);
    expect(plus.frontShare).toBeGreaterThan(0.25);
  });

  it('are the same car in the first mode as without any', () => {
    for (const [car, mode] of [[Q5, 'auto'], [MACAN, 'normal']] as const) expect(going(car, mode, 0.5)).toEqual(going(car, null, 0.5));
  });

  it('keep the mode when they start again', () => {
    const rig = pairCar(MACAN);
    rig.setMode(macan.modes[2]!);
    rig.apply(PAIR_START);
    rig.restart();
    rig.go(true);
    rig.advance(Seconds(5));
    expect(rig.readings().frontShare).toBeGreaterThan(0.25);
  });
});

describe('the marks of the rev counters', () => {
  const record = (rows: Array<[number, number]>): K2Record => {
    const data = new Float64Array(rows.length * K2_STRIDE);
    rows.forEach(([gear, rpm], i) => {
      data[i * K2_STRIDE + carChannel('gear')] = gear;
      data[i * K2_STRIDE + carChannel('rpm')] = rpm;
    });
    return { sampleS: Seconds(0.1), samples: rows.length, data, gears: ['1', '2', '3'], to100KmhS: null, to100MS: null, overturned: false, spun: false, steady: true };
  };

  it('stand where the engine was when the swap began, not where the new gear has pulled it', () => {
    // Pulling away the engine flares to 4000; the swap at 3000 rpm takes three samples to bring it down.
    const rows: Array<[number, number]> = [[0, 4000], ...Array.from({ length: 10 }, (_, i): [number, number] => [0, 2000 + 100 * (i + 1)]), [0, 2600], [0, 2200], [0, 1900], [1, 1800], [1, 1900]];
    const marks = upshiftRpm(record(rows));
    expect(marks[0]).toBe(3000);
    expect(marks.slice(1)).toEqual([Number.NaN, Number.NaN]);
  });

  it('move up the scale with the mode on the car', () => {
    const first = (mode: string): number => upshiftRpm(k2RunOf(pedalRequest(MACAN, mode)).finish())[0]!;
    const marks = macan.modes.map((m) => first(m.id));
    expect(marks[1]).toBeGreaterThan(marks[0]! + 500);
    expect(marks[2]).toBeGreaterThan(marks[1]! + 500);
  }, 60_000);

  it('are told in words, and so is a gear with no shift above it', () => {
    expect(shiftWords(2088, 1041)).toContain('2');
    expect(new Set([shiftWords(2088, Number.NaN), shiftWords(2088, 1041), shiftWords(Number.NaN, 1041), shiftWords(Number.NaN, Number.NaN)]).size).toBe(4);
  });
});

describe('what the pages say', () => {
  it('sets the chosen mode against the car’s first, and the first against the last', () => {
    expect(modePair(macan, 'sport')).toEqual(['normal', 'sport']);
    expect(modePair(macan, 'normal')).toEqual(['normal', 'sport-plus']);
    expect(modePair(q5, 'dynamic')).toEqual(['auto', 'dynamic']);
  });

  it('compares the car with more modes first, and nothing in a pair without them', () => {
    expect(comparedSide({ a: q5, b: macan })).toBe('b');
    expect(comparedSide({ a: macan, b: q5 })).toBe('a');
    expect(comparedSide({ a: q5, b: null })).toBe('a');
    expect(comparedSide({ a: null, b: null })).toBeNull();
  });

  it('names every estimate of every set and only what the set changes', () => {
    for (const box of MODE_BOXES) {
      const set = driveModesOfBox(box)!;
      expect(modeEstimates(set).length, box).toBeGreaterThan(0);
      expect(estimateSentence(set)).toContain(modeEstimates(set)[0]);
      expect(modeButtonsHtml(set, set.modes[0]!.id).match(/aria-pressed="true"/g)).toHaveLength(1);
      expect(modeSentence(set).includes('муфту'), box).toBe(set.modes.some((m) => m.coupling.gain !== 1));
      expect(modeSentence(set).includes('педаль'), box).toBe(set.modes.some((m) => m.pedalPower !== 1));
    }
  });
});
