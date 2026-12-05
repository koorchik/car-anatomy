// A page's markup gives each id once. Pages find their elements by id (`this.$('…')`, getElementById, querySelector),
// which returns the first one, so a second element with the same id is never reached: the lap scene's link to the car
// lap once shared its id with the scene's car list, and the link stayed hidden while the list was shown and hidden in
// its place; the gearbox drive panel's SMG block once shared its id with the dash's ignition column, and only the order
// of the two in the page kept the ignition from being hidden.
//
// A section keeps every page it has visited mounted at once (the gearbox section holds its automatic, its dct and its
// awd pages in one root), so an id must be unique across the section, not only within a folder: the automatic's and the
// awd's `gba-title` once gave the awd page the automatic's name (the plan of one layout, the audit's first finding). The
// test reads every module a section's loader reaches, the shell's skeleton with them, and wants each literal `id="…"`
// once. Sections are never shown together and may reuse ids between them.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { importsOf, ROOT } from './import-graph.ts';

/** Each section's loader: what the registry fetches for it (src/shell/registry.ts). */
const SECTIONS: Record<string, string> = {
  engines: 'src/ui/engines/load.ts',
  gearboxes: 'src/ui/gearboxes/load.ts',
  suspensions: 'src/ui/suspensions/load.ts',
  car: 'src/ui/car/load.ts',
};

/** The shell's skeleton and its parts, under every section's page. */
const SHELL = 'src/shell/app.ts';

/**
 * Ids two pages of the gearbox section still share, until stage U5a gives every page of the section its own (the plan
 * of one layout, «План переходу»). This list only shrinks.
 */
const ALLOWED = new Set<string>([
  // The automatic's and the four-wheel-drive page's.
  'gba-article',
  'gba-demo',
  'gba-demo-close',
  'gba-demo-count',
  'gba-demo-next',
  'gba-demo-prev',
  'gba-demo-text',
  'gba-demo-title',
  'gba-explode',
  'gba-explode-tool',
  'gba-state',
  'gba-sub',
  'gba-title',
  'gba-title-block',
  // The dual-clutch page's and the differential's.
  'gbd-article',
  'gbd-chart',
  'gbd-demo',
  'gbd-demo-again',
  'gbd-demo-close',
  'gbd-demo-count',
  'gbd-demo-next',
  'gbd-demo-text',
  'gbd-demo-title',
  'gbd-explode',
  'gbd-explode-tool',
  'gbd-scenes',
  'gbd-sub',
  'gbd-title',
  'gbd-title-block',
  // The manual pages' results and the dual-clutch page's.
  'gbd-results',
]);

/**
 * Every module a section's page may load: its loader's static and lazy imports, not crossing into another section
 * (the registry, which a section reads for its links, imports every section's loader).
 */
function modulesOf(start: string): Set<string> {
  const stop = new Set(['src/shell/registry.ts', ...Object.values(SECTIONS).filter((s) => s !== start)]);
  const seen = new Set([start]);
  const queue = [start];
  while (queue.length) {
    for (const edge of importsOf(queue.shift()!)) {
      if (seen.has(edge.to) || stop.has(edge.to)) continue;
      seen.add(edge.to);
      queue.push(edge.to);
    }
  }
  return seen;
}

/** The literal ids of a section's modules and the shell's, with the files that give each. */
function idsOf(start: string): Map<string, string[]> {
  const files = new Set([...modulesOf(start), ...modulesOf(SHELL)]);
  const ids = new Map<string, string[]>();
  for (const file of files) {
    for (const m of readFileSync(join(ROOT, file), 'utf8').matchAll(/\bid="([A-Za-z][\w-]*)"/g)) ids.set(m[1]!, [...(ids.get(m[1]!) ?? []), file]);
  }
  return ids;
}

describe('markup ids', () => {
  it.each(Object.keys(SECTIONS))('the %s section gives no id to two elements', (section) => {
    const repeated = [...idsOf(SECTIONS[section]!)].filter(([id, files]) => files.length > 1 && !ALLOWED.has(id)).map(([id, files]) => `${id}: ${files.join(' and ')}`);
    expect(repeated).toEqual([]);
  });

  it('allows only ids that are still shared', () => {
    const gearboxes = idsOf(SECTIONS.gearboxes!);
    const stale = [...ALLOWED].filter((id) => (gearboxes.get(id)?.length ?? 0) < 2);
    expect(stale, 'shared no more: take these off the list').toEqual([]);
  });
});

/**
 * The sections whose pages have moved onto the shared regions (the plan of one layout, «Правила для всіх етапів», 4): the
 * shell draws their name, neighbours, «Усі …», variants and modes, so their markup has none of its own. The list grows
 * with each section's stage.
 */
const ON_REGIONS = ['engines'];

/** The ids of a section's own navigation, as the pages drew it before the shared regions. */
const OWN_NAVIGATION = ['prev', 'next', 'open-table', 'variants', 'to-designer', 'to-catalog', 'engine-title', 'engine-sub'];

describe('a section on the shared regions', () => {
  it.each(ON_REGIONS)('the %s section draws no navigation of its own', (section) => {
    const own = [...idsOf(SECTIONS[section]!)].filter(([id, files]) => OWN_NAVIGATION.includes(id) && files.some((f) => !f.startsWith('src/shell/'))).map(([id, files]) => `${id}: ${files.join(', ')}`);
    expect(own).toEqual([]);
  });
});
