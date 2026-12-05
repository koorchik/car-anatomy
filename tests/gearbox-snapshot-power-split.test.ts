// What the page power-split shows of its gearbox, pinned: the gears the 3D draws, the planet copies, the box's two
// free motions as the nomogram reads them, and where MG1 stands. If this fails, visitors get another gearbox. Update
// the snapshot only for an intended change (vitest -u), and list it in the commit. Each gearbox page has its own
// snapshot file, so pages built in parallel do not touch one file.

import { describe, expect, it } from 'vitest';
import { gearboxById } from '../src/data/gearboxes.ts';
import { gearboxSpec } from '../src/drivetrain/catalogue.ts';
import { splitKinematics } from '../src/drivetrain/layouts/power-split.ts';
import { levers } from '../src/drivetrain/nomogram.ts';
import { buildGearbox } from '../src/drivetrain/topology.ts';

const box = buildGearbox(gearboxSpec(gearboxById('power-split')!));
const round = (v: number, digits = 4): number => Math.round(v * 10 ** digits) / 10 ** digits;

describe('the gearbox page power-split', () => {
  it('shows the Toyota Prius P410 as pinned', () => {
    const kin = splitKinematics(box);
    const shown = {
      gears: box.spec.gears.map((g) => ({ id: g.id, member: g.member, teeth: g.teeth, module: g.module, helix: g.helix, internal: !!g.internal, z: g.z, faceWidth: g.faceWidth, shift: round(g.shift, 4) })),
      axes: box.spec.axes.map((a) => ({ id: a.id, x: round(a.x, 2), y: round(a.y, 2) })),
      planets: Object.fromEntries(Object.entries(box.planets).map(([id, p]) => [id, { carrier: p.carrier, radius: round(p.radius, 3), count: p.angles.length }])),
      motors: box.spec.motors,
      kinematics: { mg1: kin.mg1.map((v) => round(v)), mg2: round(kin.mg2), ring: round(kin.ring) },
      levers: levers(box).map((l) => l.nodes.map((n) => ({ member: n.member, role: n.role, pos: round(n.pos) }))),
    };
    expect(shown).toMatchSnapshot();
  });
});
