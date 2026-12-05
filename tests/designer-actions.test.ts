// The actions the four designers share (the plan of one layout, «Однакові дії конструкторів»): «Почати з»,
// «Випадковий», «Скинути», «Копіювати посилання» and «Зафіксувати для порівняння» read the same in every designer, in
// both languages, because every designer takes them from src/i18n/designer-actions.ts instead of writing its own t().

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DESIGNER_ACTIONS } from '../src/i18n/designer-actions.ts';
import { UI_EN } from '../src/i18n/en/ui.ts';

const files = (dir: string): string[] => readdirSync(dir).flatMap((name) => (statSync(join(dir, name)).isDirectory() ? files(join(dir, name)) : name.endsWith('.ts') ? [join(dir, name)] : []));

/** The designers' pages. */
const DESIGNER_DIRS = ['src/ui/designer', 'src/ui/gearbox-designer', 'src/ui/suspension-designer', 'src/ui/car-designer'];

/** The shared words, and the other names the same actions went by before they were agreed. */
const SHARED = Object.values(DESIGNER_ACTIONS).map((word) => word());
const OLD_NAMES = ['Закріпити для порівняння', 'Зафіксувати як A', 'Прибрати A'];

/**
 * Designers that still write the words themselves until their stage moves them onto the shared regions (U6, U8, U9c).
 * The list only shrinks.
 */
const NOT_YET = ['src/ui/gearbox-designer/page.ts', 'src/ui/gearbox-designer/results-panel.ts', 'src/ui/suspension-designer/controls.ts', 'src/ui/suspension-designer/page.ts', 'src/ui/car-designer/page.ts', 'src/ui/car-designer/panel.ts', 'src/ui/car-designer/results.ts'];

describe('the designers’ shared actions', () => {
  it('have English in the dictionary every page has', () => {
    for (const word of SHARED) expect(UI_EN[word], word).toBeDefined();
  });

  it('are taken from the shared list, not written again', () => {
    const own: string[] = [];
    for (const file of DESIGNER_DIRS.flatMap(files)) {
      if (NOT_YET.includes(file)) continue;
      const source = readFileSync(file, 'utf8');
      for (const word of [...SHARED, ...OLD_NAMES]) if (source.includes(`t('${word}')`)) own.push(`${file}: ${word}`);
    }
    expect(own).toEqual([]);
  });

  it('are used by the engine designer', () => {
    const source = ['src/ui/designer/designer-page.ts', 'src/ui/designer/results.ts'].map((f) => readFileSync(f, 'utf8')).join('\n');
    for (const action of ['startFrom', 'random', 'reset', 'copyLink', 'pin']) expect(source, action).toContain(`DESIGNER_ACTIONS.${action}()`);
  });
});
