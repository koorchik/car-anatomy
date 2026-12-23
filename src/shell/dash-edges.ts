// The dash that scrolls sideways (a phone's, and a laptop's on a car with one column more): an edge with more behind it
// fades out under an arrow, which also takes the visitor there, and another page or mode begins at the dash's start.
// The dash belongs to the sections, which fill it, swap its columns and hide it as they like, so the shell looks at it a
// few times a second rather than follow every change.

import { t } from '../i18n/t.ts';
import type { Route } from './routes.ts';
import { isAway } from './section-dom.ts';

/** What may scroll: the shared dash, and those of the suspension scenes and of the oil page. */
const DASHES = '.dash, .susp-dash, .sump-dash-inner';
/** Between two looks at the dash, ms. */
const LOOK_EVERY_MS = 250;
/** Less than this past an edge is no more to see, px. */
const SLACK = 6;
/** How much of the dash's width an arrow moves it by. */
const STEP = 0.7;

export type DashEdge = 'left' | 'right';

/** The edges with more behind them. */
export function dashEdges(scrollLeft: number, clientWidth: number, scrollWidth: number): Record<DashEdge, boolean> {
  return { left: scrollLeft > SLACK, right: scrollWidth - clientWidth - scrollLeft > SLACK };
}

/** The mode or the scene of a page (`m`, `s`), which a page may also write into its address by itself (a demonstration in the car). */
export const dashMode = (route: Route): string => `m=${route.query.m ?? ''}/s=${route.query.s ?? ''}`;

/** What a dash belongs to: the page, and its mode. The rest of an address changes in place. */
export const dashPage = (route: Route): string => [route.section, route.page, ...route.path, dashMode(route)].join('/');

export class DashEdges {
  private readonly root: HTMLElement;
  private readonly route: () => Route;
  /** The mode of the address at the last look. */
  private mode = '';
  private readonly arrows: Record<DashEdge, HTMLButtonElement>;
  private looked = 0;
  private dash: HTMLElement | null = null;
  /** Dashes hidden when they were to go back to their start: a hidden element keeps its scroll and takes no other. */
  private readonly late = new Set<HTMLElement>();

  /** The dashes in `root`; `route` reads the address shown now. */
  constructor(root: HTMLElement, route: () => Route) {
    this.root = root;
    this.route = route;
    const arrow = (edge: DashEdge): HTMLButtonElement => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `dash-edge dash-edge-${edge}`;
      button.hidden = true;
      // The keyboard goes through the dash's own controls, which scroll into sight by themselves.
      button.tabIndex = -1;
      button.setAttribute('aria-label', edge === 'right' ? t('Далі на панелі приладів') : t('Назад на панелі приладів'));
      button.innerHTML = `<span aria-hidden="true">${edge === 'right' ? '›' : '‹'}</span>`;
      button.addEventListener('click', () => this.go(edge));
      root.append(button);
      return button;
    };
    this.arrows = { left: arrow('left'), right: arrow('right') };
    // A scroll does not bubble, but it is seen on its way down.
    root.addEventListener(
      'scroll',
      (event) => {
        if (event.target === this.dash) this.look();
      },
      { capture: true, passive: true },
    );
  }

  /** Every dash at its start, one that is hidden now as soon as it is shown. */
  reset(): void {
    this.late.clear();
    for (const dash of this.root.querySelectorAll<HTMLElement>(DASHES)) {
      if (dash.offsetHeight > 0) dash.scrollLeft = 0;
      else this.late.add(dash);
    }
    this.looked = 0;
  }

  /** The frame's look at the dash, a few times a second. */
  update(now: number): void {
    for (const dash of this.late) {
      if (dash.offsetHeight === 0) continue;
      dash.scrollLeft = 0;
      this.late.delete(dash);
    }
    if (now - this.looked < LOOK_EVERY_MS) return;
    this.looked = now;
    const mode = dashMode(this.route());
    if (mode !== this.mode) {
      this.mode = mode;
      this.reset();
    }
    this.dash = [...this.root.querySelectorAll<HTMLElement>(DASHES)].find(scrolls) ?? null;
    this.look();
  }

  private look(): void {
    const { dash, arrows } = this;
    const more = dash ? dashEdges(dash.scrollLeft, dash.clientWidth, dash.scrollWidth) : { left: false, right: false };
    for (const edge of ['left', 'right'] as const) {
      const arrow = arrows[edge];
      if (arrow.hidden === more[edge]) arrow.hidden = !more[edge];
      if (more[edge] && dash) {
        const height = `${dash.clientHeight}px`;
        if (arrow.style.height !== height) arrow.style.height = height;
      }
    }
  }

  private go(edge: DashEdge): void {
    const { dash } = this;
    if (!dash) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    dash.scrollBy({ left: (edge === 'right' ? STEP : -STEP) * dash.clientWidth, behavior: still ? 'auto' : 'smooth' });
  }
}

/** Whether `el` is on show and its columns run past its sides under a sideways scroll. */
function scrolls(el: HTMLElement): boolean {
  if (isAway(el) || el.offsetHeight === 0 || el.scrollWidth - el.clientWidth <= SLACK) return false;
  const overflow = getComputedStyle(el).overflowX;
  return overflow === 'auto' || overflow === 'scroll';
}
