// The wheel of the scene 'ABS' (stage B5d): rolling, slipping or locked, with the valves and the pump of its channel in
// every state, on each road of the brakes' pages.

import { VALVE } from '../../src/brakes/control.ts';
import { brakesOf } from '../../src/data/brake-records.ts';
import { wheelSizeOf } from '../../src/data/brake-wheels.ts';
import { AbsCornerModel } from '../../src/scene/brakes/abs-corner.ts';
import type { SurfaceId } from '../../src/vehicle/surface.ts';
import { rollingRadiusM } from '../../src/vehicle/tyre-size.ts';
import { defineModel, type Values } from '../model-api.ts';
import type { BodyCarId } from '../../src/data/ids.ts';

const CARS: Record<string, string> = { 'porsche-718-cayman-gt4': '718 GT4', 'bmw-m3-e30': 'BMW M3 E30', 'tesla-model-3-lr-awd': 'Tesla Model 3' };

export default defineModel({
  title: 'Колесо з каналом ABS',
  controls: [
    { key: 'car', label: 'Авто', kind: 'choice', value: 'bmw-m3-e30', rebuild: true, options: Object.entries(CARS).map(([value, label]) => ({ value, label })) },
    { key: 'axle', label: 'Вісь', kind: 'choice', buttons: true, value: 'front', rebuild: true, options: [{ value: 'front', label: 'Передня' }, { value: 'rear', label: 'Задня' }] },
    { key: 'valve', label: 'Клапани', kind: 'choice', buttons: true, value: 'open', options: Object.keys(VALVE).map((value) => ({ value, label: value })) },
    { key: 'pressure', label: 'Тиск у гальмі, бар', kind: 'range', min: 0, max: 120, step: 1, value: 40 },
    { key: 'foot', label: 'Тиск від педалі, бар', kind: 'range', min: 0, max: 120, step: 1, value: 80 },
    { key: 'slip', label: 'Ковзання, %', kind: 'range', min: 0, max: 100, step: 1, value: 12 },
    { key: 'way', label: 'Шлях, м', kind: 'range', min: 0, max: 4, step: 0.01, value: 1 },
    { key: 'force', label: 'Сила, кН', kind: 'range', min: 0, max: 8, step: 0.1, value: 4 },
    { key: 'surface', label: 'Дорога', kind: 'choice', buttons: true, value: 'dry', options: ['dry', 'wet', 'snow', 'ice'].map((value) => ({ value, label: value })) },
    { key: 'low', label: 'Деталізація телефона', kind: 'toggle', value: false, rebuild: true },
  ],
  create(values) {
    const car = values.car as BodyCarId;
    const axle = values.axle as 'front' | 'rear';
    const tyre = wheelSizeOf(car, axle);
    const rollingM = rollingRadiusM(tyre);
    const model = new AbsCornerModel({ spec: brakesOf(car)!.spec, axle, tyre, phone: values.low as boolean });
    let clock = 0;
    const draw = (v: Values): void => {
      const slip = (v.slip as number) / 100;
      const way = v.way as number;
      model.setSurface(v.surface as SurfaceId);
      model.update({
        spin: ((1 - slip) * way) / rollingM, distanceM: way, pressure: (v.pressure as number) * 1e5, foot: (v.foot as number) * 1e5,
        valve: VALVE[v.valve as keyof typeof VALVE], pump: 40 * clock, forceN: (v.force as number) * 1000, limitN: 5500,
        patchLengthM: 0.14, patchWidthM: 0.2, sticks: Math.max(0, 1 - 5 * slip), skidM: slip === 1 ? way : 0,
      });
    };
    draw(values);
    return {
      group: model.group,
      home: [-0.94, 0.3, 0.12],
      groundY: 0,
      frame: (time) => {
        clock = time;
        draw(values);
      },
      set: (_key, v) => {
        values = v;
        draw(v);
      },
      setView: (v) => model.setView(v),
      setExplode: (x) => model.setExplode(x),
      part: (key) => model.parts[key],
      dispose: () => model.dispose(),
    };
  },
});
