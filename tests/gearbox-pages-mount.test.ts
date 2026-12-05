// The gearbox section keeps every page it has visited mounted at once, in the same slots (src/ui/gearboxes/pages.ts).
// A page that looked its elements up through the page root found the page mounted before it whenever both had an
// element with the same id: after the automatic the four-wheel-drive page had no name and an empty article, and after
// the differential the dual-clutch page was called «Диференціал і кардан» (the plan of one layout, the audit's first
// finding). Each page now looks up only what it put in itself (page-scope.ts). The browser check of the two sequences
// is scripts/ux-walk.ts (screens gbx-automatic-then-awd and gbx-differential-then-dct).

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PageScope } from '../src/ui/gearboxes/page-scope.ts';

/** A stand-in element: an id, children, and the few selectors the pages use by id. */
class Stub {
  readonly id: string;
  readonly children: Stub[];
  parent: Stub | null = null;
  attached = true;

  constructor(id: string, children: Stub[] = []) {
    this.id = id;
    this.children = children;
    for (const child of children) child.parent = this;
  }

  get isConnected(): boolean {
    return this.attached && (this.parent ? this.parent.isConnected : true);
  }

  matches(selector: string): boolean {
    return selector === `#${this.id}`;
  }

  querySelector(selector: string): Stub | null {
    return this.querySelectorAll(selector)[0] ?? null;
  }

  querySelectorAll(selector: string): Stub[] {
    return this.children.flatMap((child) => [...(child.matches(selector) ? [child] : []), ...child.querySelectorAll(selector)]);
  }

  contains(other: Stub): boolean {
    return other === this || this.children.some((child) => child.contains(other));
  }
}

/** Two pages that both put a title block with the same ids into the page, as the automatic and the awd page once did. */
function twoPages(): { automatic: PageScope; awd: PageScope; titles: [Stub, Stub] } {
  const automaticTitle = new Stub('gbx-page-title');
  const awdTitle = new Stub('gbx-page-title');
  const automatic = new PageScope();
  const awd = new PageScope();
  automatic.own(new Stub('block', [automaticTitle]) as unknown as Element);
  automatic.own(new Stub('article') as unknown as Element);
  awd.own(new Stub('block', [awdTitle]) as unknown as Element);
  awd.own(new Stub('article') as unknown as Element);
  return { automatic, awd, titles: [automaticTitle, awdTitle] };
}

describe('a gearbox page’s scope', () => {
  it('finds the page’s own element when another page has one with the same id', () => {
    const { automatic, awd, titles } = twoPages();
    expect(automatic.querySelector('#gbx-page-title')).toBe(titles[0]);
    expect(awd.querySelector('#gbx-page-title')).toBe(titles[1]);
    // An element the page put in at the top level is found too.
    expect(awd.querySelector('#article')).not.toBeNull();
    expect(awd.querySelectorAll('#gbx-page-title')).toEqual([titles[1]]);
  });

  it('finds nothing of another page', () => {
    const { awd } = twoPages();
    expect(awd.querySelector('#gba-title')).toBeNull();
  });

  it('forgets an element taken out of the page and finds the one put in its place', () => {
    const scope = new PageScope();
    const old = new Stub('gbx-lab');
    const host = new Stub('host', [old]);
    scope.own(host as unknown as Element);
    expect(scope.querySelector('#gbx-lab')).toBe(old);
    // The host's content written again: the remembered element is gone, the new one has its id.
    old.attached = false;
    host.children.splice(0, 1, new Stub('gbx-lab'));
    host.children[0]!.parent = host;
    expect(scope.querySelector('#gbx-lab')).toBe(host.children[0]);
    host.attached = false;
    expect(scope.elements).toHaveLength(0);
  });
});

describe('the gearbox pages', () => {
  const dir = 'src/ui/gearboxes';
  const pages = [join(dir, 'section.ts'), ...readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => join(dir, d.name, 'section.ts'))].filter((file) => {
    try {
      readFileSync(file);
      return true;
    } catch {
      return false;
    }
  });

  it('are all found', () => {
    expect(pages.length).toBeGreaterThanOrEqual(8);
  });

  it.each(pages)('%s looks its elements up in its own scope, not in the page root', (file) => {
    const source = readFileSync(file, 'utf8');
    expect(source).toContain('pageLookup(ctx)');
    expect(source).not.toMatch(/this\.root\s*=\s*ctx\.slots\.root/);
    // The page root is for the shell's own elements only (the panels' buttons a page names while it shows).
    expect(source).not.toMatch(/slots\.root\.querySelector[^(]*\(\s*[`'"]#(gb[a-z]|sq)-/);
    expect(source).not.toMatch(/slots\.root\.querySelector[^(]*\(\s*`#\$\{/);
  });

  it('are mounted each in a context of its own', () => {
    const source = readFileSync(join(dir, 'pages.ts'), 'utf8');
    expect(source).toMatch(/page\.mount\(scopedContext\(this\.ctx, scope\)\)/);
    expect(source).not.toMatch(/page\.mount\(this\.ctx\)/);
  });
});
