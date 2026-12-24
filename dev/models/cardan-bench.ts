// The Cardan bench of demonstration 17 (stage K6b): one joint, two in phase or turned by 90°, or a CV joint.

import { CardanBenchModel, type BenchMode } from '../../src/scene/gearbox/cardan-bench-model.ts';
import { DIFF_AXLE_PARTS } from '../../src/scene/gearbox/axle-parts.ts';
import { defineModel } from '../model-api.ts';
import { partIn } from '../../src/scene/parts-registry.ts';

export default defineModel({
  title: 'Кардан і ШРУС на стенді',
  defaults: { view: 'mechanism' },
  controls: [
    { key: 'beta', label: 'Кут β, °', kind: 'range', min: 0, max: 35, step: 1, value: 30 },
    { key: 'rpm', label: 'Вхід, об/хв', kind: 'range', min: 0, max: 60, step: 1, value: 15 },
    {
      key: 'mode',
      label: 'Шарніри',
      kind: 'choice',
      buttons: true,
      value: 'single',
      options: [
        { value: 'single', label: 'Один' },
        { value: 'double', label: 'Два в фазі' },
        { value: 'double-90', label: 'Два, 90°' },
        { value: 'cv', label: 'ШРУС' },
      ],
    },
  ],
  create(values) {
    const model = new CardanBenchModel();
    let theta = 0;
    const draw = () => model.update({ theta, beta: ((values.beta as number) * Math.PI) / 180, mode: values.mode as BenchMode });
    draw();
    return {
      group: model.group,
      home: [0.2, 0.35, 1],
      frame(_time, dt) {
        theta += (dt * (values.rpm as number) * Math.PI) / 30;
        draw();
      },
      set: () => draw(),
      setView: (view) => model.setView(view),
      setGhost: (alpha) => model.setGhost(alpha),
      part: (key) => partIn(DIFF_AXLE_PARTS, key),
      dispose: () => model.dispose(),
    };
  },
});
