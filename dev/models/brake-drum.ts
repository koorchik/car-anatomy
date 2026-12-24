// The drum brake (stage B4c): the LuAZ's front and rear drums, the parking brakes inside the rear discs of the E30 and
// the GT4, and each of them with the other layouts of shoes, forwards and backwards, by the cylinder or by the cable.

import { COLD_MU } from '../../src/brakes/friction.ts';
import type { ShoeLayout } from '../../src/brakes/spec.ts';
import { brakesOf } from '../../src/data/brake-records.ts';
import { DrumBrakeModel } from '../../src/scene/brakes/drum-brake.ts';
import { drumSetup, pressAt, type DrumSetup } from '../../src/scene/brakes/drum-layout.ts';
import { defineModel } from '../model-api.ts';
import type { BodyCarId } from '../../src/data/ids.ts';

const DRUMS: Array<{ value: string; label: string; car: BodyCarId; axle: 'front' | 'rear' }> = [
  { value: 'luaz-front', label: 'ЛуАЗ-969М, спереду', car: 'luaz-969m', axle: 'front' },
  { value: 'luaz-rear', label: 'ЛуАЗ-969М, ззаду', car: 'luaz-969m', axle: 'rear' },
  { value: 'e30', label: 'BMW M3 E30, ручник у диску', car: 'bmw-m3-e30', axle: 'rear' },
  { value: 'gt4', label: 'Porsche 718 GT4, ручник у диску', car: 'porsche-718-cayman-gt4', axle: 'rear' },
];

const setupOf = (id: string, layout: string): DrumSetup => {
  const drum = DRUMS.find((d) => d.value === id)!;
  const setup = drumSetup(brakesOf(drum.car)!.spec, drum.axle)!;
  return layout === 'own' ? setup : { ...setup, shoes: { ...setup.shoes, layout: layout as ShoeLayout } };
};

export default defineModel({
  title: 'Барабанне гальмо',
  controls: [
    { key: 'drum', label: 'Гальмо', kind: 'choice', value: 'luaz-rear', rebuild: true, options: DRUMS.map(({ value, label }) => ({ value, label })) },
    {
      key: 'layout', label: 'Схема', kind: 'choice', value: 'own', rebuild: true, buttons: true,
      options: [
        { value: 'own', label: 'Своя' },
        { value: 'simplex', label: 'Симплекс' },
        { value: 'duplex', label: 'Дуплекс' },
        { value: 'duo-servo', label: 'Duo-servo' },
      ],
    },
    { key: 'press', label: 'Натиск (чверть — хід, далі сила)', kind: 'range', min: 0, max: 1, step: 0.01, value: 0.7 },
    { key: 'mu', label: 'Тертя накладок', kind: 'range', min: 0.1, max: 0.6, step: 0.01, value: COLD_MU.lining },
    { key: 'way', label: 'Їде', kind: 'choice', buttons: true, value: 'forward', options: [{ value: 'forward', label: 'Уперед' }, { value: 'back', label: 'Назад' }] },
    { key: 'by', label: 'Тисне', kind: 'choice', buttons: true, value: 'cylinder', options: [{ value: 'cylinder', label: 'Циліндр' }, { value: 'cable', label: 'Трос' }] },
    { key: 'rpm', label: 'Колесо, об/хв', kind: 'range', min: 0, max: 60, step: 1, value: 10 },
    { key: 'cut', label: 'Розріз', kind: 'toggle', value: true },
    { key: 'arrows', label: 'Сили', kind: 'toggle', value: true },
  ],
  create(values) {
    const model = new DrumBrakeModel(setupOf(values.drum as string, values.layout as string));
    let angle = 0;
    const draw = (): void => {
      const { travel, forceN } = pressAt(values.press as number, model.layout.setup.fullForceN);
      model.setCut(values.cut as boolean);
      model.setArrows(values.arrows as boolean);
      model.update({ angle, forward: values.way === 'forward', travel, forceN, by: values.by as 'cylinder' | 'cable', mu: values.mu as number });
    };
    draw();
    return {
      group: model.group,
      home: [1, 0.22, 0.42],
      frame(_time, dt) {
        angle += ((values.way === 'forward' ? 1 : -1) * (dt * (values.rpm as number) * Math.PI)) / 30;
        draw();
      },
      set: () => draw(),
      setView: (view) => model.setView(view),
      setExplode: (amount) => model.setExplode(amount),
      setHighlight: (on) => model.setHighlight(on),
      setGhost: (alpha) => model.setGhost(alpha),
      part: (key) => model.parts[key],
      dispose: () => model.dispose(),
    };
  },
});
