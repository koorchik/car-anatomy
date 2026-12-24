// What the menu shows for a route, without the DOM: the sections in the plan's order, which of them are links and which
// still say 'coming soon', the tabs of each and the way back to the car the visitor came from. Built from the sections'
// registry (registry.ts), so a section that registers a page gets its item without touching the menu.

import { carById } from '../data/cars.ts';
import { t } from '../i18n/t.ts';
import { OVERVIEW_CARS } from '../ui/car/overview-cars.ts';
import { BRAKE_PAGE_OF_CAR, carOfLayoutPath, DIFFERENTIAL_PAGE_CAR, focusForRoute } from '../vehicle/car-systems.ts';
import { howBackLabel, howBackShort, stepOfReturn } from './how-steps.ts';
import type { MenuPage, SectionEntry } from './registry.ts';
import { formatRoute, type Route, type SectionId } from './routes.ts';

/** The sections in the order of the top menu. */
export const MENU_ORDER: readonly SectionId[] = ['car', 'engines', 'gearboxes', 'drivetrains', 'suspensions', 'tyres', 'brakes'];

/** Sections the menu leaves out until they have a page, instead of showing 'coming soon': the car comes with its own stage. */
const HIDDEN_UNTIL_READY: readonly SectionId[] = ['car'];

const SECTION_LABELS: Record<SectionId, () => string> = {
  car: () => t('Авто'),
  engines: () => t('Двигуни'),
  gearboxes: () => t('Коробки передач'),
  drivetrains: () => t('Приводи'),
  suspensions: () => t('Підвіски'),
  tyres: () => t('Шини'),
  brakes: () => t('Гальма'),
};

/** The tabs' names, `<section>/<key>` as the registry's pages name them. */
const TAB_LABELS: Record<string, () => string> = {
  'engines/catalogue': () => t('Каталог'),
  'engines/designer': () => t('Конструктор двигуна'),
  'engines/sump': () => t('Олива на треку'),
  'engines/cylinder': () => t('Усередині циліндра'),
  'gearboxes/catalogue': () => t('Каталог'),
  'gearboxes/designer': () => t('Конструктор коробки'),
  // Not a tab: the car mode's keys in the help «?» (src/ui/gearboxes/keys.ts).
  'gearboxes/drive': () => t('В авто'),
  'drivetrains/compare': () => t('Порівняти'),
  'drivetrains/catalogue': () => t('Каталог'),
  'drivetrains/designer': () => t('Конструктор приводу'),
  'suspensions/catalogue': () => t('Каталог'),
  'suspensions/designer': () => t('Конструктор підвіски'),
  'tyres/compare': () => t('П’ять шин'),
  'tyres/catalogue': () => t('Шина зблизька'),
  'tyres/attack': () => t('На час'),
  'brakes/catalogue': () => t('Каталог'),
  'brakes/stop': () => t('Гальмівний шлях'),
  'brakes/designer': () => t('Конструктор гальм'),
  'car/overview': () => t('Огляд'),
  'car/how': () => t('Як працює авто'),
  'car/lift': () => t('На підйомнику'),
  'car/lap': () => t('Коло'),
  'car/drive': () => t('Їзда'),
  'car/designer': () => t('Зібрати авто'),
};

/**
 * The headings of the key contexts that are no tab, for the help «?»: a gearbox page's own keys and its car mode's.
 * The help takes every heading from here (keyContextLabel), so it never shows a context's id.
 */
const KEY_CONTEXT_LABELS: Record<string, () => string> = {
  // The route's steps with keys (src/ui/how/how-keys.ts), all under the route's name.
  'car/how/crank': () => t('Як працює авто'),
  'car/how/clutch': () => t('Як працює авто'),
  'car/how/gears': () => t('Як працює авто'),
  'car/how/differential': () => t('Як працює авто'),
  'car/how/tyre': () => t('Як працює авто'),
  'car/how/spring': () => t('Як працює авто'),
  'car/how/brakes': () => t('Як працює авто'),
  'car/centre': () => t('Міжосьовий диференціал'),
  'drivetrains/pair': () => t('Дві схеми поруч'),
  'drivetrains/pair-motion': () => t('Дві схеми в русі'),
  'gearboxes/automatic': () => t('Гідромеханічний автомат'),
  'gearboxes/automatic/drive': () => t('Гідромеханічний автомат в авто'),
  'gearboxes/cvt': () => t('Варіатор'),
  'gearboxes/dct': () => t('Коробка з двома зчепленнями'),
  'gearboxes/power-split': () => t('Гібрид із розподілом потужності'),
  'gearboxes/sequential': () => t('Кулачкова коробка'),
};

export interface MenuTab {
  key: string;
  label: string;
  href: string;
  current: boolean;
  /** A mode of the section's first page (MenuPage.mode), which the Crumbs leave to the page's ModeTabs. */
  mode?: true;
}

export interface MenuItem {
  id: SectionId;
  label: string;
  /** Where the item leads; null while the section has no page yet ('coming soon'). */
  href: string | null;
  current: boolean;
  tabs: MenuTab[];
}

export function sectionLabel(id: SectionId): string {
  return SECTION_LABELS[id]();
}

/** A tab's name, or a key context's in the help of the keys ('engines/sump'). Undefined when there is none. */
export function tabLabel(key: string): string | undefined {
  return TAB_LABELS[key]?.();
}

/**
 * The heading of a key context in the help «?»: a section's name, a tab's, or a page's own; a context nobody named
 * here gets its section's name, never its id.
 */
export function keyContextLabel(context: string): string {
  if ((MENU_ORDER as readonly string[]).includes(context)) return sectionLabel(context as SectionId);
  const named = TAB_LABELS[context] ?? KEY_CONTEXT_LABELS[context];
  if (named) return named();
  const section = context.split('/')[0]!;
  return (MENU_ORDER as readonly string[]).includes(section) ? sectionLabel(section as SectionId) : t('Ця сторінка');
}

/**
 * A page of the menu for the route's chosen car: its `own` address there, null when the page has nothing of the car, and
 * the page's `other` address, which keeps the car. Null when the visitor has no car (car-pages.ts).
 */
export type CarPages = (route: Route, sections: readonly SectionEntry[]) => ((section: SectionId, page: MenuPage) => { own: string | null; other: string }) | null;

/**
 * The menu for `route`. A section's item leads to the chosen car's page there, else to its first page; a tab to what the
 * route itself shows (MenuPage.at), else to the chosen car's page, else to its own address. `link` turns a page's `#/…`
 * into the href the menu gives it, so that the router can keep the visitor's context (car=, ret=) on the way. The shell
 * passes `carPages`; the home page has no chosen car and passes none.
 */
export function menuItems(sections: readonly SectionEntry[], route: Route, link: (hash: string) => string = (hash) => hash, carPages?: CarPages): MenuItem[] {
  const items: MenuItem[] = [];
  const car = carPages?.(route, sections);
  for (const id of MENU_ORDER) {
    const entry = sections.find((s) => s.id === id);
    const pages = entry?.pages ?? [];
    if (!pages.length && HIDDEN_UNTIL_READY.includes(id)) continue;
    const here = route.section === id;
    const shown = here && entry ? (entry.tab?.(route) ?? route.page) : null;
    const hrefs = pages.map((page) => car?.(id, page) ?? { own: null, other: page.href });
    // The cars' item keeps the car as its overview tab does; another section's page of the car is its catalogue's.
    const first = hrefs[pages.findIndex((page) => page.key === 'catalogue')]?.own ?? (id === 'car' ? pages[0]?.at?.(route) : null) ?? hrefs[0]?.other;
    items.push({
      id,
      label: sectionLabel(id),
      href: first ? link(first) : null,
      current: here && pages.length > 0,
      tabs: pages.map((page, i) => ({ key: page.key, label: tabLabel(`${id}/${page.key}`) ?? page.key, href: link(page.at?.(route) ?? hrefs[i]!.own ?? hrefs[i]!.other), current: page.key === shown, ...(page.mode ? { mode: page.mode } : {}) })),
    });
  }
  return items;
}

/**
 * The Crumbs of a section's tabs: its pages alone. A mode stands in the page's ModeTabs, one place for it; while a
 * page is in one, the page itself is the one shown, the section's first.
 */
export function crumbTabs(tabs: readonly MenuTab[]): MenuTab[] {
  const inMode = tabs.some((tab) => tab.mode && tab.current);
  return tabs.filter((tab) => !tab.mode).map((tab, i) => (inMode && i === 0 ? { ...tab, current: true } : tab));
}

/**
 * The section that shows a route, or null when none does: an unknown address, or a section not built yet. Here and
 * not in the registry, so that the shell's chunk does not pull the loader's list of sections into a chunk of its own.
 */
export function routeEntry(route: Route, sections: readonly SectionEntry[]): SectionEntry | null {
  return sections.find((s) => s.id === route.section) ?? null;
}

/**
 * 'Back to the car': the overview of the car the visitor came from, with this section's system in focus; the car
 * builder with its kept build when they came from there (ret=car); the step of «How a car works» they left (ret=how-<step>),
 * from the car's own pages too. Null without car= or ret=.
 */
export function backToCar(route: Route): string | null {
  if (route.section === 'home' || route.section === 'not-found') return null;
  const step = stepOfReturn(route.query.ret);
  if (step && route.page !== 'how') return formatRoute({ section: 'car', page: 'how', path: [step], query: {} });
  if (route.section === 'car') return null;
  if (route.query.ret === 'car') return formatRoute({ section: 'car', page: 'designer', path: [], query: {} });
  const car = route.query.car;
  if (!car) return null;
  // The system the page is about: the overview brings back the one the visitor came from (car-systems.ts).
  const focus = focusForRoute(route, carById(car));
  return formatRoute({ section: 'car', page: 'overview', path: [car], query: focus ? { focus } : {} });
}

/** What the way back says: to the step of the route it leads to, to the car builder after ret=car, to the car otherwise. */
export function backLabel(route: Pick<Route, 'query'>): string {
  const step = stepOfReturn(route.query.ret);
  if (step) return howBackLabel(step);
  return route.query.ret === 'car' ? t('← До конструктора авто') : t('← До авто');
}

/** The way back from the whole label to the shortest, for a row without room for it beside the tabs (menu.ts). */
export function backForms(route: Pick<Route, 'query'>): string[] {
  const step = stepOfReturn(route.query.ret);
  return [backLabel(route), ...(step ? howBackShort(step) : [t('← Авто'), '←'])];
}

/**
 * 'On the car' (the whole-car plan, navigation): a page about a part of a car the overview shows (its engine's
 * variant, its suspension's page for it, its layout's page, its brakes' page, its gearbox's page when no other car of the overview shares it) links to
 * that car, in focus on the system the page is about. Null when the visitor came from a car (backToCar leads there)
 * or the page belongs to no car of the overview.
 */
export function onCar(route: Route): { href: string; name: string } | null {
  if (route.query.car) return null;
  const path = route.path.join('/');
  const cars = OVERVIEW_CARS.map((id) => carById(id)!).filter((car) => {
    if (route.section === 'engines') return route.page === 'catalogue' && path === car.engine;
    if (route.section === 'brakes') return route.page === 'catalogue' && BRAKE_PAGE_OF_CAR[car.id] === route.path[0];
    if (route.section === 'drivetrains') return route.page === 'catalogue' && carOfLayoutPath(route.path) === car.id;
    if (route.section === 'gearboxes') {
      if (route.page !== 'catalogue') return false;
      // The differential page has no gearbox: it shows one car's rear axle.
      return path === 'differential' ? car.id === DIFFERENTIAL_PAGE_CAR : !!car.gearbox && path === car.gearbox;
    }
    if (route.section === 'suspensions') return route.path[1] === car.id;
    return false;
  });
  if (cars.length !== 1) return null;
  const car = cars[0]!;
  const focus = focusForRoute(route, car);
  return { href: formatRoute({ section: 'car', page: 'overview', path: [car.id], query: focus ? { focus } : {} }), name: car.name };
}
