// The scenes of the suspension page and the address that picks one (`?s=`, suspensions plan, addresses). The bump
// scene opens by default; the rough road and the shaker are stage P3's; the travel scene is the rig of stage P1b, where
// a slider holds the wheel at any travel; the roll scene (stage P7) turns the whole car; the axle scene (stage P6b) is
// a solid axle's rig, the one corner-free scene, on the solid-axle pages only, where it opens by default and stands
// beside the roll scene alone. More scenes come with their stages and join this list; ↑ and ↓ go through a page's own.

import { t } from '../../i18n/t.ts';

export type SceneId = 'bump' | 'road' | 'shaker' | 'travel' | 'roll' | 'axle';
export const SCENES: readonly SceneId[] = ['bump', 'road', 'shaker', 'travel', 'roll', 'axle'];
export const DEFAULT_SCENE: SceneId = 'bump';

/** The scenes of a page: a solid-axle page has no corner to drive, so it has the axle's rig and the roll scene. */
const CORNER_SCENES: readonly SceneId[] = SCENES.filter((s) => s !== 'axle');
const SOLID_SCENES: readonly SceneId[] = ['axle', 'roll'];
export const scenesOf = (solid: boolean): readonly SceneId[] => (solid ? SOLID_SCENES : CORNER_SCENES);
/** The scene a page opens with. */
export const defaultSceneOf = (solid: boolean): SceneId => (solid ? 'axle' : DEFAULT_SCENE);
/** The scene to show on a page: the one asked for if the page has it, its default otherwise. */
export const sceneOn = (id: SceneId, solid: boolean): SceneId => (scenesOf(solid).includes(id) ? id : defaultSceneOf(solid));

export const sceneLabel = (id: SceneId): string =>
  ({ bump: t('Перешкода'), road: t('Погана дорога'), shaker: t('Стенд'), travel: t('Хід колеса'), roll: t('Крен'), axle: t('Міст') })[id];

/** The scenes of the ride (stage P3): they share the wheel's mass and the article on measuring a suspension. */
export const isRideScene = (id: SceneId): id is 'road' | 'shaker' => id === 'road' || id === 'shaker';

/** The scene a route's `s=` names, or the default for anything else. */
export const sceneOf = (query: Record<string, string>): SceneId => (SCENES.includes(query.s as SceneId) ? (query.s as SceneId) : DEFAULT_SCENE);

/** The scene `direction` steps away from `id`, round the list (a page's own, scenesOf). */
export const stepScene = (id: SceneId, direction: -1 | 1, list: readonly SceneId[] = SCENES): SceneId =>
  list[(Math.max(0, list.indexOf(id)) + direction + list.length) % list.length]!;
