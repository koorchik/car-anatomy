// The card of a part: its words, the «×» that closes it, and when it closes by itself. The card explains what stands on
// the stage now, so another page, step, mode or scene takes it away, whichever way the visitor went there: by a link, or
// by a page that rewrites its own address in place (a scene, a demonstration), which no hashchange tells of.

import { t } from '../i18n/t.ts';
import type { PartInfo } from '../scene/parts-registry.ts';
import { dashMode } from './dash-edges.ts';
import type { Route } from './routes.ts';

/** Writes a part's words into the card, with its «×». A section with a card of its own to show writes it here as well. */
export function fillPartCard(card: HTMLElement, { name, text }: PartInfo): void {
  card.innerHTML = `<button class="part-card-close" type="button" data-part-close aria-label="${t('Закрити картку деталі')}"><span aria-hidden="true">×</span></button><strong>${name}</strong><p>${text}</p>`;
}

/**
 * What an open card belongs to: the page with its mode, scene and focus, and the step of its demonstration. The rest of
 * an address goes on by itself under the card (the moment of a lap), and so does a designer's code, which is written a
 * moment after a change.
 */
export function partCardPlace(route: Route, demo: { id: string; step: number } | null): string {
  const page = route.page === 'designer' ? [] : route.path;
  return [route.section, route.page, ...page, dashMode(route), route.query.focus ?? '', demo ? `${demo.id} ${demo.step}` : ''].join('/');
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
