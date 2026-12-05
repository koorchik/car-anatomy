// The scenes of the suspension page and the address that picks one (`?s=`, suspensions plan, addresses). The bump
// scene opens by default; the rough road and the shaker are stage P3's; the travel scene is the rig of stage P1b, where
// a slider holds the wheel at any travel; the roll scene (stage P7) turns the whole car; the
// tyre scene (stage P11) puts one tyre on its own on a glass road. More scenes come with their
// stages and join this list; ↑ and ↓ go through a page's own. A twist-beam page (stage P6a) has no corner to run over
// an obstacle, a rough road or a stand: it opens on its travel scene, which drives the beam, beside the roll and the
// tyre scenes.

import { t } from '../../i18n/t.ts';

export type SceneId = 'bump' | 'road' | 'shaker' | 'travel' | 'roll' | 'tyre';
export const SCENES: readonly SceneId[] = ['bump', 'road', 'shaker', 'travel', 'roll', 'tyre'];
export const DEFAULT_SCENE: SceneId = 'bump';

export const sceneLabel = (id: SceneId): string => ({ bump: t('Перешкода'), road: t('Погана дорога'), shaker: t('Стенд'), travel: t('Хід колеса'), roll: t('Крен'), tyre: t('Шина') })[id];

/** The scenes of the ride (stage P3): they share the wheel's mass and the article on measuring a suspension. */
export const isRideScene = (id: SceneId): id is 'road' | 'shaker' => id === 'road' || id === 'shaker';

/** The scenes of a page: a twist-beam page's are the beam's travel, the roll and the tyre. */
const BEAM_SCENES: readonly SceneId[] = ['travel', 'roll', 'tyre'];
export const scenesOf = (beam: boolean): readonly SceneId[] => (beam ? BEAM_SCENES : SCENES);
/** The scene a page opens with. */
export const defaultSceneOf = (beam: boolean): SceneId => (beam ? 'travel' : DEFAULT_SCENE);
/** The scene to show on a page: the one asked for if the page has it, its default otherwise. */
export const sceneOn = (id: SceneId, beam: boolean): SceneId => (scenesOf(beam).includes(id) ? id : defaultSceneOf(beam));

/** The scene a route's `s=` names, or the default for anything else. */
export const sceneOf = (query: Record<string, string>): SceneId => (SCENES.includes(query.s as SceneId) ? (query.s as SceneId) : DEFAULT_SCENE);

/** The scene `direction` steps away from `id`, round the list (a page's own, scenesOf). */
export const stepScene = (id: SceneId, direction: -1 | 1, list: readonly SceneId[] = SCENES): SceneId =>
  list[(Math.max(0, list.indexOf(id)) + direction + list.length) % list.length]!;
