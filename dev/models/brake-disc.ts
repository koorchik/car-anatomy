// The disc brake at one corner (stage B4a): any car's of the brakes section, front or rear, with every option of its
// disc and calliper to change, pressure, heat both ways, the section cut and the temperature paint. The hub, the pad
// and the fluid follow the disc's temperature here by plain shares; the real chain is the heat model's.

import { brakesOf } from '../../src/data/brake-records.ts';
import { wheelSizeOf } from '../../src/data/brake-wheels.ts';
import { Celsius, M, M2, Pa, Rad } from '../../src/brakes/units.ts';
import type { DiscBrake, DiscFace, DiscMaterial } from '../../src/brakes/spec.ts';
import { CornerBrakeModel, discCorner, type BrakeTemperatures } from '../../src/scene/brakes/corner-brake.ts';
import { CORNER_BRAKE_PARTS } from '../../src/scene/brakes/corner-parts.ts';
import type { HeatMode } from '../../src/scene/brakes/heat-material.ts';
import { defineModel, type Values } from '../model-api.ts';
import type { BodyCarId } from '../../src/data/ids.ts';
import { partIn } from '../../src/scene/parts-registry.ts';

const CARS: Record<string, { title: string; car: BodyCarId; option?: string }> = {
  pccb: { title: '718 GT4, PCCB', car: 'porsche-718-cayman-gt4' },
  gt4: { title: '718 GT4, чавун', car: 'porsche-718-cayman-gt4', option: 'iron' },
  e30: { title: 'BMW M3 E30', car: 'bmw-m3-e30' },
  tesla: { title: 'Tesla Model 3', car: 'tesla-model-3-lr-awd' },
};
const own = { value: 'own', label: 'як у авто' };
const AMBIENT = 20;

function brakeFor(v: Values): { brake: DiscBrake; parkingDrumM?: M | null } {
  const { car, option } = CARS[v.car as string]!;
  const record = brakesOf(car)!;
  const spec = option ? record.options.find((o) => o.id === option)!.spec : record.spec;
  const corner = discCorner(spec, v.axle as 'front' | 'rear')!;
  const brake = { ...corner.brake };
  if (v.face !== 'own') brake.face = v.face as DiscFace;
  if (v.material !== 'own') brake.material = v.material as DiscMaterial;
  if (v.hat !== 'own') brake.hat = v.hat as DiscBrake['hat'];
  if (v.disc === 'solid') Object.assign(brake, { vanes: 0, cheekM: M(brake.thicknessM / 2) });
  if (v.disc === 'vented') Object.assign(brake, { vanes: brake.vanes || 36, cheekM: M(brake.thicknessM * 0.28) });
  if (v.calliper !== 'own') {
    const [kind, count] = (v.calliper as string).split('-') as ['floating' | 'fixed', string];
    const bore = M(kind === 'floating' ? 0.05 : 0.034);
    brake.calliper = { kind, pistonsM: Array.from({ length: Number(count) }, () => bore) };
    // A pad long enough for the pistons it carries.
    brake.padAreaM2 = M2(Math.max(brake.padAreaM2, 0.0024 * Number(count)));
  }
  return { ...corner, brake };
}

const temperatures = (v: Values): BrakeTemperatures => {
  const surface = v.surface as number;
  const bulk = Math.min(surface, v.bulk as number);
  const share = (k: number): Celsius => Celsius(AMBIENT + k * (bulk - AMBIENT));
  return { surface: Celsius(surface), bulk: Celsius(bulk), hub: share(0.22), pad: share(0.6), fluid: share(0.2) };
};

export default defineModel({
  title: 'Дискове гальмо в кутку авто',
  controls: [
    { key: 'car', label: 'Авто', kind: 'choice', value: 'pccb', rebuild: true, options: Object.entries(CARS).map(([value, c]) => ({ value, label: c.title })) },
    { key: 'axle', label: 'Вісь', kind: 'choice', buttons: true, value: 'front', rebuild: true, options: [{ value: 'front', label: 'Передня' }, { value: 'rear', label: 'Задня' }] },
    { key: 'pressure', label: 'Тиск, бар', kind: 'range', min: 0, max: 120, step: 0.5, value: 0 },
    { key: 'surface', label: 'Поверхня диска, °C', kind: 'range', min: 20, max: 950, step: 5, value: 20 },
    { key: 'bulk', label: 'Диск у глибині, °C', kind: 'range', min: 20, max: 900, step: 5, value: 20 },
    { key: 'heat', label: 'Тепло', kind: 'choice', buttons: true, value: 'glow', options: [{ value: 'glow', label: 'Як видно оком' }, { value: 'scale', label: 'Псевдокольори' }] },
    { key: 'cut', label: 'Розріз', kind: 'toggle', value: false },
    { key: 'fresh', label: 'Свіжа фарба', kind: 'toggle', value: false },
    { key: 'speed', label: 'Оберти колеса, об/хв', kind: 'range', min: 0, max: 300, step: 5, value: 0 },
    { key: 'angle', label: 'Поворот колеса, °', kind: 'range', min: 0, max: 360, step: 1, value: 0 },
    { key: 'disc', label: 'Диск', kind: 'choice', value: 'own', rebuild: true, options: [own, { value: 'solid', label: 'суцільний' }, { value: 'vented', label: 'з каналами' }] },
    { key: 'face', label: 'Робоча поверхня', kind: 'choice', value: 'own', rebuild: true, options: [own, { value: 'plain', label: 'гладка' }, { value: 'drilled', label: 'отвори' }, { value: 'dimpled', label: 'лунки' }, { value: 'grooved', label: 'канавки' }] },
    { key: 'hat', label: 'Маточина диска', kind: 'choice', value: 'own', rebuild: true, options: [own, { value: 'one-piece', label: 'суцільна' }, { value: 'two-piece', label: 'складена' }] },
    { key: 'material', label: 'Матеріал', kind: 'choice', value: 'own', rebuild: true, options: [own, { value: 'iron', label: 'чавун' }, { value: 'carbon-ceramic', label: 'карбон-кераміка' }] },
    {
      key: 'calliper', label: 'Скоба', kind: 'choice', value: 'own', rebuild: true,
      options: [own, { value: 'floating-1', label: 'плаваюча, 1' }, { value: 'fixed-1', label: 'нерухома, 2' }, { value: 'fixed-2', label: 'нерухома, 4' }, { value: 'fixed-3', label: 'нерухома, 6' }],
    },
    { key: 'wheel', label: 'Колесо', kind: 'toggle', value: true, rebuild: true },
    { key: 'low', label: 'Деталізація телефона', kind: 'toggle', value: false, rebuild: true },
  ],
  create(values) {
    const { car } = CARS[values.car as string]!;
    const model = new CornerBrakeModel({
      ...brakeFor(values),
      tyre: values.wheel ? wheelSizeOf(car, values.axle as 'front' | 'rear') : null,
      detail: values.low ? 'low' : 'high',
    });
    let turned = 0;
    const draw = (v: Values): void => {
      model.setHeatMode(v.heat as HeatMode);
      model.setCut(v.cut as boolean);
      model.update({ spin: Rad(((v.angle as number) * Math.PI) / 180 + turned), pressure: Pa((v.pressure as number) * 1e5), temperatures: temperatures(v) });
    };
    draw(values);
    return {
      group: model.group,
      home: [0.72, 0.42, -0.62],
      frame: (_time, dt) => {
        turned += ((values.speed as number) * 2 * Math.PI * dt) / 60;
        model.setSpin(Rad(((values.angle as number) * Math.PI) / 180 + turned));
      },
      set: (key, next) => {
        if (key === 'fresh') model.resetPaint();
        draw(next);
      },
      setView: (view) => model.setView(view),
      setExplode: (amount) => model.setExplode(amount),
      setHighlight: (on) => model.setHighlight(on),
      setGhost: (alpha) => model.setGhost(alpha),
      part: (key) => partIn(CORNER_BRAKE_PARTS, key),
      dispose: () => model.dispose(),
    };
  },
});
