// The CVT page's two runs and their captions (demonstration 12): the sport run holds the engine at its peak power, and
// the eco one goes through every phase it has words for, up to the overdrive, with the revs those words quote.

import { describe, expect, it } from 'vitest';
import { buildCvtDrive } from '../src/data/car-drive.ts';
import type { CvtMode } from '../src/drivetrain/control/cvt.ts';
import { cvtRun, type CvtSample } from '../src/drivetrain/cvt-runs.ts';
import { reductionRatio } from '../src/drivetrain/layouts/cvt.ts';
import { ratioLimits } from '../src/drivetrain/variator.ts';
import { Seconds } from '../src/shared/units.ts';
import { caption, cvtPhase, DEMO_MODES, ECO_CRUISE_KMH, ECO_PEDAL, type CvtPhase } from '../src/ui/gearboxes/cvt/demo.ts';

const cd = buildCvtDrive('subaru-forester-sj');
const limits = ratioLimits(cd.variator);
const k = reductionRatio(cd.desc);

const phases = (mode: CvtMode, samples: readonly CvtSample[]): CvtPhase[] => {
  const out: CvtPhase[] = [];
  for (const x of samples) {
    const p = cvtPhase(mode, x, limits.low * k, limits.high * k);
    if (out[out.length - 1] !== p) out.push(p);
  }
  return out;
};

describe('the CVT page’s runs', () => {
  it('the eco run passes through every phase in order and ends in the overdrive, under 2000 rpm', () => {
    const run = cvtRun(cd, { mode: 'eco', pedal: ECO_PEDAL, cruiseKmh: ECO_CRUISE_KMH, seconds: Seconds(30) });
    expect(phases('eco', run.samples)).toEqual(['hold', 'launch', 'pull', 'ease', 'top']);
    const end = run.samples[run.samples.length - 1]!;
    expect(end.rpm).toBeLessThan(2000);
    // Half throttle is never told as full throttle or as the engine's peak power.
    for (const phase of ['launch', 'pull', 'ease', 'top'] as const) {
      const text = caption('eco', phase, end, []).text;
      expect(text).not.toMatch(/Повний газ|найбільшої потужності/);
      expect(text).not.toBe(caption('sport', phase, end, []).text);
    }
  }, 60_000);

  it('the sport run holds its revs and never claims the overdrive', () => {
    const run = cvtRun(cd, { mode: 'sport', seconds: Seconds(30) });
    expect(phases('sport', run.samples)).toEqual(['hold', 'launch', 'pull']);
    expect(DEMO_MODES).toEqual(['sport', 'eco']);
  }, 60_000);
});
