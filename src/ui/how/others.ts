// «Other ways», the row at the foot of a step's card: the other kinds of the part that stand elsewhere on the site
// (steps.ts), and all of them, 'All engines: 132'. Which pages are open the shell's registry says, so a chip to a page
// still to come (the cylinder, the brakes) appears by itself with the page. Every link takes along the way back to the
// step (ret=how-<step>), which the shell shows over the page it opens.

import { t } from '../../i18n/t.ts';
import { howReturn, type HowStepId } from '../../shell/how-steps.ts';
import { SECTIONS, type SectionEntry } from '../../shell/registry.ts';
import { oneOf } from '../../shared/parse.ts';
import { formatRoute, parseRoute, SECTION_IDS, type SectionId } from '../../shell/routes.ts';
import type { HowOther, HowStep } from './steps.ts';

export const esc = (text: string): string => text.replace(/[&<>"]/g, (c) => `&${{ '&': 'amp', '<': 'lt', '>': 'gt', '"': 'quot' }[c]};`);

/**
 * Whether a visitor can open an address: its section lists the page in the menu, and an item of the catalogue among
 * its open pages where the section keeps such a list (SectionEntry.openPages).
 */
export function addressOpen(hash: string, sections: readonly SectionEntry[] = SECTIONS): boolean {
  const route = parseRoute(hash);
  const entry = sections.find((s) => s.id === route.section);
  if (!entry?.pages?.some((page) => parseRoute(page.href).page === route.page)) return false;
  const item = route.path[0];
  return route.page !== 'catalogue' || item === undefined || entry.openPages === undefined || entry.openPages.includes(item);
}

/** The chips of a step now: each whose page is open, else the one that stands in for it, if that one's is. */
export function shownOthers(step: HowStep, open: (hash: string) => boolean = addressOpen): HowOther[] {
  return step.others.flatMap((other) => (open(other.href) ? [other] : other.until && open(other.until.href) ? [other.until] : []));
}

/** An address with the way back to the step in it. */
export function fromStep(hash: string, id: HowStepId): string {
  const route = parseRoute(hash);
  return formatRoute({ ...route, query: { ...route.query, ret: howReturn(id) } });
}

/**
 * The section whose whole catalogue the row ends with, 'All engines: 132': the step's own (HowStep.all), or the one its
 * first chip leads to, so the brakes' own takes the place of the suspensions' together with the chip. A step without
 * chips is about whole cars.
 */
export function allSection(step: HowStep, open?: (hash: string) => boolean): SectionId {
  const [first] = shownOthers(step, open);
  return step.all ?? (first && oneOf(SECTION_IDS, parseRoute(first.href).section)) ?? 'car';
}

/** Where 'All engines: 132' leads: the section's first page, over which the shell opens the table (data-table). */
export const allHref = (section: SectionId, id: HowStepId, sections: readonly SectionEntry[] = SECTIONS): string | null => {
  const first = sections.find((s) => s.id === section)?.pages?.[0]?.href;
  return first ? fromStep(first, id) : null;
};

/** The link that ends the row; `all` is its words, 'All engines: 132'. */
export function allHtml(step: HowStep, all: string): string {
  const href = allHref(allSection(step), step.id);
  return href ? `<a class="how-all" href="${esc(href)}" data-table>${esc(all)}</a>` : '';
}

/** The row's name, before what it lists: it waits with a row that has nothing yet. */
const nameHtml = (): string => `<span class="how-others-name">${t('Буває інакше:')}</span>`;

/** The row. `all` is 'All engines: 132' once the section's catalogue has come; until then the row ends with its chips. */
export function othersHtml(step: HowStep, all?: string): string {
  const chips = shownOthers(step).map((other) => `<a class="chip" href="${esc(fromStep(other.href, step.id))}">${esc(other.label())}</a>`);
  if (all) chips.push(allHtml(step, all));
  // Quiet: the count comes after the card, and the card is a live region.
  return `<nav class="how-others" aria-label="${esc(t('Буває інакше'))}" aria-live="off">${chips.length ? nameHtml() + chips.join('') : ''}</nav>`;
}

/** Ends a row already on the page with its link. What stands there stays: the visitor may be on a chip, or have scrolled the row. */
export function addAll(row: Element, step: HowStep, all: string): void {
  row.insertAdjacentHTML('beforeend', (row.childElementCount ? '' : nameHtml()) + allHtml(step, all));
}
