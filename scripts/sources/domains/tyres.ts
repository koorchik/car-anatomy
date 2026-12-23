import type { Domain } from '../domain.ts';

export const DOMAIN: Domain = {
  id: 'tyres',
  title: 'Шини',
  records: { tyres: {} },
  code: ['car-tyre', 'tyre-curves', 'tyre-data', 'tyre-patch', 'tyre-rating', 'tyre-sidewall', 'tyre-size', 'tyre-slip', 'tyre'].map((f) => `src/vehicle/${f}.ts`),
  docs: ['docs/suspension-model.md', 'docs/vehicle-model.md', 'docs/research/tyres.md'],
};
