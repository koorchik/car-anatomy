// Several pages of one section share the shell's slots (src/ui/widgets/page-places.ts): each page's elements hide with it,
// those a scene of the page added later among them.

import { describe, expect, it } from 'vitest';
import { PagePlaces } from '../src/ui/widgets/page-places.ts';

class Fake {
  readonly marks = new Set<string>();
  isConnected = true;
  setAttribute = (name: string): unknown => this.marks.add(name);
  removeAttribute = (name: string): unknown => this.marks.delete(name);
}

function page(): { panel: Fake[]; dash: Fake[]; places: PagePlaces<'a' | 'b'>; dashPlace: HTMLElement } {
  const panel: Fake[] = [new Fake()];
  const dash: Fake[] = [];
  const at = (children: Fake[]): HTMLElement => ({ children }) as unknown as HTMLElement;
  const dashPlace = at(dash);
  return { panel, dash, dashPlace, places: new PagePlaces(() => [at(panel), dashPlace], 'data-away') };
}
const add = (to: Fake[]): Fake => {
  const el = new Fake();
  to.push(el);
  return el;
};
const away = (el: Fake): boolean => el.marks.has('data-away');

describe('the elements of a section’s pages', () => {
  it('show with their page and hide with the others’, and the shell’s own never hide', () => {
    const { panel, places } = page();
    places.claim(null);
    const a = add(panel);
    places.claim('a');
    const b = add(panel);
    places.claim('b');
    places.reveal('a');
    expect([panel[0]!, a, b].map(away)).toEqual([false, false, true]);
    places.reveal('b');
    expect([panel[0]!, a, b].map(away)).toEqual([false, true, false]);
  });

  it('include the columns a scene added to the dash after its page was mounted, but not what the shell wrote elsewhere', () => {
    const { panel, dash, dashPlace, places } = page();
    places.claim('a');
    const late = add(dash);
    const shells = add(panel);
    places.claim('a', [dashPlace]);
    places.reveal('b');
    expect(away(late)).toBe(true);
    expect(away(shells)).toBe(false);
  });

  it('are forgotten once they are out of the page', () => {
    const { dash, places } = page();
    const gone = add(dash);
    places.claim('a');
    gone.isConnected = false;
    places.reveal('b');
    expect(away(gone)).toBe(false);
  });
});
