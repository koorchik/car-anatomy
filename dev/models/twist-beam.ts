// A twist beam from the template's typical intent (stage P6a): the two wheels' travels are separate, so a bump under
// one wheel twists the beam (the stripe on top shows it), and the beam's place along the arms moves the roll axes.

import { TWIST_BEAM_TYPICAL, twistBeamAxle } from '../../src/suspension/templates/twist-beam.ts';
import { TwistBeamModel } from '../../src/scene/suspension/twist-beam-model.ts';
import { axleFrame } from '../../src/scene/suspension/axle-model.ts';
import { defineModel } from '../model-api.ts';

export default defineModel({
  title: 'Скручувана балка (типова геометрія)',
  defaults: { view: 'solid' },
  controls: [
    { key: 'beamPos', label: 'Місце балки (0 біля опор, 1 біля коліс)', kind: 'range', min: 0, max: 1, step: 0.05, value: TWIST_BEAM_TYPICAL.beamPos, rebuild: true },
    { key: 'bar', label: 'Стабілізатор у балці', kind: 'choice', rebuild: true, value: 'yes', options: [{ value: 'yes', label: 'Є' }, { value: 'no', label: 'Немає' }] },
    { key: 'left', label: 'Хід лівого колеса, мм', kind: 'range', min: -100, max: 120, step: 1, value: 60 },
    { key: 'right', label: 'Хід правого колеса, мм', kind: 'range', min: -100, max: 120, step: 1, value: 0 },
  ],
  create(values) {
    const model = new TwistBeamModel({
      which: 'rear',
      spec: twistBeamAxle({ ...TWIST_BEAM_TYPICAL, beamPos: values.beamPos as number }),
      wheel: { rimRadiusM: 0.2159, rimWidthM: 0.19, tyreWidthM: 0.205 },
      barMm: values.bar === 'yes' ? 24 : 0,
      construction: true,
    });
    const frame = axleFrame();
    const draw = (): void => {
      frame.travel[0] = (values.left as number) / 1000;
      frame.travel[1] = (values.right as number) / 1000;
      model.update(frame);
    };
    draw();
    return {
      group: model.group,
      home: [-0.75, 0.45, -0.85],
      groundY: 0,
      set: draw,
      setView: (view) => model.setView(view),
      setExplode: (amount) => model.setExplode(amount),
      setHighlight: (on) => model.setHighlight(on),
      setGhost: (alpha) => model.setGhost(alpha),
      part: (key) => model.parts[key],
      dispose: () => model.dispose(),
    };
  },
});
