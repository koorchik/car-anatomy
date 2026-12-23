// Before the engine of a gearbox page is ever started, the box turns for show and nothing on the dash claims an engine
// (src/ui/gearboxes/table-show.ts); a page that plays a computed run has a button for its sound, not for a start.

import { describe, expect, it } from 'vitest';
import type { TimeMode } from '../src/shell/section.ts';
import { engineColumnHtml } from '../src/ui/gearboxes/engine-column.ts';
import { dashHtml } from '../src/ui/gearboxes/markup.ts';
import { dashHtml as automaticDash } from '../src/ui/gearboxes/automatic/markup.ts';
import { tableRevs } from '../src/ui/gearboxes/table-show.ts';

const ENGINE = { show: false, running: true, rpm: 3000, idleRpm: 880, redlineRpm: 7250, slowRpm: 60 };
const SHOW = { ...ENGINE, show: true, running: false, rpm: 0 };

describe('the box on the table before the first start', () => {
  it('reads nothing on the tachometer and the shafts, and still turns, slowly, at every speed', () => {
    for (const mode of ['slow', 'readable', 'real'] as TimeMode[]) {
      const revs = tableRevs(mode, SHOW);
      expect([revs.tacho, revs.figures], mode).toEqual([0, 0]);
      expect(revs.seen, mode).toBeGreaterThan(0);
      expect(revs.seen, mode).toBeLessThanOrEqual(60);
    }
  });

  it('says so in the gear column', () => {
    for (const html of [dashHtml(), automaticDash(['A', 'B'], 8)]) {
      expect(html).toContain('показ без двигуна, вали крутяться повільно');
      expect(html.indexOf('gbx-show-note')).toBeLessThan(html.indexOf('gbx-shafts'));
    }
  });

  it('follows the engine once it runs: the slow mode holds it, the visual one slows only the picture', () => {
    expect(tableRevs('real', ENGINE)).toEqual({ tacho: 3000, figures: 3000, seen: 3000 });
    expect(tableRevs('slow', { ...ENGINE, rpm: 60 })).toEqual({ tacho: 60, figures: 60, seen: 60 });
    const visual = tableRevs('readable', ENGINE);
    expect([visual.tacho, visual.figures]).toEqual([3000, 3000]);
    expect(visual.seen).toBeLessThan(400);
  });

  it('stands still once the engine has been stopped', () => {
    for (const mode of ['slow', 'readable', 'real'] as TimeMode[]) expect(tableRevs(mode, { ...ENGINE, running: false, rpm: 0 }), mode).toEqual({ tacho: 0, figures: 0, seen: 0 });
  });

  it('offers the sound where the run turns the engine anyway', () => {
    expect(engineColumnHtml('a')).toContain('>Запустити двигун<');
    expect(engineColumnHtml('a', 'sound')).toContain('>Увімкнути звук двигуна<');
  });
});
