// The frame every gearbox page shares (src/ui/gearboxes/page-frame.ts): the modes «На столі / В авто» lead to the
// page's own address with ?m=drive or without it, leave a demonstration behind and keep the rest of the query; the
// line under the name links the car's engine and escapes the names.

import { describe, expect, it } from 'vitest';
import { parseRoute } from '../src/shell/routes.ts';
import { GEARBOX_FRAME, gearboxSubHtml, modeHref, tableDriveModes } from '../src/ui/gearboxes/page-frame.ts';

describe('the gearbox page frame', () => {
  it('writes the modes as the page’s address with or without the car', () => {
    const route = parseRoute('#/gearboxes/manual-rwd/bmw-m3-e46?m=drive&demo=pull-away&car=bmw-m3-e30');
    expect(modeHref(route, 'table')).toBe('#/gearboxes/manual-rwd/bmw-m3-e46');
    expect(modeHref(route, 'drive')).toBe('#/gearboxes/manual-rwd/bmw-m3-e46?m=drive');
    const modes = tableDriveModes(parseRoute('#/gearboxes/manual-transaxle'), 'table', true);
    expect(modes.map((m) => [m.key, m.href, m.current])).toEqual([
      ['table', '#/gearboxes/manual-transaxle', true],
      ['drive', '#/gearboxes/manual-transaxle?m=drive', false],
    ]);
    // A page whose box no car drives has no modes to choose from.
    expect(tableDriveModes(parseRoute('#/gearboxes/manual-rwd'), 'table', false)).toEqual([]);
  });

  it('names the gearbox, its car and links its engine under the title', () => {
    const sub = gearboxSubHtml('Getrag 265/5', 'BMW M3 (E30)', { href: '#/engines/s14', name: 'S14B23', powerHp: 200 }, String);
    expect(sub).toContain('Getrag 265/5');
    expect(sub).toContain('BMW M3 (E30)');
    expect(sub).toMatch(/<a href="#\/engines\/s14">[^<]*S14B23[^<]*200[^<]*<\/a>/);
    expect(gearboxSubHtml('A <b>', null, null, String)).toBe('A &lt;b&gt;');
  });

  it('puts the article and the settings on the right and the figures on the left', () => {
    expect(GEARBOX_FRAME).toEqual({ kind: 'catalogue', settings: true, left: true });
  });
});
