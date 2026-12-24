// What the page cvt shows of its gearbox, pinned: the variator's geometry and range, the reduction pair the 3D draws,
// the control's data and the first seconds of the sport run the page replays (revs, ratio, speed). If this fails,
// visitors get another gearbox or another run. Update the snapshot only for an intended change (vitest -u), and list
// it in the commit. Each gearbox page has its own snapshot file, so pages built in parallel do not touch one file.

import { describe, expect, it } from 'vitest';
import { buildCvtDrive } from '../src/data/car-drive.ts';
import { cvtLoadSpec } from '../src/drivetrain/cvt-car.ts';
import { cvtRun } from '../src/drivetrain/cvt-runs.ts';
import { ratioLimits, variatorLength } from '../src/drivetrain/variator.ts';
import { Seconds } from '../src/shared/units.ts';

const round = (v: number, digits = 4): number => Math.round(v * 10 ** digits) / 10 ** digits || 0;

describe('the gearbox page cvt', () => {
  const cd = buildCvtDrive('subaru-forester-sj');

  it('shows the Subaru Lineartronic TR580 of the Forester as pinned', () => {
    const v = cd.variator;
    const limits = ratioLimits(v);
    const c = cvtLoadSpec(cd).control;
    const shown = {
      variator: v,
      length: round(variatorLength(v), 6),
      pulleyRange: [round(limits.low, 6), round(limits.high, 6)],
      axes: cd.box.spec.axes.map((a) => ({ id: a.id, x: round(a.x, 3), y: round(a.y, 3) })),
      gears: cd.box.spec.gears.map((g) => ({ id: g.id, member: g.member, teeth: g.teeth, module: g.module, helix: g.helix, z: g.z, faceWidth: g.faceWidth })),
      states: cd.box.states.map((s) => ({ name: s.name, kind: s.kind, dof: s.dof })),
      kStall: round(cd.kStall, 3),
      control: {
        reduction: round(c.reduction, 6),
        steps: c.stepRatios.map((r) => round(r)),
        powerRpm: round((c.powerOmega * 30) / Math.PI, 1),
        lockupKmh: round(c.lockupSpeed * 3.6, 3),
      },
    };
    expect(shown).toMatchSnapshot();
  });

  it('replays the same sport run: revs, ratio and speed every second of the first ten', () => {
    const run = cvtRun(cd, { mode: 'sport', seconds: Seconds(10), every: Seconds(1) });
    expect(run.samples.map((x) => ({ t: round(x.t, 2), kmh: round(x.kmh, 1), rpm: Math.round(x.rpm), overall: round(x.overall, 3) }))).toMatchSnapshot();
  }, 60_000);
});
