// One rule says which screens are laid out for a phone (src/shell/phone.ts): a narrow one, or a low one, a phone held
// sideways. The code and every section's CSS must ask the same question, or a page lays its panels out for one screen
// and styles them for the other.

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { lowLayout, narrowStage, PHONE_HEIGHT, PHONE_QUERY, PHONE_WIDTH, phoneLayout } from '../src/shell/phone.ts';

const files = (dir: string, end: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path, end) : path.endsWith(end) ? [path] : [];
  });

describe('the phone layout', () => {
  it('takes phones both ways up and leaves tablets and laptops the desktop', () => {
    // CSS px of an iPhone SE, 15 and 15 Pro Max, a Pixel 8 and a Galaxy S24; sideways the browser's bars take some more.
    for (const [w, h] of [[375, 667], [393, 852], [430, 932], [412, 915], [360, 780]] as const) {
      expect(phoneLayout(w, h), `${w}×${h}`).toBe(true);
      expect(lowLayout(w, h), `${w}×${h}`).toBe(false);
      expect(phoneLayout(h, w), `${h}×${w}`).toBe(true);
      expect(lowLayout(h, w), `${h}×${w}`).toBe(true);
      expect(phoneLayout(h, w - 60), `${h}×${w - 60}`).toBe(true);
    }
    for (const [w, h] of [[1024, 768], [1180, 820], [1366, 657], [1440, 900]] as const) expect(phoneLayout(w, h), `${w}×${h}`).toBe(false);
    // An upright phone behind its on-screen keyboard is low, but not sideways.
    expect(lowLayout(390, 420)).toBe(false);
  });

  it('frames a long model from farther away only on an upright phone', () => {
    // Sideways the stage is a wide, low strip: the farther framing left a car there a hundred pixels long.
    expect([narrowStage(390, 844), narrowStage(844, 390), narrowStage(1440, 900)]).toEqual([true, false, false]);
  });

  it('is asked in every style sheet as the code asks it', () => {
    const wrong: string[] = [];
    for (const file of files('src', '.css').filter((f) => !f.startsWith(join('src', 'home')))) {
      // The lead of the home page, which the frame of a page on its way draws too, breaks where the home page does.
      const css = readFileSync(file, 'utf8').replace(/^@media[^{]*\{\s*\.home-hero \{[^}]*\}\s*\}/gm, '');
      for (const [line] of css.matchAll(/^@media[^{]*/gm)) {
        // An upright phone alone is asked by its height too.
        const narrow = line.includes(`(max-width: ${PHONE_WIDTH}px)`) && !/\(max-height: \d+px\)/.test(line) && !line.includes(`(min-height: ${PHONE_HEIGHT + 1}px)`);
        const wide = line.includes(`(min-width: ${PHONE_WIDTH + 1}px)`) && !line.includes(`(min-height: ${PHONE_HEIGHT + 1}px)`);
        if (narrow || wide) wrong.push(`${file}: ${line.trim()}`);
      }
    }
    expect(wrong, `write ${PHONE_QUERY}, or its opposite (min-width: ${PHONE_WIDTH + 1}px) and (min-height: ${PHONE_HEIGHT + 1}px)`).toEqual([]);
  });

  it('keeps the ::after of a button for its touch area', () => {
    // A mark drawn there would take the area's size and place, and the finger would lose it (base.css).
    const own = files('src', '.css').flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/^[^\n@{]*(?:button|\.btn|\.chip)[^\s,{]*::after[^\n{]*/gm)].map(([line]) => `${f}: ${line.trim()}`));
    expect(own.filter((line) => !line.includes(':where(button'))).toEqual([]);
  });

  it('is asked by no code of its own', () => {
    const own = files('src', '.ts').filter((f) => f !== join('src', 'shell', 'phone.ts') && /innerWidth\s*(?:<=?|>=?)\s*86\d|=\s*860\s*;|(?:max|min)-width: 86\d/.test(readFileSync(f, 'utf8')));
    expect(own, 'ask phoneLayout() of src/shell/phone.ts').toEqual([]);
  });
});
