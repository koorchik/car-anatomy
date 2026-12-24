import type { Domain } from '../domain.ts';

/** Cars of the oil page whose pan has no well: a flat dry sump with an oil tank beside the engine. */
const DRY = ['porsche-911-gt3-991-2', 'chevrolet-corvette-z06-c8'];

export const DOMAIN: Domain = {
  id: 'lubrication',
  title: 'Мащення, охолодження й системи двигуна',
  // The car itself is its record in cars/, and the oil of the engine is the engine's.
  records: {
    'sump-cars': {
      stated: true,
      notFigures: ['engineId', 'vehicle'],
      applies: (car, path) => path !== 'well' || !DRY.includes((car as { car: string }).car),
    },
  },
  code: ['src/lubrication', 'src/systems', 'src/designer/systems.ts', 'src/designer/lubrication.ts', 'src/designer/lubrication-figures.ts', 'src/engine/systems-spec.ts', 'src/data/sump-cars.ts', 'src/data/stated-systems.ts'],
  docs: ['docs/lubrication-model.md', 'docs/engine-systems-model.md'],
};
