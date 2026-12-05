import { describe, expect, it } from 'vitest';
import { SUSPENSION_PAGES } from '../src/data/suspensions.ts';
import { carBlockHtml } from '../src/ui/suspensions/pages.ts';
import { sourceLinks } from '../src/ui/source-links.ts';

const names = (html: string): string[] => [...html.matchAll(/rel="noopener">([^<]*)<\/a>/g)].map((m) => m[1]!);

describe('source links', () => {
  it('numbers a site from its second document on, in order', () => {
    const html = sourceLinks(['https://a.org/1', 'https://www.b.com/x', 'http://a.org/2', 'https://a.org/3']);
    expect(names(html)).toEqual(['a.org', 'b.com', 'a.org (2)', 'a.org (3)']);
  });

  // A reader who sees one name twice cannot tell which link holds which figure.
  it.each(SUSPENSION_PAGES.flatMap((p) => p.cars.map((c) => [`${p.id}/${c.link.car}`, c] as const)))('%s: the car block tells its sources apart', (_, car) => {
    const line = carBlockHtml(car).split('<p class="susp-note">').at(-1) ?? '';
    const shown = names(line);
    expect(shown.length).toBe(car.sources.length);
    expect(new Set(shown).size).toBe(shown.length);
  });
});
