import type { Domain } from '../domain.ts';

export const DOMAIN: Domain = {
  id: 'combustion',
  title: 'Клапани, змінні фази й цикл у циліндрі',
  records: {},
  code: ['src/combustion', 'src/shared/diesel-mixing.ts', 'src/designer/valvetrain.ts', 'src/designer/valvetrain-diagnostics.ts', 'src/engine/valve-control.ts', 'src/engine/cylinder-of.ts', 'src/engine/cycle-torque.ts', 'src/engine/torque-ripple.ts'],
  docs: ['docs/in-cylinder-model.md'],
};
