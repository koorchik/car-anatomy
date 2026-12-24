import type { Domain } from '../domain.ts';

export const DOMAIN: Domain = {
  id: 'drivetrains',
  title: 'Приводи й повний привід',
  records: { 'awd-cars': {}, drivelines: {}, 'articles/drive-layouts': {} },
  code: [
    'src/drive-layout',
    ...['awd-car', 'awd-figures', 'awd-rig', 'awd-runs', 'awd', 'driveline-record', 'driveline', 'electric', 'battery', 'decouple-estimates', 'vectoring-axle', 'limit-grade', 'cardan', 'propshaft-chain', 'propshaft-pose', 'diff-rig']
      .map((f) => `src/drivetrain/${f}.ts`),
    ...['centre-level', 'coupling', 'driveline', 'grade-hold', 'motors', 'vectoring', 'viscous-hump'].map((f) => `src/drivetrain/control/${f}.ts`),
  ],
  docs: ['docs/drivetrain-layout-model.md'],
};
