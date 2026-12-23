import type { Domain } from '../domain.ts';

export const DOMAIN: Domain = {
  id: 'engines',
  title: 'Двигуни й конструктор двигуна',
  records: { engines: {}, 'design-engines': {} },
  code: ['src/engine', 'src/designer'],
  docs: ['docs/engine-designer-model.md', 'docs/engine-systems-model.md'],
};
