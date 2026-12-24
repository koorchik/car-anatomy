// The brakes section's own registry (docs/superpowers/plans/2026-12-23-brakes.md, its tables of pages and scenes): a
// type of brake a page with the car that stands for it, and the scenes with the pages each is on. A scene without a module yet
// (src/ui/brakes/scenes.ts) is not offered, and neither is a page not open (brake-links.ts), so a stage turns its scene
// or its page on by adding it there. Sources and status of the figures: docs/research/brakes.md §2 and §5.

import { idealFrontShare } from '../brakes/balance.ts';
import type { DiscBrake } from '../brakes/spec.ts';
import { numberLocale } from '../i18n/locale.ts';
import { t } from '../i18n/t.ts';
import type { TyreId } from '../vehicle/vehicle.ts';
import { BRAKE_PAGE_CAR, BRAKE_PAGE_IDS, LINKED_SCENE_PAGES, type BrakePageId } from './brake-links.ts';
import { brakeCarOf, ownForceShare } from './brake-cars.ts';
import { brakesOf } from './brake-records.ts';
import { carBodyById } from './car-bodies.ts';
import type { BodyCarId } from './ids.ts';

/** A second car whose ideal curve the balance scene draws beside the page's: where this car's split comes from. */
export interface SplitTwin {
  readonly car: BodyCarId;
  readonly name: string;
  /** The deceleration the split was chosen to be ideal for on that car, g. */
  readonly idealAtG: number;
}

/** What the balance scene starts from on a page. */
export interface PageBalance {
  /** β: the front share of the brake force without a valve. */
  readonly frontForceShare: number;
  /** How the share is known, for the page to say: no maker publishes it. */
  readonly how: () => string;
  /** The tyres the page opens on: the car's own by its record. The visitor may take the others. */
  readonly tyre: TyreId;
  readonly twin?: SplitTwin;
}

export interface BrakePage {
  readonly id: BrakePageId;
  /** The shared id of the car the page stands on. */
  readonly car: BodyCarId;
  readonly title: () => string;
  /** A line of what the type is, for its card in the table. */
  readonly about: () => string;
  /** Null until a stage gives the page its split. */
  readonly balance: PageBalance | null;
}

/** The GT4's brakes are the 991.2 GT3's; the deceleration is what a semi-slick of the kind holds. */
const GT3: SplitTwin = { car: 'porsche-911-gt3-991-2', name: 'GT3 991.2', idealAtG: 1.25 };

/** The bore of an axle's one piston, mm, by the page's record. */
const boreMm = (page: BrakePageId, axle: 'front' | 'rear'): string =>
  ((brakesOf(BRAKE_PAGE_CAR[page])!.spec[axle] as DiscBrake).calliper.pistonsM[0]! * 1000).toLocaleString(numberLocale, { maximumFractionDigits: 1 });

/** A page whose split follows from its own record of brakes, on the tyres its car has. */
const byRecord = (page: BrakePageId, how: () => string): PageBalance => ({
  frontForceShare: ownForceShare(BRAKE_PAGE_CAR[page]),
  how,
  tyre: carBodyById(BRAKE_PAGE_CAR[page])!.tyre.id,
});

const BRAKE_PAGE_WORDS: Readonly<Record<BrakePageId, Pick<BrakePage, 'title' | 'about' | 'balance'>>> = {
  fixed: {
    title: () => t('Нерухома скоба'),
    about: () => t('Поршні з обох боків диска, скоба прикручена намертво'),
    balance: {
      // The research's own choice: ideal for the 991.2 GT3, whose brakes the GT4 took over, at 1.25 g. That is 0.629.
      frontForceShare: idealFrontShare(brakeCarOf(carBodyById(GT3.car)!), GT3.idealAtG),
      how: () => t('наш розрахунок: частка, ідеальна для 911 GT3 991.2 на 1,25 g. Porsche розподілу не публікує'),
      // Semi-slicks, which the magazines measured the car on as well.
      tyre: carBodyById(BRAKE_PAGE_CAR.fixed)!.tyre.id,
      twin: GT3,
    },
  },
  floating: {
    title: () => t('Плаваюча скоба'),
    about: () => t('Поршень з одного боку, скоба їде по пальцях і притискає другу колодку'),
    balance: byRecord('floating', () => t('розрахунок за поршнями з омологаційної форми FISA, {front} мм спереду й {rear} мм ззаду. Радіуси, на яких тиснуть колодки, взято однаковими', { front: boreMm('floating', 'front'), rear: boreMm('floating', 'rear') })),
  },
  drum: {
    title: () => t('Барабанні гальма'),
    about: () => t('Колодки розходяться всередині барабана, і він сам притискає одну з них'),
    balance: byRecord('drum', () => t('розрахунок за розмірами із заводського посібника: барабани 230 мм і циліндри 25 мм на всіх колесах, підсилювач лише в передньому контурі. Наскільки регулятор зменшує тиск ззаду — оцінка')),
  },
  blended: {
    title: () => t('Гальма за проводом і рекуперація'),
    about: () => t('Спершу сповільнюють мотори, а колодки додають решту'),
    balance: byRecord('blended', () => t('оцінка: Tesla публікує розміри дисків, але не поршнів. Гальмування моторами сюди не входить')),
  },
};

export const BRAKE_PAGES: readonly BrakePage[] = BRAKE_PAGE_IDS.map((id) => ({ id, car: BRAKE_PAGE_CAR[id], ...BRAKE_PAGE_WORDS[id] }));

export const brakePage = (id: string): BrakePage | undefined => BRAKE_PAGES.find((p) => p.id === id);

/** The scenes of the plan's table, their pages in the catalogue's order; the pages of `first` open on the scene. */
export interface BrakeSceneRow {
  readonly id: string;
  readonly pages: readonly BrakePageId[];
  readonly first: readonly BrakePageId[];
}

export const BRAKE_SCENES = [
  { id: 'balance', pages: LINKED_SCENE_PAGES.balance, first: ['fixed'] },
  { id: 'press', pages: ['fixed', 'floating', 'drum', 'blended'], first: ['floating', 'blended'] },
  { id: 'servo', pages: ['drum'], first: ['drum'] },
  { id: 'heat', pages: ['fixed', 'floating', 'drum', 'blended'], first: [] },
  { id: 'abs', pages: ['fixed', 'floating', 'blended'], first: [] },
  { id: 'mu-split', pages: LINKED_SCENE_PAGES['mu-split'], first: [] },
  { id: 'regen', pages: ['blended'], first: [] },
  { id: 'esp', pages: ['fixed', 'blended'], first: [] },
] as const satisfies readonly BrakeSceneRow[];
export type BrakeSceneId = (typeof BRAKE_SCENES)[number]['id'];

/** The scenes of a page as its tabs have them: the one it opens on, then the rest in the table's order. */
export function scenesOfPage(id: BrakePageId): BrakeSceneId[] {
  const rows = BRAKE_SCENES.map(({ id: scene, pages, first }: BrakeSceneRow & { id: BrakeSceneId }) => ({ scene, on: pages.includes(id), first: first.includes(id) }));
  return rows.filter((s) => s.on).sort((a, b) => Number(b.first) - Number(a.first)).map((s) => s.scene);
}

/**
 * The article of a page, its text alone: src/data/brake-articles/<page>.ts, fetched with its own English (`brakes-<page>`).
 * The car's figures are not in it: the page writes them from the records (src/ui/brakes/record-facts.ts), and a number a
 * sentence needs is taken from the record as well. What its words stand on is in sources/facts/articles/brake-articles/ (docs/sources.md).
 */
export interface BrakeArticle {
  /** The type in two sentences. */
  readonly lead: () => string;
  readonly how: () => string;
  readonly pros: ReadonlyArray<() => string>;
  readonly cons: ReadonlyArray<() => string>;
  /** Why this car stands for the type. */
  readonly why: () => string;
  /** What this very car has, by its maker's words. */
  readonly car: () => string;
  /** What else the page has to tell, a heading each. */
  readonly more: ReadonlyArray<{ readonly title: () => string; readonly text: () => string }>;
  /** What the sources disagree on or leave out; the list of the estimates themselves follows it from the record. */
  readonly verify: () => string;
  /** Other cars of the kind, a line each, without a model. */
  readonly others: ReadonlyArray<() => string>;
  /** Pages of the site that show what the article names, besides the car's own. */
  readonly seeAlso: ReadonlyArray<{ readonly href: string; readonly label: () => string }>;
}
