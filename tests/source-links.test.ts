import { describe, expect, it } from 'vitest';
import { SUSPENSION_PAGES } from '../src/data/suspensions.ts';
import { carBlockHtml } from '../src/ui/suspensions/pages.ts';
import { numberedSources, sourceLinks } from '../src/ui/source-links.ts';
import { linksIn } from './source-links-in.ts';

const names = (html: string): string[] => [...html.matchAll(/rel="noopener">([^<]*)<\/a>/g)].map((m) => m[1]!);

describe('source links', () => {
  it('numbers a site from its second document on, in order', () => {
    const html = sourceLinks(['https://a.org/1', 'https://www.b.com/x', 'http://a.org/2', 'https://a.org/3']);
    expect(names(html)).toEqual(['a.org', 'b.com', 'a.org (2)', 'a.org (3)']);
  });

  it('names what stands nowhere open, with the pages to look at, and leads nowhere', () => {
    const manual = { title: 'M3 repair manual', publisher: 'BMW', year: 1988, pages: '8–9' };
    expect(sourceLinks([manual, 'https://a.org/1'])).toMatch(/^BMW, M3 repair manual, 1988, с. 8–9, <a /);
    expect(numberedSources(['https://a.org/1', manual])).toMatch(/>1<\/a>, BMW, M3 repair manual/);
  });

  // A reader who sees one name twice cannot tell which link holds which figure.
  it.each(SUSPENSION_PAGES.flatMap((p) => p.cars.map((c) => [`${p.id}/${c.link.car}`, c] as const)))('%s: the car block tells its sources apart', (_, car) => {
    // The makers' and the measured ones stand in one line, press and encyclopedias in the next.
    const lines = carBlockHtml(car).split('<p class="susp-note">').map(names).filter((line) => line.length > 0);
    expect(lines.map((line) => line.length)).toEqual([car.sources, car.secondary].map((all) => linksIn(all).length).filter((n) => n > 0));
    for (const line of lines) expect(new Set(line).size).toBe(line.length);
  });
});
