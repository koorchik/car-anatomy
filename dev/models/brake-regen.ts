// The car of the brakes' scene 'Regeneration' (stage B5f) at any moment of a real record: the balls, the arrows, the charge
// in the battery and the discs. The record is worked out when a control of the stop moves, so those take a second.

import { blendDuration, newBlendMoment, sampleBlend } from '../../src/brakes/runs/blend-record.ts';
import type { BlendScheme } from '../../src/brakes/blend.ts';
import { Celsius, Kmh } from '../../src/brakes/units.ts';
import { blendRunOf } from '../../src/data/brake-blend.ts';
import { brakesOf } from '../../src/data/brake-records.ts';
import { drivelineById } from '../../src/data/drivelines.ts';
import { electricCarById } from '../../src/data/electric-cars.ts';
import { energyPortions, TRAVEL_S } from '../../src/scene/brakes/energy-flow.ts';
import { BODY_PARTS } from '../../src/scene/car/body-parts.ts';
import { RegenModel, type RegenFrame } from '../../src/scene/brakes/regen-model.ts';
import { tyreRadiiM } from '../../src/vehicle/car.ts';
import { defineModel, type Values } from '../model-api.ts';
import { partIn } from '../../src/scene/parts-registry.ts';

const CAR = 'tesla-model-3-lr-awd';

export default defineModel({
  title: 'Рекуперація: мотори, батарея, диски й енергія',
  defaults: { view: 'xray' },
  controls: [
    { key: 'ask', label: 'Просять, g', kind: 'range', min: 0.1, max: 1, step: 0.05, value: 0.35, rebuild: true },
    { key: 'soc', label: 'Заряд, %', kind: 'range', min: 0, max: 100, step: 1, value: 60, rebuild: true },
    { key: 'temp', label: 'Батарея, °C', kind: 'range', min: -15, max: 40, step: 1, value: 25, rebuild: true },
    { key: 'scheme', label: 'Педаль', kind: 'choice', value: 'accelerator', rebuild: true, options: [{ value: 'accelerator', label: 'Tesla' }, { value: 'by-wire', label: 'Prius' }] },
    { key: 'low', label: 'Низька якість', kind: 'toggle', value: false, rebuild: true },
    { key: 'moment', label: 'Мить, % гальмування', kind: 'range', min: 0, max: 100, step: 1, value: 40 },
    { key: 'forces', label: 'Сили', kind: 'toggle', value: true },
  ],
  create(values) {
    const car = electricCarById(CAR)!;
    const record = blendRunOf({ car: CAR, fromKmh: Kmh(100), askG: Number(values.ask), soc: Number(values.soc) / 100, batteryC: Celsius(Number(values.temp)), scheme: String(values.scheme) as BlendScheme }).finish();
    const model = new RegenModel({ car, driveline: drivelineById(CAR)! }, brakesOf(CAR)!.spec, { phone: Boolean(values.low) });
    const portions = energyPortions(record);
    const moment = newBlendMoment();
    const radius = tyreRadiiM(car).front;
    const show = (v: Values): void => {
      const t = (Number(v.moment) / 100) * (blendDuration(record) + TRAVEL_S);
      sampleBlend(record, t, moment);
      const axle = (left: number): number => moment.motorNm[left]! * moment.omega[left]! + moment.motorNm[left + 1]! * moment.omega[left + 1]!;
      const frame: RegenFrame = {
        distanceM: moment.x, angle: moment.angle, motorN: moment.motorNm.map((nm) => nm / radius), padsN: moment.torqueNm.map((nm) => nm / radius), motorW: [axle(0), axle(2)],
        surface: moment.surface, soc: moment.soc, batteryC: Number(v.temp), portions, t,
      };
      model.setOverlays(Boolean(v.forces));
      model.update(frame);
    };
    show(values);
    return {
      group: model.group,
      groundY: -0.2,
      home: [0.92, 0.66, -0.66],
      frame: () => {},
      set: (_key, v) => show(v),
      setView: (view) => model.setView(view),
      setExplode: (amount) => model.setExplode(amount),
      part: (key) => model.parts[key] ?? partIn(BODY_PARTS, key),
      dispose: () => model.dispose(),
    };
  },
});
