// The brakes section as the shell and the other sections link to it: its types of brake, the car each page stands on and
// the pages open now. Plain ids: the shell's registry reads them at the very start of the site, before the section's data
// (src/data/brakes.ts, which takes these lines) and its English.

import type { BodyCarId } from './ids.ts';

/** The types of brake, in the order of the catalogue. */
export const BRAKE_PAGE_IDS = ['fixed', 'floating', 'drum', 'blended'] as const;
export type BrakePageId = (typeof BRAKE_PAGE_IDS)[number];

/** The pages open now; a page stage adds its own. The first is what #/brakes shows. */
export const OPEN_BRAKE_PAGES: readonly BrakePageId[] = ['fixed', 'floating', 'drum', 'blended'];

/** The car of each page, by the site's shared id. */
export const BRAKE_PAGE_CAR: Readonly<Record<BrakePageId, BodyCarId>> = {
  fixed: 'porsche-718-cayman-gt4',
  floating: 'bmw-m3-e30',
  drum: 'luaz-969m',
  blended: 'tesla-model-3-lr-awd',
};

/**
 * Scenes of this section that go on from a scene of the suspensions, and lead back to it: the split between the axles
 * from the pitch of a braking car, the wheels on two grounds from the braking in a turn.
 */
export const SUSPENSION_SCENE_OF = { balance: 'pitch', 'mu-split': 'handling' } as const;
export type LinkedBrakeScene = keyof typeof SUSPENSION_SCENE_OF;

/** The pages that have each of them: a link to it from a car on another page goes to the usual one. */
export const LINKED_SCENE_PAGES = {
  balance: ['fixed', 'floating', 'drum', 'blended'],
  'mu-split': ['fixed', 'floating'],
} as const satisfies Record<LinkedBrakeScene, readonly BrakePageId[]>;

/**
 * Which of them have what plays them (src/ui/brakes/scenes.ts). The suspensions read it here, without loading the section:
 * the stage that builds the scene adds it, and tests/brake-suspension-links.test.ts asks for it.
 */
export const OPEN_LINKED_SCENES: readonly LinkedBrakeScene[] = ['balance', 'mu-split'];

/** The scene of the brakes a scene of the suspensions leads to; undefined while it is not there. */
export const brakeSceneFor = (scene: 'pitch' | 'handling'): LinkedBrakeScene | undefined => OPEN_LINKED_SCENES.find((id) => SUSPENSION_SCENE_OF[id] === scene);
