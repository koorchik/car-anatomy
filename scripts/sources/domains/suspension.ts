import { CHASSIS_CONTROLS } from '../../../src/suspension-designer/controls.ts';
import { axleOf, isWishbone, type AxleEnd, type ChassisDesign } from '../../../src/suspension-designer/design.ts';
import type { Domain } from '../domain.ts';

const CONTROLS = new Map(CHASSIS_CONTROLS.map((c) => [c.key as string, c]));

/** Whether a parameter of a page car's design is read by the layout it has: the design keeps those of every other too. */
function read(design: ChassisDesign, key: string): boolean {
  const end = key.at(-1) as AxleEnd;
  // Two parameters are no controls of the designer's panel, and what is a strut's or a wishbone's says itself.
  if (key.startsWith('strutDamper')) return axleOf(design, end).layout === 'macpherson';
  if (key.startsWith('tieRodZMm')) return isWishbone(axleOf(design, end).layout);
  const control = CONTROLS.get(key);
  return control !== undefined && (control.applies?.(design) ?? true);
}

export const DOMAIN: Domain = {
  id: 'suspension',
  title: 'Підвіска, кермо й шасі',
  records: {
    suspensions: {
      notFigures: ['facts', 'frontStandIn'],
      applies: (record, path) => !path.startsWith('design.') || read((record as { design: ChassisDesign }).design, path.slice('design.'.length)),
    },
    chassis: {},
    'steering-examples': {},
  },
  code: ['src/suspension', 'src/suspension-designer'],
  docs: ['docs/suspension-model.md'],
};
