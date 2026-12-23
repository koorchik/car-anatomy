// The brakes section as the shell and the other sections link to it: its types of brake, the car each page stands on and
// the pages open now. Plain ids: the shell's registry reads them at the very start of the site, before the section's data
// (src/data/brakes.ts, which takes these lines) and its English.

/** The types of brake, in the order of the catalogue. */
export const BRAKE_PAGE_IDS = ['fixed', 'floating', 'drum', 'blended'] as const;
export type BrakePageId = (typeof BRAKE_PAGE_IDS)[number];

/** The pages open now; a page stage adds its own. The first is what #/brakes shows. */
export const OPEN_BRAKE_PAGES: readonly BrakePageId[] = ['fixed', 'floating', 'drum', 'blended'];

/** The car of each page, by the site's shared id. */
export const BRAKE_PAGE_CAR: Readonly<Record<BrakePageId, string>> = {
  fixed: 'porsche-718-cayman-gt4',
  floating: 'bmw-m3-e30',
  drum: 'luaz-969m',
  blended: 'tesla-model-3-lr-awd',
};
