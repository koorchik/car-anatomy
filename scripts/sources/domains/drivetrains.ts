import type { Domain, RecordKind } from '../domain.ts';

/** What no maker prints of any car's shafts and wheels. A car whose record knows more of one says so in its own facts. */
const COMMON: RecordKind['common'] = [
  { field: ['front.shaft', 'rear.shaft'], basis: 'estimate', note: 'No maker’s document gives the size. A tube usual for the car’s class and torque, as long as the way between its ends in our layout; the model takes from it only how softly the drive twists.' },
  { field: ['front.halfshaft', 'rear.halfshaft'], basis: 'estimate', note: 'No maker’s document gives the size. A solid shaft usual for the car’s class and torque, as long as the way from the inner joint to the wheel; the model takes from it only how softly the drive twists.' },
  { field: 'wheelInertia', basis: 'estimate', note: 'One wheel with its tyre, hub and disc, by its size. Makers do not print it.' },
  { field: 'driveline.diffOutputs', basis: 'estimate', note: 'The inner joints of the halfshafts: at the height of the wheel centres and a usual distance off the middle of the car. No drawing with sizes was found.' },
  { field: 'driveline.propshaft', basis: 'estimate', note: 'Where the propshaft bends: from the end of the gearbox in our layout, under the floor, to the pinion of the other axle. No drawing with sizes was found.' },
];

export const DOMAIN: Domain = {
  id: 'drivetrains',
  title: 'Приводи й повний привід',
  records: { 'awd-cars': { stated: true, common: COMMON }, drivelines: { stated: true, common: COMMON }, 'pair-extras': { stated: true }, 'articles/drive-layouts': { stated: true } },
  code: [
    'src/drive-layout',
    ...['awd-car', 'awd-figures', 'awd-rig', 'awd-runs', 'awd', 'driveline-record', 'driveline', 'electric', 'battery', 'decouple-estimates', 'vectoring-axle', 'limit-grade', 'cardan', 'propshaft-chain', 'propshaft-pose', 'diff-rig']
      .map((f) => `src/drivetrain/${f}.ts`),
    ...['centre-level', 'coupling', 'driveline', 'grade-hold', 'motors', 'vectoring', 'viscous-hump'].map((f) => `src/drivetrain/control/${f}.ts`),
  ],
  docs: ['docs/drivetrain-layout-model.md'],
};
