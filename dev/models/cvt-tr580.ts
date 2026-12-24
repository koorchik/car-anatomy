// The Subaru Lineartronic TR580 of the Forester SJ 2.5i (stage K14): the pulleys, the chain and the reduction pair at
// the ratio of the slider; the pulleys turn, and the chain runs with them.

import { gearboxById } from '../../src/data/gearboxes.ts';
import { gearboxSpec } from '../../src/drivetrain/catalogue.ts';
import { reductionRatio } from '../../src/drivetrain/layouts/cvt.ts';
import { buildGearbox } from '../../src/drivetrain/topology.ts';
import { ratioLimits } from '../../src/drivetrain/variator.ts';
import { CVT_PARTS } from '../../src/scene/gearbox/cvt-parts.ts';
import { CvtModel } from '../../src/scene/gearbox/cvt-model.ts';
import { defineModel } from '../model-api.ts';
import { partIn } from '../../src/scene/parts-registry.ts';

const record = gearboxById('cvt')!;
if (record.layout.kind !== 'cvt') throw new Error('cvt: not a CVT');
const desc = record.layout.desc;
const box = buildGearbox(gearboxSpec(record));
const limits = ratioLimits(box.spec.variator!);
const reduction = reductionRatio(desc);

export default defineModel({
  title: 'Варіатор Subaru TR580',
  defaults: { view: 'xray' },
  controls: [
    { key: 'ratio', label: 'Число коробки', kind: 'range', min: limits.high * reduction, max: limits.low * reduction, step: 0.01, value: 2 },
    { key: 'rpm', label: 'Первинний шків, об/хв', kind: 'range', min: 0, max: 300, step: 5, value: 40 },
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
    const model = new CvtModel(box, desc, { quality: values.quality === 'low' ? 'low' : 'high' });
    const frame = { ratio: (values.ratio as number) / reduction, primaryAngle: 0, secondaryAngle: 0, outputAngle: 0, chainTravel: 0, glow: 1 };
    model.update(frame);
    return {
      group: model.group,
      groundY: 0,
      frame(_time, dt) {
        const w = ((values.rpm as number) * Math.PI) / 30;
        const i = (values.ratio as number) / reduction;
        frame.ratio = i;
        frame.primaryAngle += w * dt;
        frame.secondaryAngle += (w / i) * dt;
        frame.outputAngle -= ((w / i) * desc.reduction.teeth[0]) / desc.reduction.teeth[1] * dt;
        frame.chainTravel += w * model.pose.rp * dt;
        model.update(frame);
      },
      set() {},
      setView: (view) => model.setView(view),
      setExplode: (amount) => model.setExplode(amount),
      setHighlight: (on) => model.setHighlight(on),
      setGhost: (alpha) => model.setGhost(alpha),
      part: (key) => partIn(CVT_PARTS, key),
      dispose: () => model.dispose(),
    };
  },
});
