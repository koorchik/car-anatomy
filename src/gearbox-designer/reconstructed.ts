// Which gears of a design carry a real box's teeth as the site reconstructed them. Makers publish ratios, seldom teeth
// and never modules or widths, so what a catalogue record lacks of them is chosen to give those ratios (each record's
// verifyNote says so). The strength of such a pair says how the reconstruction would fare, not how the real box does:
// reliability.ts gives it no number of starts and no «the teeth will break». A pair the designer or the visitor cut is
// the design itself, and is judged in full. No DOM, no text.

import { ALL_GEARBOXES } from '../data/gearboxes.ts';
import { TR6060_MZ6 } from '../data/gearboxes/tr6060-mz6.ts';
import type { GearboxDesign } from './design.ts';

const keyOf = (centreMm: number, p: { teeth: readonly number[]; module: number }): string => `${centreMm}|${p.teeth[0]}/${p.teeth[1]}|${p.module}`;

let known: Set<string> | null = null;

function records(): Set<string> {
  if (known) return known;
  known = new Set();
  for (const r of ALL_GEARBOXES) {
    // The TR-6060 MZ6's first pair is measured, width and all. The E30's and the 0B5's teeth are published, but not their width.
    if (r === TR6060_MZ6) continue;
    if (r.layout.kind === 'layshaft' || r.layout.kind === 'transaxle') {
      const { centreMm, speeds } = r.layout.desc;
      for (const p of speeds) if (p !== 'direct') known.add(keyOf(centreMm, p));
    } else if (r.layout.kind === 'dct') {
      const { outputs, speeds } = r.layout.desc;
      for (const p of speeds) known.add(keyOf(outputs[p.output]!.centreMm, p));
    }
  }
  return known;
}

/** Per forward gear: a catalogue copy's, or a hand-set pair that is a record's at its centre distance. */
export function reconstructedPairs(d: GearboxDesign): boolean[] {
  return Array.from({ length: d.gears }, (_, i) => {
    if (d.factory !== null) return true;
    const p = d.pairs[i];
    return !!p && records().has(keyOf(d.centreMm, p));
  });
}
