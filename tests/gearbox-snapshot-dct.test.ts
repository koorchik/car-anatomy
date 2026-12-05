// What the page dct shows of its gearboxes, pinned: for each box the axes, the gears the 3D draws, the states, and
// the shifts the page replays (the upshift 2→3 and the two kickdowns 4→3: revs, clutch torques and output every
// 0.05 s, and the figures). If this fails, visitors get another gearbox or another shift. Update the snapshot only for
// an intended change (vitest -u), and list it in the commit. Each gearbox page has its own snapshot file.

import { describe, expect, it } from 'vitest';
import { dctLabInput } from '../src/data/dct-lab-input.ts';
import { DCT } from '../src/data/gearboxes/dct.ts';
import { gearboxSpec } from '../src/drivetrain/catalogue.ts';
import { DCT_LAB_CASES, runDctLab } from '../src/drivetrain/lab/dct-shift.ts';
import { buildGearbox } from '../src/drivetrain/topology.ts';

const round = (v: number, digits = 4): number => Math.round(v * 10 ** digits) / 10 ** digits || 0;

describe.each([DCT.base, ...DCT.variants].map((r) => ({ id: r.id, record: r })))('the gearbox page dct: $id', ({ id, record }) => {
  it('shows its box as pinned', () => {
    const box = buildGearbox(gearboxSpec(record));
    expect({
      axes: box.spec.axes.map((a) => ({ id: a.id, x: round(a.x, 3), y: round(a.y, 3), across: a.across === undefined ? null : round(a.across, 3) })),
      gears: box.spec.gears.map((g) => ({ id: g.id, member: g.member, teeth: g.teeth, module: g.module, helix: round(g.helix, 6), shift: round(g.shift, 6), z: round(g.z, 3), faceWidth: g.faceWidth })),
      states: box.states.map((s) => ({ name: s.name, kind: s.kind, ratio: s.ratio === null ? null : round(s.ratio, 6) })),
      sleeves: (box.spec.sleeves ?? []).map((s) => ({ id: s.id, z: round(s.z, 3), front: s.front, back: s.back })),
    }).toMatchSnapshot();
  });

  it('replays the same shifts', () => {
    const input = dctLabInput(id);
    for (const which of DCT_LAB_CASES.filter((c) => c.id === 'up-2-3' || c.id === 'kick-ready' || c.id === 'kick-cold')) {
      const { run } = runDctLab(input, which);
      const every = Math.round(0.05 / run.frameS);
      const frames = [];
      for (let k = 0; k < run.frames; k += every) frames.push([round(k * run.frameS, 3), Math.round(run.engineRpm[k]!), Math.round(run.clutchNm[0][k]!), Math.round(run.clutchNm[1][k]!), Math.round(run.outputNm[k]!)]);
      const f = run.figures;
      expect({ frames, timeS: round(f.timeS, 3), heatKJ: round(f.heatKJ, 2), dipNm: Math.round(f.dipNm) }, which.id).toMatchSnapshot();
    }
  }, 60_000);
});
