import { NEUTRAL_MODE } from '../../../src/drivetrain/control/drive-mode.ts';
import type { Domain } from '../domain.ts';

/** A mode states only what it changes: the rest is the car as it is. */
const changes = (record: unknown, path: string): boolean => {
  const at = (of: unknown, steps: readonly string[]): unknown => steps.reduce<unknown>((o, key) => (o as Record<string, unknown> | undefined)?.[key], of);
  const [, i, rest] = /^modes\[(\d+)\]\.(.+)$/.exec(path)!;
  return at((record as { modes: readonly unknown[] }).modes[Number(i)], rest!.split('.')) !== at(NEUTRAL_MODE, rest!.split('.'));
};

export const DOMAIN: Domain = {
  id: 'gearboxes',
  title: 'Коробки передач і трансмісія',
  records: {
    gearboxes: {
      stated: true,
      // `kind` only says which of the site's builders takes the record; what it claims of the real gearbox stands in the figures under it.
      notFigures: ['layout.kind'],
      common: [
        { field: 'layout.desc.pressureAngle', basis: 'estimate', note: 'The angle of the standard basic rack; makers do not publish their own.' },
        { field: 'layout.desc.meshEfficiency', basis: 'estimate', by: 'gearboxes/losses', note: 'The usual one per cent lost in a good helical mesh; not measured on this gearbox.' },
        { field: 'layout.desc.sleeveWidth', basis: 'estimate', note: 'Room for a synchroniser between two gears, drawn after sections of such gearboxes.' },
        { field: ['layout.desc.counterHand', 'layout.desc.inputHand'], basis: 'estimate', note: 'Which way the teeth lean is not published; it only turns the axial force round.' },
      ],
    },
    // `gearbox` and `engine` only lead to another record.
    'drive-cars': { stated: true, notFigures: ['gearbox'] },
    'automatic-cars': { stated: true, notFigures: ['gearbox'] },
    'cvt-cars': { stated: true, notFigures: ['gearbox'] },
    'hybrid-cars': { stated: true, notFigures: ['gearbox'] },
    'drive-modes': { stated: true, applies: changes },
    bikes: { stated: true, notFigures: ['gearbox', 'engine'] },
  },
  code: ['src/drivetrain', 'src/data/drive-modes.ts', 'src/gearbox-designer', 'src/vehicle/automatic-load.ts', 'src/vehicle/bike-load.ts', 'src/vehicle/cvt-load.ts', 'src/vehicle/hybrid-load.ts', 'src/vehicle/vehicle-load.ts', 'src/vehicle/gearbox-place.ts'],
  docs: ['docs/gearbox-model.md'],
};
