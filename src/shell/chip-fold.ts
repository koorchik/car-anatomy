// A row of chips that keeps two rows on a desktop: what does not fit stands behind a last chip 'N more ▾', which opens
// the rest and folds them again. The chip of what is shown never hides. A phone's row scrolls sideways instead and
// folds nothing. foldChips() is pure, over the measured widths, so the tests lay rows out in Node; ChipFold measures a
// row on the page. A row takes part by its markup (chipFoldHtml's button after its chips): the variants' and an action's
// row that is named (title-block.ts). A page with less room gives its row fewer lines in CSS, --fold-rows; a row opened
// says how much taller it became in --fold-over, so that a row can lie over the page instead of pressing it together.

import { t } from '../i18n/t.ts';

/** Rows a folded list takes. */
export const FOLD_ROWS = 2;

export interface ChipRow {
  /** The widths of the chips, px, in their order. */
  chips: readonly number[];
  /** The width of the label before the first chip; 0 without one. */
  label: number;
  /** The width of the chip 'N more ▾'. */
  more: number;
  /** Between two chips. */
  gap: number;
  /** The width of the row. */
  room: number;
  /** The chip that must stay in sight; -1 without one. */
  current: number;
  rows?: number;
}

/** Whether pieces of these widths wrap onto no more than `rows` lines of `room`. */
function fits(widths: readonly number[], gap: number, room: number, rows: number): boolean {
  let line = 1;
  let x = 0;
  for (const w of widths) {
    if (x > 0 && x + gap + w > room) {
      line++;
      x = 0;
    }
    if (line > rows) return false;
    x += (x > 0 ? gap : 0) + w;
  }
  return true;
}

/**
 * Which chips a folded row shows, by their place; null when all of them fit. The first ones stay, as many as leave
 * room for 'N more ▾' after them, and the current one, which takes the last place when it is further on. Where not even
 * one has room, the current one stays, or none.
 */
export function foldChips({ chips, label, more, gap, room, current, rows = FOLD_ROWS }: ChipRow): number[] | null {
  const lead = label > 0 ? [label] : [];
  // The browser lays out in 1/64 px, so a sum of measured widths may miss the row's own by that much and no more.
  const within = room + 1 / 64;
  if (fits([...lead, ...chips], gap, within, rows)) return null;
  for (let n = chips.length - 1; n > 0; n--) {
    const shown = Array.from({ length: n }, (_, i) => i);
    if (current >= n) shown[n - 1] = current;
    if (fits([...lead, ...shown.map((i) => chips[i]!), more], gap, within, rows)) return shown;
  }
  return current >= 0 ? [current] : [];
}

/** The button after a row's chips; hidden until the row is measured and found too long. */
export const chipFoldHtml = (): string => `<button class="chip chip-more" type="button" data-chip-more aria-expanded="false" hidden></button>`;

/** Folds or unfolds `row` for its width now, as its button was last left. */
export function foldRow(row: HTMLElement): void {
  const button = row.querySelector<HTMLButtonElement>('[data-chip-more]');
  if (!button) return;
  const chips = [...row.querySelectorAll<HTMLElement>('.chip:not([data-chip-more])')];
  for (const chip of chips) chip.hidden = false;
  row.style.removeProperty('--fold-over');
  const style = getComputedStyle(row);
  if (style.flexWrap !== 'wrap') {
    button.hidden = true;
    return;
  }
  const open = button.getAttribute('aria-expanded') === 'true';
  button.hidden = false;
  button.textContent = t('ще {n} ▾', { n: chips.length });
  const width = (el: Element | null): number => el?.getBoundingClientRect().width ?? 0;
  const shown = foldChips({
    chips: chips.map(width),
    label: width(row.querySelector('.chip-label')),
    more: width(button),
    gap: Number.parseFloat(style.columnGap) || 0,
    room: width(row),
    current: chips.findIndex((chip) => chip.hasAttribute('aria-current') || chip.getAttribute('aria-pressed') === 'true'),
    rows: Number(style.getPropertyValue('--fold-rows')) || FOLD_ROWS,
  });
  button.hidden = shown === null;
  if (!shown) return;
  chips.forEach((chip, i) => (chip.hidden = !shown.includes(i)));
  button.textContent = t('ще {n} ▾', { n: chips.length - shown.length });
  if (!open) return;
  const folded = row.getBoundingClientRect().height;
  for (const chip of chips) chip.hidden = false;
  button.textContent = t('згорнути ▴');
  row.style.setProperty('--fold-over', `${row.getBoundingClientRect().height - folded}px`);
}

/** The button was pressed: the rest of its row opens, or folds again. */
export function toggleFold(button: HTMLButtonElement): void {
  button.setAttribute('aria-expanded', String(button.getAttribute('aria-expanded') !== 'true'));
  const row = button.parentElement;
  if (row) foldRow(row);
}
