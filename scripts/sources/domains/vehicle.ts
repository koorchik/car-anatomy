import type { Domain } from '../domain.ts';

export const DOMAIN: Domain = {
  id: 'vehicle',
  title: 'Авто, коло й опір руху',
  records: { cars: {}, 'electric-cars': {}, surfaces: {} },
  code: ['src/vehicle', 'src/car-designer'],
  docs: ['docs/vehicle-model.md'],
};
