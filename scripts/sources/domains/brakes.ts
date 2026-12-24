import type { Domain } from '../domain.ts';

export const DOMAIN: Domain = {
  id: 'brakes',
  title: 'Гальма',
  records: {
    brakes: {
      stated: true,
      beside: ['measured[]'],
      notFigures: ['measured[].source', 'measured[].by', 'measured[].option', 'options[].id'],
      noneCounts: ['spec.rearLimiter', 'options[].spec.rearLimiter'],
    },
    'brake-blend': { stated: true },
    'articles/brake-articles': { stated: true },
  },
  code: ['src/brakes', 'src/vehicle/brake-share.ts', 'src/data/brake-blend.ts', 'src/data/brake-cars.ts', 'src/data/brake-heat.ts', 'src/data/brake-esp-request.ts', 'src/data/brake-esp-scene.ts', 'src/data/brake-stability.ts', 'src/data/brake-stops.ts', 'src/data/brake-traction.ts'],
  docs: ['docs/brake-model.md', 'docs/research/brakes.md'],
};
