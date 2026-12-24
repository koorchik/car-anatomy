// The tread block of the tyres' scene «Rubber» (stage T3c): every type on asphalt, snow and ice at any temperature.

import type { RubberRoad } from '../../src/scene/tyres/rubber-look.ts';
import { RubberModel, type RubberFrame, type RubberKind } from '../../src/scene/tyres/rubber-model.ts';
import { RUBBER_PARTS } from '../../src/scene/tyres/rubber-parts.ts';
import { Celsius, Millimetres } from '../../src/shared/units.ts';
import { surfaceGrip } from '../../src/tyres/grip.ts';
import { TYRE_IDS, type TyreId } from '../../src/vehicle/vehicle.ts';
import { defineModel, type Values } from '../model-api.ts';
import { partIn } from '../../src/scene/parts-registry.ts';

export default defineModel({
  title: 'Гума: блок протектора на камінцях',
  controls: [
    { key: 'type', label: 'Тип', kind: 'choice', value: 'street', options: TYRE_IDS.map((id) => ({ value: id, label: id })) },
    { key: 'road', label: 'Дорога', kind: 'choice', value: 'dry', buttons: true, options: ['dry', 'snow', 'ice'].map((id) => ({ value: id, label: id })) },
    { key: 'tread', label: 'Гума, °C', kind: 'range', min: -20, max: 140, step: 1, value: 40 },
    { key: 'travel', label: 'Проїхав, мм', kind: 'range', min: 0, max: 96, step: 0.5, value: 60 },
  ],
  create(values) {
    const read = (v: Values): { kind: RubberKind; frame: RubberFrame } => {
      const kind = { type: v.type as TyreId, road: v.road as RubberRoad };
      const tread = Celsius(kind.road === 'dry' ? Number(v.tread) : Math.min(0, Number(v.tread)));
      return { kind, frame: { tread, friction: surfaceGrip(kind.type, kind.road, tread), travel: Millimetres(Number(v.travel)), filled: 1 } };
    };
    const model = new RubberModel(read(values).kind);
    const draw = (v: Values): void => {
      const { kind, frame } = read(v);
      model.setKind(kind);
      model.update(frame);
    };
    draw(values);
    return {
      group: model.group,
      groundY: -6,
      home: [0.86, 0.24, 0.3],
      set: (_key, next) => draw(next),
      setView: (view) => model.setView(view),
      setExplode: (amount) => model.setExplode(amount),
      part: (key) => partIn(RUBBER_PARTS, key),
      dispose: () => model.dispose(),
    };
  },
});
