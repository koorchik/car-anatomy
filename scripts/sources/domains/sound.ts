import type { Domain } from '../domain.ts';

export const DOMAIN: Domain = {
  id: 'sound',
  title: 'Звук',
  records: {},
  code: ['src/audio', 'src/designer/loudness.ts', 'src/drivetrain/gear-whine.ts', 'src/drivetrain/gear-rattle.ts', 'src/drivetrain/motor-sound.ts', 'src/gearbox-designer/mesh-sound.ts'],
  docs: ['docs/sound-model.md', 'docs/engine-sound-model.md', 'docs/engine-designer-model.md', 'docs/gearbox-model.md', 'docs/drivetrain-layout-model.md', 'docs/vehicle-model.md', 'docs/research/gearboxes.md'],
};
