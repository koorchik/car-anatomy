// The pages with a section of their own (the automatic, the CVT, the dual-clutch, the hybrid, the dog box, the
// differential, four-wheel drive), each declared once: its address, the section whose catalogue walks it, its name in
// that catalogue and the chunk that shows it. The gearbox section's list of pages (load.ts), its catalogue
// (catalogue.ts) and the host that mounts the pages (pages.ts) are read from here, so a page moves to another section
// (four-wheel drive and the differential to the planned 'Drive layouts') by its `section` alone. Light: the loader
// carries it, so a page's chunk and dictionaries come only through `load`.

import { withDictionaries } from '../../i18n/dictionaries.ts';
import { t } from '../../i18n/t.ts';
import type { Section, SectionId } from '../../shell/section.ts';

/** A page's own Section, as the gearbox section's host mounts it; `drive` is what window.__engine reaches. */
export type OwnPageSection = Section & { readonly drive?: unknown };

export interface OwnPage {
  /** The id in the address, `#/<section>/<id>`. */
  readonly id: string;
  /** The section whose catalogue walks the page and whose host shows it. */
  readonly section: SectionId;
  /** The page's name: its h1, its item in the catalogue, its card in the table. */
  title(): string;
  /** The page's chunk with its dictionaries, fetched the first time its address is opened. */
  load(): Promise<OwnPageSection>;
}

/** In the order the catalogue walks them, after the manual pages. */
export const OWN_PAGES: readonly OwnPage[] = [
  {
    id: 'automatic',
    section: 'gearboxes',
    title: () => t('Гідромеханічний автомат'),
    load: async () => {
      const { AutomaticSection } = await withDictionaries(['engines', 'gearboxes', 'gearbox-parts', 'gearbox-automatic', 'gearbox-shift-lab'], () => import('./automatic/section.ts'));
      return new AutomaticSection();
    },
  },
  {
    id: 'cvt',
    section: 'gearboxes',
    title: () => t('Варіатор'),
    load: async () => {
      const { CvtSection } = await withDictionaries(['engines', 'gearboxes', 'gearbox-parts', 'gearbox-cvt', 'presets'], () => import('./cvt/section.ts'));
      return new CvtSection();
    },
  },
  {
    id: 'dct',
    section: 'gearboxes',
    title: () => t('Коробка з двома зчепленнями'),
    load: async () => {
      const { DctSection } = await withDictionaries(['engines', 'gearboxes', 'gearbox-parts', 'gearbox-dct', 'gearbox-shift-lab', 'presets'], () => import('./dct/section.ts'));
      return new DctSection();
    },
  },
  {
    id: 'power-split',
    section: 'gearboxes',
    title: () => t('Гібрид із розподілом потужності'),
    load: async () => {
      const { PowerSplitSection } = await withDictionaries(['engines', 'gearboxes', 'gearbox-parts', 'presets', 'gearbox-power-split'], () => import('./power-split/section.ts'));
      return new PowerSplitSection();
    },
  },
  {
    id: 'sequential',
    section: 'gearboxes',
    title: () => t('Кулачкова коробка'),
    load: async () => {
      const { SequentialSection } = await withDictionaries(['engines', 'gearboxes', 'gearbox-parts', 'gearbox-sequential', 'presets'], () => import('./sequential/section.ts'));
      return new SequentialSection();
    },
  },
  {
    id: 'differential',
    section: 'gearboxes',
    title: () => t('Диференціал і кардан'),
    load: async () => {
      const { DifferentialSection } = await withDictionaries(['engines', 'gearboxes', 'gearbox-parts', 'presets', 'gearbox-differential'], () => import('./differential/section.ts'));
      return new DifferentialSection();
    },
  },
  {
    id: 'awd',
    section: 'gearboxes',
    title: () => t('Повний привід'),
    load: async () => {
      const { AwdSection } = await withDictionaries(['engines', 'gearboxes', 'gearbox-parts', 'presets', 'gearbox-awd'], () => import('./awd/section.ts'));
      return new AwdSection();
    },
  },
];

/** The pages a section's catalogue walks and its host shows. */
export const ownPagesOf = (section: SectionId): readonly OwnPage[] => OWN_PAGES.filter((p) => p.section === section);

/** The page of a section with this id, if it has one. */
export const ownPage = (section: SectionId, id: string): OwnPage | undefined => OWN_PAGES.find((p) => p.section === section && p.id === id);
