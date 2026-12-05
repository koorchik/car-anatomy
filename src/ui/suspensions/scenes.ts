// The scenes of the suspension page and the address that picks one (`?s=`, suspensions plan, addresses). The bump
// scene opens by default; the rough road and the shaker are stage P3's; the travel scene is the rig of stage P1b, where
// a slider holds the wheel at any travel; the roll scene (stage P7) turns the whole car; the tyre scene (stage P11) puts
// one tyre on its own on a glass road; the lap scene (stage P10) takes a car of the oil page round the test circuit; the
// handling scene (stage P12a) drives the page's car on the skidpad. The springs and the active suspension (stage P14)
// stand the corner on a loaded rig and drive it with a controlled damper (springs-scene.ts, active-scene.ts). The axle
// scene (stage P6b) is a solid axle's rig, on the solid-axle pages only, where it opens by default and stands beside the
// whole car's scenes alone. A twist-beam page (stage P6a) has no corner to run over an obstacle, a rough road or a stand
// either: it opens on its travel scene, which drives the beam, beside the whole car's and the tyre scenes. The pitch
// scene (stage P9) brakes and accelerates the page's whole car, on every page. The steering scene (stage P13,
// steering-scene.ts) steers the front axle of the page's car on every page whose car has one it can show. More scenes
// come with their stages and join this list; ↑ and ↓ go through a page's own.

import { t } from '../../i18n/t.ts';

export type SceneId = 'bump' | 'road' | 'shaker' | 'travel' | 'roll' | 'pitch' | 'tyre' | 'lap' | 'handling' | 'springs' | 'active' | 'axle' | 'steering';
export const SCENES: readonly SceneId[] = ['bump', 'road', 'shaker', 'travel', 'roll', 'pitch', 'tyre', 'lap', 'handling', 'springs', 'active', 'axle', 'steering'];
export const DEFAULT_SCENE: SceneId = 'bump';

/** What a page has in place of an independent corner, which decides its scenes: nothing (`corner`), a twist beam
 *  (stage P6a) or a solid axle (stage P6b). */
export type PageScenes = 'corner' | 'beam' | 'solid';
export const pageScenesOf = (page: { beam?: true; solid?: true }): PageScenes => (page.solid ? 'solid' : page.beam ? 'beam' : 'corner');

/** The scenes of a page: a twist-beam page's are the beam's travel, the whole car's, the tyre and the steering; a
 *  solid-axle page has no corner to drive, so it has the axle's rig, the whole car's scenes and the steering. A page
 *  whose car has no steering scene (`steering` false) leaves that out. */
const SCENES_OF: Record<PageScenes, readonly SceneId[]> = {
  corner: SCENES.filter((s) => s !== 'axle'),
  beam: ['travel', 'roll', 'pitch', 'tyre', 'steering'],
  solid: ['axle', 'roll', 'pitch', 'steering'],
};
export const scenesOf = (kind: PageScenes, steering = true): readonly SceneId[] =>
  SCENES_OF[kind].filter((s) => steering || s !== 'steering');
/** The scene a page opens with. */
export const defaultSceneOf = (kind: PageScenes): SceneId => (kind === 'solid' ? 'axle' : kind === 'beam' ? 'travel' : DEFAULT_SCENE);
/** The scene to show on a page: the one asked for if the page has it, its default otherwise. */
export const sceneOn = (id: SceneId, kind: PageScenes, steering = true): SceneId => (scenesOf(kind, steering).includes(id) ? id : defaultSceneOf(kind));

export const sceneLabel = (id: SceneId): string =>
  ({
    bump: t('Перешкода'),
    road: t('Погана дорога'),
    shaker: t('Стенд'),
    travel: t('Хід колеса'),
    roll: t('Крен'),
    pitch: t('Гальмування й розгін'),
    tyre: t('Шина'),
    lap: t('Коло'),
    handling: t('Поворот на швидкості'),
    springs: t('Пружини'),
    active: t('Активна підвіска'),
    axle: t('Міст'),
    steering: t('Кермо'),
  })[id];

/** The scenes of the ride (stage P3): they share the wheel's mass and the article on measuring a suspension. */
export const isRideScene = (id: SceneId): id is 'road' | 'shaker' => id === 'road' || id === 'shaker';

/** The scene a route's `s=` names, or the default for anything else. */
export const sceneOf = (query: Record<string, string>): SceneId => (SCENES.includes(query.s as SceneId) ? (query.s as SceneId) : DEFAULT_SCENE);

/** The scene `direction` steps away from `id`, round the list (a page's own, scenesOf). */
export const stepScene = (id: SceneId, direction: -1 | 1, list: readonly SceneId[] = SCENES): SceneId =>
  list[(Math.max(0, list.indexOf(id)) + direction + list.length) % list.length]!;
