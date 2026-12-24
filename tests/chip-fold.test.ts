// A row of chips that keeps two rows, or a page's own that keeps one (src/shell/chip-fold.ts): all of them where they fit,
// else the first ones with room left for «ще N ▾» after them, and always the one shown.

import { describe, expect, it } from 'vitest';
import { foldChips, type ChipRow } from '../src/shell/chip-fold.ts';

const row = (chips: number[], more: Partial<ChipRow> = {}): ChipRow => ({ chips, label: 0, more: 60, gap: 8, room: 680, current: 0, ...more });

/** How many lines the pieces wrap onto, as the browser wraps them. */
function lines(widths: number[], gap: number, room: number): number {
  let n = 1;
  let x = 0;
  for (const w of widths) {
    if (x && x + gap + w > room) {
      n++;
      x = 0;
    }
    x += (x ? gap : 0) + w;
  }
  return n;
}

describe('a folded row of chips', () => {
  it('leaves a row that fits alone', () => {
    expect(foldChips(row([200, 200, 200]))).toBeNull();
    expect(foldChips(row([330, 330, 330, 330]))).toBeNull();
    // The label takes its place in the first row.
    expect(foldChips(row([330, 330, 330, 330], { label: 100 }))).toEqual([0, 1]);
  });

  it('keeps two rows with the button in them, and as many chips as they hold', () => {
    const chips = Array.from({ length: 10 }, (_, i) => 120 + 13 * ((i * 7) % 10));
    const shown = foldChips(row(chips, { label: 110 }))!;
    const drawn = (list: number[]): number => lines([110, ...list.map((i) => chips[i]!), 60], 8, 680);
    expect(shown).toEqual(shown.map((_, i) => i));
    expect(drawn(shown)).toBe(2);
    expect(drawn([...shown, shown.length])).toBe(3);
  });

  it('keeps the chip shown in sight, wherever it stands', () => {
    const chips = Array.from({ length: 12 }, () => 150);
    for (let current = 0; current < chips.length; current++) expect(foldChips(row(chips, { current })), `${current}`).toContain(current);
    expect(foldChips(row(chips, { current: 11 }))).toEqual([0, 1, 2, 3, 4, 5, 11]);
    // Without one, the first ones; with no room at all, the one shown alone.
    expect(foldChips(row(chips, { current: -1 }))).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(foldChips(row(chips, { current: 5, room: 150 }))).toEqual([5]);
    // And none when none is shown: the button alone keeps the row to its lines.
    expect(foldChips(row(chips, { label: 90, current: -1, room: 200, rows: 1 }))).toEqual([]);
  });

  it('keeps a page’s own chips to one row, the pressed one among them', () => {
    // About as wide as the Civic's fifteen systems.
    const chips = [68, 157, 252, 70, 138, 129, 63, 119, 143, 69, 57, 111, 71, 74, 62];
    const one = (current: number): number[] => foldChips(row(chips, { rows: 1, gap: 4, more: 71, current }))!;
    expect(one(-1)).toEqual([0, 1, 2, 3]);
    for (let current = 0; current < chips.length; current++) {
      const shown = one(current);
      expect(shown, `${current}`).toContain(current);
      expect(lines([...shown.map((i) => chips[i]!), 71], 4, 680), `${current}`).toBe(1);
    }
    expect(foldChips(row(chips.slice(0, 4), { rows: 1, gap: 4 }))).toBeNull();
  });

  it('does not take a third row for a fraction of a pixel', () => {
    // The Veyron's chips in English: the third one misses the first row by a third of a pixel.
    const chips = [136.97, 222.16, 205.98, 294.47, 240.22];
    const shown = foldChips(row(chips, { label: 91.23, more: 78, current: 1 }))!;
    expect(shown.length).toBeLessThan(chips.length);
    expect(lines([91.23, ...shown.map((i) => chips[i]!), 78], 8, 680)).toBe(2);
  });
});
