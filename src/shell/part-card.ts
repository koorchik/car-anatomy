// The card of a part: its words, the «×» that closes it, and when it closes by itself. The card explains what stands on
// the stage now, so another page, step, mode or scene takes it away, whichever way the visitor went there: by a link, or
// by a page that rewrites its own address in place (a scene, a demonstration), which no hashchange tells of.

import { t } from '../i18n/t.ts';
import type { PartInfo } from '../scene/parts-registry.ts';
import type { Route } from './routes.ts';

/** Writes a part's words into the card, with its «×». A section with a card of its own to show writes it here as well. */
export function fillPartCard(card: HTMLElement, { name, text }: PartInfo): void {
  card.innerHTML = `<button class="part-card-close" type="button" data-part-close aria-label="${t('Закрити картку деталі')}"><span aria-hidden="true">×</span></button><strong>${name}</strong><p>${text}</p>`;
}

/**
 * How large the card is with its words, before it is placed. From the page's corner: where it stood last may have left it
 * less room than its words want, and measured there it came out narrower than it is in its new place, past the edge.
 */
export function measurePartCard(card: HTMLElement): DOMRect {
  card.style.left = card.style.top = '0';
  return card.getBoundingClientRect();
}

/**
 * The keys of an address that go on by themselves under a card, or follow a slider a moment after it: the moment of a
 * lap, the oil's level, a design's code.
 */
const MOVING_KEYS: ReadonlySet<string> = new Set(['ls', 'lt', 'o', 'b', 'y']);

/**
 * What an open card belongs to: the address (the page, its mode, scene and focus, the car or the tyre on it) and the
 * step of its demonstration, without what moves in the address by itself, a designer's code among it.
 */
export function partCardPlace(route: Route, demo: { id: string; step: number } | null): string {
  const path = route.page === 'designer' ? [] : route.path;
  const query = Object.entries(route.query).filter(([key]) => !MOVING_KEYS.has(key)).map(([key, value]) => `${key}=${value}`);
  return [route.section, route.page, ...path, ...query.sort(), demo ? `${demo.id} ${demo.step}` : ''].join('/');
}

export class PartCard {
  private readonly card: HTMLElement;
  private readonly place: () => string;
  /** Where the card was opened; null while it is closed. */
  private openAt: string | null = null;

  /** `place` says where the visitor is now (partCardPlace). */
  constructor(card: HTMLElement, place: () => string) {
    this.card = card;
    this.place = place;
    card.addEventListener('click', (event) => {
      if ((event.target as Element).closest('[data-part-close]')) this.close();
    });
  }

  close(): void {
    this.card.hidden = true;
    this.openAt = null;
  }

  /** The frame's look: a card opened somewhere else closes. */
  update(): void {
    if (this.card.hidden) {
      this.openAt = null;
      return;
    }
    const now = this.place();
    this.openAt ??= now;
    if (now !== this.openAt) this.close();
  }
}
