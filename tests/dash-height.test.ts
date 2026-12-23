// What the shell alone writes of a page's layout (Shell.relayout): the dash's height and the right panel's name.
// The dash's height has one owner: a page asks for it in its layout, and the shell alone writes it as --dash-h
// (Shell.relayout). A page that also wrote it on the body, or a stylesheet that set it under the page's class, left its
// height to the next section: the car's panels ended 212 px above the window's bottom after the brakes. The whole of it
// in a browser: node scripts/ux-walk.ts --pairs.

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { dashHeight, PHONE_DASH_HEIGHT } from '../src/ui/widgets/dash-size.ts';

const files = (dir: string, ending: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path, ending) : path.endsWith(ending) ? [path] : [];
  });

/** The files of `src` whose code, comments aside, matches. */
const matching = (ending: string, pattern: RegExp): string[] => files('src', ending).filter((f) => pattern.test(readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')));

describe("the right panel's name", () => {
  // Written by a section as it came and given back as it left, the heading belonged to whoever came between: the V8's
  // page came back from the gearboxes under «Про коробку».
  it("is written by the shell alone, from the layout's rightLabel", () => {
    expect(matching('.ts', /panelTitle\.textContent\s*=|['"`]#panel-title['"`]\)?!?\.textContent\s*=/)).toEqual([]);
    expect(matching('.ts', /['"`]#panel-toggle-closed['"`]/)).toEqual(['src/shell/skeleton.ts']);
  });
});

describe("the dash's height", () => {
  it('is written by the shell alone', () => {
    expect(matching('.ts', /(?:setProperty|removeProperty)\(\s*['"`]--dash-h['"`]/)).toEqual(['src/shell/app.ts']);
  });

  it('has only its first value in the styles, until the shell has laid the page out', () => {
    expect(matching('.css', /--dash-h\s*:/).sort()).toEqual(['src/shell/base.css', 'src/shell/shell.css']);
    expect(readFileSync('src/shell/base.css', 'utf8')).toContain(`--dash-h: ${dashHeight(212, false)}px`);
    expect(readFileSync('src/shell/shell.css', 'utf8').match(/--dash-h:[^;]*/g)).toEqual([`--dash-h: ${PHONE_DASH_HEIGHT}px`]);
  });

  it('is a number the page knows, not one measured off a dash that already stands by it', () => {
    expect(matching('.ts', /\bdash: [^\n]*offsetHeight/)).toEqual([]);
  });
});
