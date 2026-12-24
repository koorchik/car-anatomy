// The dual-clutch boxes of the dct page (stage K13) on the table: a box picked by the buttons, the input turned, a
// gear and the gear waiting on the other side engaged (the odd side tinted blue, the even amber); the clutch that
// carries the gear glows.

import { DCT } from '../../src/data/gearboxes/dct.ts';
import { gearboxSpec } from '../../src/drivetrain/catalogue.ts';
import { preselected, sideOf, type DctDesc } from '../../src/drivetrain/layouts/dct.ts';
import { analyseState, buildGearbox } from '../../src/drivetrain/topology.ts';
import { DCT_PARTS } from '../../src/scene/gearbox/dct-parts.ts';
import { DctModel, type DctFrame } from '../../src/scene/gearbox/dct-model.ts';
import { GEARBOX_PARTS } from '../../src/scene/gearbox/parts.ts';
import { defineModel } from '../model-api.ts';
import { partIn } from '../../src/scene/parts-registry.ts';

const records = [DCT.base, ...DCT.variants];

export default defineModel({
  title: 'Коробки з двома зчепленнями',
  defaults: { view: 'xray' },
  controls: [
    { key: 'box', label: 'Коробка', kind: 'choice', buttons: true, rebuild: true, value: 'dct', options: records.map((r) => ({ value: r.id, label: r.name })) },
    { key: 'gear', label: 'Передача (наступна чекає)', kind: 'choice', buttons: true, value: '2', options: ['1', '2', '3', '4', '5'].map((v) => ({ value: v, label: v })) },
    { key: 'rpm', label: 'Первинний вал, об/хв', kind: 'range', min: 0, max: 600, step: 10, value: 40 },
    { key: 'quality', label: 'Деталізація', kind: 'choice', rebuild: true, value: 'high', options: [{ value: 'high', label: 'Повна' }, { value: 'low', label: 'Телефон' }] },
  ],
  create(values) {
    const record = records.find((r) => r.id === values.box) ?? records[0]!;
    const desc = (record.layout as { desc: DctDesc }).desc;
    const box = buildGearbox(gearboxSpec(record));
    const model = new DctModel(box, desc, { quality: values.quality === 'low' ? 'low' : 'high' });
    let input = 0;
    const frame = (): DctFrame => {
      const g = Math.min(Number(values.gear), desc.speeds.length - 1);
      const closed = preselected(desc, g, g + 1);
      const state = analyseState(box, closed);
      const sleeves: Record<string, number> = {};
      for (const s of box.spec.sleeves ?? []) sleeves[s.id] = (closed.includes(s.back ?? '') ? 1 : 0) - (closed.includes(s.front ?? '') ? 1 : 0);
      // Every member at its speed in the state, the waiting shaft too.
      const angles = state.speeds!.map((v) => input * v);
      const clutch: [number, number] = sideOf(g) === 0 ? [1, 0] : [0, 1];
      return { angles, sleeves, meshPower: box.meshes.map((_, j) => state.meshLoads?.[j]?.power ?? 0), clutch };
    };
    model.update(frame());
    return {
      group: model.group,
      home: [-1, 0.55, 0.3],
      groundY: 0,
      frame(_time, dt) {
        input += ((values.rpm as number) * Math.PI * dt) / 30;
        model.update(frame());
      },
      set: () => model.update(frame()),
      setView: (view) => model.setView(view),
      setExplode: (amount) => model.setExplode(amount),
      setHighlight: (on) => model.setHighlight(on),
      setGhost: (alpha) => model.setGhost(alpha),
      part: (key) => partIn(GEARBOX_PARTS, key) ?? partIn(DCT_PARTS, key),
      dispose: () => model.dispose(),
    };
  },
});
