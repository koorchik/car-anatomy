// The wheel of the tyres' scene «Patch» (stage T3a): every type's tread, flattened over the print of its size, pressure,
// load and camber, with the factory tyre's print as a ghost.

import { TREAD_PATTERNS } from '../../src/scene/tyres/tread-pattern.ts';
import { PatchModel, type PatchFrame, type PatchLook } from '../../src/scene/tyres/patch-model.ts';
import { PATCH_PARTS } from '../../src/scene/tyres/patch-parts.ts';
import { BarGauge, Celsius, Degrees, degToRad, Inches, Metres, Millimetres, Newtons, SlipRatio } from '../../src/shared/units.ts';
import { treadTemperature } from '../../src/tyres/grip.ts';
import { printEdges, printOf, springOf } from '../../src/tyres/patch.ts';
import { newTread, nominalPressure } from '../../src/tyres/shod.ts';
import { sizeAt } from '../../src/tyres/widths.ts';
import { tyreAt } from '../../src/vehicle/tyre.ts';
import { tyrePoint } from '../../src/vehicle/tyre-curves.ts';
import { contactPatch } from '../../src/vehicle/tyre-patch.ts';
import { outerDiameterM } from '../../src/vehicle/tyre-size.ts';
import { TYRE_IDS, type TyreId } from '../../src/vehicle/vehicle.ts';
import { defineModel, type Values } from '../model-api.ts';
import { partIn } from '../../src/scene/parts-registry.ts';

const FACTORY = { widthMm: Millimetres(245), aspect: 35, rimIn: Inches(20) };

export default defineModel({
  title: 'Пляма: шина з рисунком на склі',
  controls: [
    { key: 'type', label: 'Тип', kind: 'choice', value: 'street', rebuild: true, options: TYRE_IDS.map((id) => ({ value: id, label: `${id}, ${TREAD_PATTERNS[id].pitches}` })) },
    { key: 'load', label: 'Навантаження, Н', kind: 'range', min: 2000, max: 8000, step: 100, value: 4000 },
    { key: 'front', label: 'Ширина, мм', kind: 'range', min: -40, max: 20, step: 10, value: 0 },
    { key: 'pressure', label: 'Тиск, бар', kind: 'range', min: -0.8, max: 0.8, step: 0.1, value: 0 },
    { key: 'camber', label: 'Розвал, °', kind: 'range', min: -5, max: 5, step: 0.5, value: 0 },
    { key: 'slip', label: 'Кут відведення, °', kind: 'range', min: 0, max: 15, step: 0.5, value: 4 },
    { key: 'temperature', label: 'Дорога, °C', kind: 'range', min: -20, max: 45, step: 1, value: 20 },
  ],
  create(values) {
    const read = (v: Values): { look: PatchLook; frame: PatchFrame } => {
      const n = (key: string): number => Number(v[key]);
      const type = v.type as TyreId;
      const [size, usual, load] = [sizeAt(FACTORY, Millimetres(n('front'))), nominalPressure(type), Newtons(n('load'))];
      const [slip, camber] = [degToRad(Degrees(n('slip'))), degToRad(Degrees(n('camber')))];
      const print = printOf({ type, size, factory: FACTORY, pressure: BarGauge(usual + n('pressure')), load });
      const radius = Metres(outerDiameterM({ ...size, speed: '' }) / 2);
      const { set } = tyreAt(type, Newtons(4000));
      const { fx, fy } = tyrePoint(set, load, slip, SlipRatio(0), camber);
      return {
        look: { type, size, depth: newTread(type), carcass: 'radial' },
        frame: {
          slip, camber, print, load, edges: printEdges(print, radius, camber), temperature: treadTemperature('dry', Celsius(n('temperature'))), along: fx, across: fy,
          contact: contactPatch({ set, fz: load, alpha: slip, kappa: SlipRatio(0), camber, freeRadiusM: radius, ktNm: springOf(type, size, usual), widthM: Metres(print.width / 1000) }),
          ghost: printOf({ type, size: FACTORY, factory: FACTORY, pressure: usual, load }),
        },
      };
    };
    const model = new PatchModel(read(values).look);
    const draw = (v: Values): void => {
      const { look, frame } = read(v);
      model.setLook(look);
      model.update(frame);
    };
    draw(values);
    return {
      group: model.group,
      groundY: 0,
      home: [0.62, -0.5, 0.6],
      set: (_key, next) => draw(next),
      setView: (view) => model.setView(view),
      setExplode: (amount) => model.setExplode(amount),
      part: (key) => partIn(PATCH_PARTS, key),
      dispose: () => model.dispose(),
    };
  },
});
