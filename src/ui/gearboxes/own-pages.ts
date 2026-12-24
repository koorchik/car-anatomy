// The pages with a section of their own (the automatic, the CVT, the dual-clutch, the hybrid, the dog box, the
// differential), each declared once: its address, the section whose catalogue walks it, its name in that catalogue and
// the chunk that shows it. The gearbox section's list of pages (load.ts), its catalogue (catalogue.ts) and the host that
// mounts the pages (pages.ts) are read from here. Light: the loader carries it, so a page's chunk and dictionaries come
// only through `load`. The four-wheel drives had a page here once; their pages are the drivetrains' (stage V7a).

import type { GearboxPageId } from '../../data/ids.ts';
import { withDictionaries } from '../../i18n/dictionaries.ts';
import { t } from '../../i18n/t.ts';
import type { FirstText } from '../../shell/boot-frame.ts';
import type { Route } from '../../shell/routes.ts';
import type { Section, SectionId } from '../../shell/section.ts';

/** A page's own Section, as the gearbox section's host mounts it; `drive` is what window.__engine reaches. */
export type OwnPageSection = Section & { readonly drive?: unknown };

/** The pages with a section of their own: gearboxes of the catalogue, and the differentials, which are no gearbox. */
export type OwnPageId = Exclude<GearboxPageId, 'manual-rwd' | 'manual-transaxle'> | 'differential';

export interface OwnPage {
  /** The id in the address, `#/<section>/<id>`. */
  readonly id: OwnPageId;
  /** The section whose catalogue walks the page and whose host shows it. */
  readonly section: SectionId;
  /** The page's name: its h1, its item in the catalogue, its card in the table. */
  title(): string;
  /** What the page says before its 3D is here (SectionEntry.text), a chunk of its own. */
  text(route: Route): Promise<FirstText>;
  /** The page's chunk with its dictionaries, fetched the first time its address is opened. */
  load(): Promise<OwnPageSection>;
}

/** In the order the catalogue walks them, after the manual pages. */
export const OWN_PAGES: readonly OwnPage[] = [
  {
    id: 'automatic',
    section: 'gearboxes',
    title: () => t('Гідромеханічний автомат'),
    text: (route) => withDictionaries(['engine-common', 'gearboxes', 'gearbox-parts', 'gearbox-automatic', 'gearbox-shift-lab', 'engine-records', 'gearbox-records', 'driving'], () => import('./automatic/first-text.ts')).then((m) => m.firstText(route)),
    load: async () => {
      const { AutomaticSection } = await withDictionaries(['engine-common', 'gearboxes', 'gearbox-parts', 'gearbox-automatic', 'gearbox-shift-lab', 'engine-records', 'gearbox-records', 'driving'], () => import('./automatic/section.ts'));
      return new AutomaticSection();
    },
  },
  {
    id: 'cvt',
    section: 'gearboxes',
    title: () => t('Варіатор'),
    text: (route) => withDictionaries(['engine-common', 'gearboxes', 'gearbox-parts', 'gearbox-cvt', 'engine-records', 'gearbox-records', 'driving'], () => import('./cvt/first-text.ts')).then((m) => m.firstText(route)),
    load: async () => {
      const { CvtSection } = await withDictionaries(['engine-common', 'gearboxes', 'gearbox-parts', 'gearbox-cvt', 'engine-records', 'gearbox-records', 'driving'], () => import('./cvt/section.ts'));
      return new CvtSection();
    },
  },
  {
    id: 'dct',
    section: 'gearboxes',
    title: () => t('Коробка з двома зчепленнями'),
    text: (route) => withDictionaries(['engine-common', 'gearboxes', 'gearbox-parts', 'gearbox-dct', 'gearbox-shift-lab', 'engine-records', 'gearbox-records', 'driving'], () => import('./dct/first-text.ts')).then((m) => m.firstText(route)),
    load: async () => {
      const { DctSection } = await withDictionaries(['engine-common', 'gearboxes', 'gearbox-parts', 'gearbox-dct', 'gearbox-shift-lab', 'engine-records', 'gearbox-records', 'driving'], () => import('./dct/section.ts'));
      return new DctSection();
    },
  },
  {
    id: 'power-split',
    section: 'gearboxes',
    title: () => t('Гібрид із розподілом потужності'),
    text: (route) => withDictionaries(['engine-common', 'gearboxes', 'gearbox-parts', 'gearbox-power-split', 'engine-records', 'gearbox-records', 'driving'], () => import('./power-split/first-text.ts')).then((m) => m.firstText(route)),
    load: async () => {
      const { PowerSplitSection } = await withDictionaries(['engine-common', 'gearboxes', 'gearbox-parts', 'gearbox-power-split', 'engine-records', 'gearbox-records', 'driving'], () => import('./power-split/section.ts'));
      return new PowerSplitSection();
    },
  },
  {
    id: 'sequential',
    section: 'gearboxes',
    title: () => t('Кулачкова коробка'),
    text: (route) => withDictionaries(['engine-common', 'gearboxes', 'gearbox-parts', 'gearbox-sequential', 'engine-records', 'gearbox-records', 'driving'], () => import('./sequential/first-text.ts')).then((m) => m.firstText(route)),
    load: async () => {
      const { SequentialSection } = await withDictionaries(['engine-common', 'gearboxes', 'gearbox-parts', 'gearbox-sequential', 'engine-records', 'gearbox-records', 'driving'], () => import('./sequential/section.ts'));
      return new SequentialSection();
    },
  },
  {
    id: 'differential',
    section: 'gearboxes',
    title: () => t('Диференціал і кардан'),
    text: (route) => withDictionaries(['engine-common', 'gearboxes', 'gearbox-parts', 'gearbox-differential', 'engine-records', 'gearbox-records'], () => import('./differential/first-text.ts')).then((m) => m.firstText(route)),
    load: async () => {
      const { DifferentialSection } = await withDictionaries(['engine-common', 'gearboxes', 'gearbox-parts', 'gearbox-differential', 'engine-records', 'gearbox-records'], () => import('./differential/section.ts'));
      return new DifferentialSection();
    },
  },
];

/** The pages a section's catalogue walks and its host shows. */
export const ownPagesOf = (section: SectionId): readonly OwnPage[] => OWN_PAGES.filter((p) => p.section === section);

/** The page of a section with this id, if it has one. */
export const ownPage = (section: SectionId, id: string): OwnPage | undefined => OWN_PAGES.find((p) => p.section === section && p.id === id);
