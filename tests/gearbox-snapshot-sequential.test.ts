// What the page sequential shows of its gearbox and its motorcycle, pinned: the teeth, shifts and places the 3D
// draws, the drum, the bike's drive and the first seconds of the flat-shift run the page offers (revs, speed, gear).
// If this fails, visitors get another gearbox or another ride. Update the snapshot only for an intended change
// (vitest -u), and list it in the commit. Each gearbox page has its own snapshot file.

import { describe, expect, it } from 'vitest';
import { buildBikeDrive } from '../src/data/bike-drive.ts';
import { bikeLoadSpec, flatShiftRun } from '../src/drivetrain/bike-runs.ts';

const round = (v: number, digits = 4): number => Math.round(v * 10 ** digits) / 10 ** digits || 0;

describe('the gearbox page sequential', () => {
  const bd = buildBikeDrive('honda-cg125');

  it('shows the Honda CG125 box and bike as pinned', () => {
    const spec = bikeLoadSpec(bd);
    const shown = {
      axes: bd.box.spec.axes,
      gears: bd.box.spec.gears.map((g) => ({ id: g.id, member: g.member, teeth: g.teeth, module: g.module, shift: round(g.shift), z: g.z, faceWidth: g.faceWidth })),
      sleeves: bd.box.spec.sleeves,
      states: bd.box.states.map((s) => ({ name: s.name, kind: s.kind, ratio: s.ratio === null ? null : round(s.ratio, 6) })),
      drum: bd.desc.drum,
      primary: bd.desc.primary,
      bike: { radiusM: round(bd.radiusM, 6), chain: bd.bike.chain, massKg: bd.bike.massKg, riderKg: bd.bike.riderKg },
      control: { detents: spec.control.detents.map((d) => ({ name: d.name, ratio: round(d.ratio, 6) })), primary: round(spec.control.primary, 6), idleRpm: spec.control.idleRpm },
      maxStepS: round(spec.maxStepS, 8),
    };
    expect(shown).toMatchSnapshot();
  });

  it('rides the same flat-shift run: revs, speed and gear every half second of the first eight', () => {
    const run = flatShiftRun(bd, 8, 0.5);
    expect(run.samples.map((x) => ({ t: round(x.t, 2), kmh: round(x.kmh, 1), rpm: Math.round(x.rpm), gear: x.gear }))).toMatchSnapshot();
  }, 60_000);
});
