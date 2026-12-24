// The shared layout's visual tokens (docs/superpowers/plans/2026-12-05-ux-unify.md, visual tokens): the CSS of the
// shell and the sections takes its colours and radii from src/shell/base.css (--bone, --warn, --r-2 …), and a colour
// that carries a meaning in the scene or a chart from src/scene/palette.ts. What is still written as a literal is
// counted per file below; the counts only go down, as the stages move each section onto the tokens. A new file starts
// at none.

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** Literal colours and radii outside the tokens, per file, as they stand: lower a count when a file loses some. */
const ALLOWED: Record<string, { colours: number; radii: number }> = {
  'src/home/home.css': { colours: 22, radii: 6 },
  'src/shell/shell.css': { colours: 24, radii: 18 },
  'src/ui/balance-panel.css': { colours: 3, radii: 5 },
  'src/ui/car-designer/car-designer.css': { colours: 10, radii: 3 },
  'src/ui/car/car.css': { colours: 10, radii: 2 },
  'src/ui/engines/engines.css': { colours: 52, radii: 19 },
  'src/ui/gearbox-designer/gearbox-designer.css': { colours: 3, radii: 0 },
  'src/ui/gearbox/shift-quality-lab.css': { colours: 6, radii: 1 },
  'src/ui/gearboxes/automatic/automatic.css': { colours: 17, radii: 2 },
  'src/ui/gearboxes/cvt/cvt.css': { colours: 8, radii: 1 },
  'src/ui/gearboxes/dct/dct.css': { colours: 4, radii: 1 },
  'src/ui/gearboxes/differential/differential.css': { colours: 2, radii: 1 },
  'src/ui/gearboxes/gearboxes.css': { colours: 59, radii: 8 },
  'src/ui/gearboxes/power-split/power-split.css': { colours: 1, radii: 0 },
  'src/ui/gearboxes/sequential/sequential.css': { colours: 5, radii: 1 },
  'src/ui/suspension-designer/designer.css': { colours: 4, radii: 4 },
  'src/ui/suspensions/suspensions.css': { colours: 25, radii: 8 },
};

const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : path.endsWith('.css') ? [path] : [];
  });

/** The palette's colours (src/scene/palette.ts): a legend or a chart may write them as they are. */
const PALETTE = new Set([...readFileSync('src/scene/palette.ts', 'utf8').matchAll(/'(#[0-9a-f]{3,8})'/gi)].map((m) => m[1]!.toLowerCase()));

/** The token definitions themselves. */
const TOKENS = 'src/shell/base.css';

const code = (css: string): string => css.replace(/\/\*[\s\S]*?\*\//g, '');

/** Colours written as literals that are not the palette's. */
export function literalColours(css: string): string[] {
  return [...code(css).matchAll(/#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?)\([^)]*\)/gi)].map((m) => m[0].toLowerCase()).filter((c) => !PALETTE.has(c));
}

/** Radii that are not a token: anything but var(--r-…), 0 and 50 % (a circle). */
export function literalRadii(css: string): string[] {
  return [...code(css).matchAll(/border(?:-[a-z]+)*-radius\s*:\s*([^;}]+)/g)]
    .map((m) => m[1]!.trim())
    .filter((v) => !/^(?:(?:var\(--r-[a-z0-9-]+\)|0|50%)\s*)+$/.test(v));
}

describe('visual tokens', () => {
  const sheets = files('src').filter((f) => f !== TOKENS);

  it.each(sheets)('%s writes no more literal colours and radii than it did', (file) => {
    const css = readFileSync(file, 'utf8');
    const allowed = ALLOWED[file] ?? { colours: 0, radii: 0 };
    expect(literalColours(css).length, 'colours: use a token of base.css or the palette').toBeLessThanOrEqual(allowed.colours);
    expect(literalRadii(css).length, 'radii: use --r-1, --r-2 or --r-pill').toBeLessThanOrEqual(allowed.radii);
  });

  it('keeps the list as short as the files are: a count that went down is lowered here', () => {
    const stale = Object.entries(ALLOWED)
      .map(([file, allowed]) => {
        const css = readFileSync(file, 'utf8');
        return { file, colours: literalColours(css).length, radii: literalRadii(css).length, allowed };
      })
      .filter((x) => x.colours < x.allowed.colours || x.radii < x.allowed.radii)
      .map((x) => `${x.file}: { colours: ${x.colours}, radii: ${x.radii} }`);
    expect(stale).toEqual([]);
  });

  it('defines the tokens the plan names', () => {
    const base = readFileSync(TOKENS, 'utf8');
    for (const token of ['--warn', '--bad', '--s-1', '--s-6', '--r-1', '--r-2', '--r-pill', '--z-stage', '--z-dialog']) expect(base, token).toContain(`${token}:`);
  });
});

describe("an article's words", () => {
  // Written in the engines' file, they reached the drives' and the brakes' articles only after a visit to an engine.
  it("are styled by the shell for every section, never by one section's file", () => {
    const words = ['.lead', '.figures', '.note', '.note.small', '.verify', '.pros-cons ul', '.cars'];
    const selectors = (file: string): string[] =>
      [...readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{/g)].flatMap((m) => m[1]!.split(',').map((s) => s.trim()));
    expect(selectors('src/shell/shell.css')).toEqual(expect.arrayContaining(words));
    for (const file of files('src').filter((f) => !f.startsWith('src/shell/'))) expect(selectors(file).filter((s) => words.includes(s)), file).toEqual([]);
  });
});
