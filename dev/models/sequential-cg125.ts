// The Honda CG125's sequential gearbox (stage K17a): shafts, dog rings, forks and the drum at the drum position of
// the slider; the shafts turn as in the gear the drum stands in.

import { gearboxById } from '../../src/data/gearboxes.ts';
import { gearboxSpec } from '../../src/drivetrain/catalogue.ts';
import { buildGearbox } from '../../src/drivetrain/topology.ts';
import { SEQUENTIAL_PARTS } from '../../src/scene/gearbox/sequential-parts.ts';
import { SequentialModel } from '../../src/scene/gearbox/sequential-model.ts';
import { defineModel } from '../model-api.ts';
import { partIn } from '../../src/scene/parts-registry.ts';

const record = gearboxById('sequential')!;
if (record.layout.kind !== 'sequential') throw new Error('sequential: not a sequential box');
const desc = record.layout.desc;
const box = buildGearbox(gearboxSpec(record));

export default defineModel({
  title: 'Кулачкова коробка Honda CG125',
  defaults: { view: 'xray' },
  controls: [
    { key: 'drum', label: 'Барабан (1, N, 2, 3, 4)', kind: 'range', min: 0, max: desc.drum.length - 1, step: 0.05, value: 2 },
    { key: 'rpm', label: 'Первинний вал, об/хв', kind: 'range', min: 0, max: 300, step: 5, value: 40 },
    {
      key: 'quality',
      label: 'Деталізація',
      kind: 'choice',
      rebuild: true,
      value: 'high',
      options: [
        { value: 'high', label: 'Повна' },
        { value: 'low', label: 'Телефон' },
      ],
    },
  ],
  create(values) {
    const model = new SequentialModel(box, desc, { quality: values.quality === 'low' ? 'low' : 'high' });
    const angles = new Float64Array(box.members.length);
    let main = 0;
    const frame = { angles, crank: 0, drum: values.drum as number, glow: 1, path: null as string | null };
    model.update(frame);
    return {
      group: model.group,
      groundY: 0,
      frame(_time, dt) {
        const w = ((values.rpm as number) * Math.PI) / 30;
        main -= w * dt;
        // Mainshaft, then every member from its row of P with the gear the drum is nearest held.
        const name = desc.drum[Math.round(values.drum as number)]!;
        const state = box.states.find((s) => s.name === name)!;
        box.members.forEach((id, i) => {
          if (id === box.spec.input) angles[i] = main;
          else if (state.ratio !== null && id === box.spec.output) angles[i] = main / state.ratio;
          else {
            const g = box.spec.gears.find((x) => x.member === id);
            const mate = g && box.spec.meshes.find((m) => m.b === g.id);
            const drive = mate && box.spec.gears.find((x) => x.id === mate.a);
            angles[i] = drive && g ? (-main * drive.teeth) / g.teeth : 0;
          }
        });
        frame.crank = (-main * desc.primary.teeth[1]) / desc.primary.teeth[0];
        frame.drum = values.drum as number;
        frame.path = name === 'N' ? null : name;
        model.update(frame);
      },
      set() {},
      setView: (view) => model.setView(view),
      setExplode: (amount) => model.setExplode(amount),
      setHighlight: (on) => model.setHighlight(on),
      setGhost: (alpha) => model.setGhost(alpha),
      part: (key) => partIn(SEQUENTIAL_PARTS, key),
      dispose: () => model.dispose(),
    };
  },
});
