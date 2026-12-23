import type { Domain } from '../domain.ts';

export const DOMAIN: Domain = {
  id: 'lubrication',
  title: 'Мащення, охолодження й системи двигуна',
  // The car itself is its record in cars/, and the oil of the engine is the engine's.
  records: { 'sump-cars': { notFigures: ['engineId', 'vehicle'] } },
  code: ['src/lubrication', 'src/systems', 'src/designer/systems.ts', 'src/designer/lubrication.ts', 'src/designer/lubrication-figures.ts', 'src/engine/systems-spec.ts', 'src/data/sump-cars.ts', 'src/data/stated-systems.ts'],
  docs: ['docs/lubrication-model.md', 'docs/engine-systems-model.md'],
};
