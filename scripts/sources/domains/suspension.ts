import type { Domain } from '../domain.ts';

export const DOMAIN: Domain = {
  id: 'suspension',
  title: 'Підвіска, кермо й шасі',
  records: { suspensions: { notFigures: ['kerbMassKg', 'facts'] }, chassis: {}, 'steering-examples': {} },
  code: ['src/suspension', 'src/suspension-designer'],
  docs: ['docs/suspension-model.md'],
};
