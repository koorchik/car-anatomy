import type { Domain } from '../domain.ts';

export const DOMAIN: Domain = {
  id: 'gearboxes',
  title: 'Коробки передач і трансмісія',
  records: { gearboxes: {}, 'drive-cars': {}, 'automatic-cars': {}, 'cvt-cars': {}, 'hybrid-cars': {}, bikes: {} },
  code: ['src/drivetrain', 'src/gearbox-designer', 'src/vehicle/automatic-load.ts', 'src/vehicle/bike-load.ts', 'src/vehicle/cvt-load.ts', 'src/vehicle/hybrid-load.ts', 'src/vehicle/vehicle-load.ts', 'src/vehicle/gearbox-place.ts'],
  docs: ['docs/gearbox-model.md'],
};
