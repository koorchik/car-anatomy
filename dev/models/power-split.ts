// The Toyota P410 power-split transaxle of the Prius 3 (stage K15b): the engine's speed and the car's set every member
// through the box's two free motions; MG1 turns backward once the car goes faster than the engine allows.

import { gearboxById } from '../../src/data/gearboxes.ts';
import { gearboxSpec } from '../../src/drivetrain/catalogue.ts';
import { splitKinematics } from '../../src/drivetrain/layouts/power-split.ts';
import { SplitAngles } from '../../src/drivetrain/power-split-view.ts';
import { buildGearbox } from '../../src/drivetrain/topology.ts';
import { POWER_SPLIT_PARTS } from '../../src/scene/gearbox/power-split-parts.ts';
import { PowerSplitModel } from '../../src/scene/gearbox/power-split-model.ts';
import { CrankRadPerS, RAD_S_PER_RPM, RadPerS, Seconds } from '../../src/shared/units.ts';
import { defineModel } from '../model-api.ts';
import { partIn } from '../../src/scene/parts-registry.ts';

const box = buildGearbox(gearboxSpec(gearboxById('power-split')!));
const kin = splitKinematics(box);

export default defineModel({
  title: 'Гібрид Toyota P410 (Prius 3)',
  defaults: { view: 'xray' },
  controls: [
    { key: 'engine', label: 'Двигун, об/хв', kind: 'range', min: 0, max: 300, step: 5, value: 60 },
    { key: 'ring', label: 'Коронна (колеса), об/хв', kind: 'range', min: 0, max: 300, step: 5, value: 40 },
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
    const model = new PowerSplitModel(box, { quality: values.quality === 'low' ? 'low' : 'high' });
    const angles = new SplitAngles(box);
    const meshPower = box.meshes.map(() => 0);
    const draw = () => model.update({ angles: angles.angles(), meshPower });
    draw();
    return {
      group: model.group,
      groundY: 0,
      frame(_time, dt) {
        angles.step(Seconds(dt), CrankRadPerS((values.engine as number) * RAD_S_PER_RPM), RadPerS(((values.ring as number) * RAD_S_PER_RPM) / kin.ring));
        draw();
      },
      set: () => draw(),
      setView: (view) => model.setView(view),
      setExplode: (amount) => model.setExplode(amount),
      setHighlight: (on) => model.setHighlight(on),
      setGhost: (alpha) => model.setGhost(alpha),
      part: (key) => partIn(POWER_SPLIT_PARTS, key),
      dispose: () => model.dispose(),
    };
  },
});
