// The BMW M3 E30's rear axle with its propshaft and wheels (stage K6b), the model of the differential page: the case
// turns at a set speed and the two wheels at their own, so the spider gears turn on their pin by half the difference.

import { carById } from '../../src/data/cars.ts';
import { driveCarById } from '../../src/data/drive-cars.ts';
import type { DiffDevice, RigAngles, WheelGround } from '../../src/drivetrain/diff-rig.ts';
import { DIFF_AXLE_PARTS } from '../../src/scene/gearbox/axle-parts.ts';
import { AxleModel } from '../../src/scene/gearbox/axle-model.ts';
import { Metres, RAD_S_PER_RPM, Radians } from '../../src/shared/units.ts';
import { defineModel } from '../model-api.ts';
import { partIn } from '../../src/scene/parts-registry.ts';

export default defineModel({
  title: 'Задній міст BMW M3 E30 з карданом',
  defaults: { view: 'xray' },
  controls: [
    { key: 'wheels', label: 'Корпус, об/хв', kind: 'range', min: 0, max: 120, step: 1, value: 20 },
    { key: 'split', label: 'Ліве швидше за праве, %', kind: 'range', min: -100, max: 100, step: 1, value: 15 },
    {
      key: 'device',
      label: 'Пристрій',
      kind: 'choice',
      buttons: true,
      value: 'plate',
      options: [
        { value: 'open', label: 'Вільний' },
        { value: 'plate', label: 'Пакетний' },
        { value: 'helical', label: 'Гвинтовий' },
        { value: 'locked', label: 'Заблокований' },
      ],
    },
    {
      key: 'left',
      label: 'Ліве колесо',
      kind: 'choice',
      buttons: true,
      value: 'dry',
      options: [
        { value: 'dry', label: 'Асфальт' },
        { value: 'ice', label: 'Лід' },
        { value: 'air', label: 'Повітря' },
      ],
    },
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
    const car = carById('bmw-m3-e30')!;
    const drive = driveCarById('bmw-m3-e30')!;
    const model = new AxleModel(car, drive, { quality: values.quality === 'low' ? 'low' : 'high' });
    const angles: RigAngles = { propFront: Radians(0), pinion: Radians(0), diffCase: Radians(0), sides: [Radians(0), Radians(0)], wheels: [Radians(0), Radians(0)], roads: [Metres(0), Metres(0)] };
    const r = 0.304;
    const draw = () =>
      model.update({ angles, device: values.device as DiffDevice, grounds: [values.left as WheelGround, 'dry'], glow: [0.2, 0.6] });
    draw();
    return {
      group: model.group,
      groundY: 0,
      home: [0.9, 0.55, -0.7],
      frame(_time, dt) {
        const w = (values.wheels as number) * RAD_S_PER_RPM;
        const d = (w * (values.split as number)) / 100;
        angles.diffCase = Radians(angles.diffCase + dt * w);
        angles.pinion = Radians(angles.pinion + dt * w * model.ratio);
        angles.propFront = angles.pinion;
        angles.sides[0] = Radians(angles.sides[0] + dt * (w + d));
        angles.sides[1] = Radians(angles.sides[1] + dt * (w - d));
        angles.wheels[0] = angles.sides[0];
        angles.wheels[1] = angles.sides[1];
        angles.roads[0] = Metres(angles.roads[0] + dt * (w + d) * r);
        angles.roads[1] = Metres(angles.roads[1] + dt * (w - d) * r);
        draw();
      },
      set: () => draw(),
      setView: (view) => model.setView(view),
      setExplode: (amount) => model.setExplode(amount),
      setHighlight: (on) => model.setHighlight(on),
      setGhost: (alpha) => model.setGhost(alpha),
      part: (key) => partIn(DIFF_AXLE_PARTS, key),
      dispose: () => model.dispose(),
    };
  },
});
