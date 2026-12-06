// What each suspension scene puts into the shared regions (the plan of one layout, ToolRow, Dash, StatusCards): which
// time modes it offers and why it lacks the others, whether it offers the shell's 'Take apart', whether it has switches
// of its own in the ToolRow, how tall its dash is and whether its numbers move to 'Performance' on a phone. Without the
// DOM, so the tests read the same table the section works from.

import { t } from '../../i18n/t.ts';
import type { TimeCapabilities } from '../../shell/section.ts';
import { dashHeight, type DashHeight } from '../widgets/dash-size.ts';
import type { SceneId } from './scenes.ts';

/** The factors of the slow-down ×k (suspensions plan, the speed control: ×0.02…×0.5). */
export const SLOWDOWN: readonly number[] = [0.02, 0.05, 0.1, 0.25, 0.5];

/** The scenes that play in true time and may be slowed down ×k with a clock. */
const TIMED: ReadonlySet<SceneId> = new Set(['bump', 'road', 'shaker', 'roll', 'pitch', 'lap', 'handling', 'active']);

/** Why a timed scene has neither the slow nor the readable mode: those hold a shaft's revs, and a suspension has none. */
const noRevs = (): string => t('Тут немає валу, обертів якого можна притримати: рух сповільнює «Уповільнення»');

/** Why a scene that stands where its controls put it has no motion in time to slow down. */
function standsReason(scene: SceneId, beam: boolean): string {
  switch (scene) {
    case 'travel':
      return beam ? t('Балку тримає на ході повзунок «Хід колеса»: у часі тут нічого не відбувається') : t('Колесо тримає на ході повзунок «Хід колеса»: у часі тут нічого не відбувається');
    case 'tyre':
      return t('Навантаження й кути шини задають налаштування: у часі тут нічого не відбувається');
    case 'springs':
      return t('Вантаж на кут кладуть налаштування: у часі тут нічого не відбувається');
    case 'axle':
      return t('Міст ставлять у положення повзунки: у часі тут нічого не відбувається');
    case 'steering':
      return t('Колеса повертає повзунок «Кермо»: у часі тут нічого не відбувається');
    default:
      return noRevs();
  }
}

/**
 * The time a scene offers. A timed one has the real time and the slow-down ×k; the slow and the readable modes stay in
 * their places, inactive with the reason. A scene that stands where its sliders put it has the real time only, and the
 * three others say why.
 */
export function sceneTime(scene: SceneId, beam = false): TimeCapabilities {
  if (TIMED.has(scene)) return { modes: ['real', 'slowdown'], slowdown: SLOWDOWN, unavailable: { slow: noRevs(), readable: noRevs() } };
  const why = standsReason(scene, beam);
  return { modes: ['real'], unavailable: { slow: why, readable: why, slowdown: why } };
}

/** Whether the scene offers the shell's 'Take apart': the corner on its rig, the twist beam and the tyre come apart. */
export const sceneExplodes = (scene: SceneId): boolean => scene === 'travel' || scene === 'tyre';

/** Whether the scene has switches of its own in the ToolRow (overlays, sliders, a camera); the lap and the tyre have none. */
export const sceneHasTools = (scene: SceneId): boolean => scene !== 'lap' && scene !== 'tyre';

/** Whether the scene's dash has a column of numbers, which goes to 'Performance' on a phone. */
export const sceneHasNumbers = (scene: SceneId): boolean => ['bump', 'travel', 'roll', 'pitch', 'lap', 'handling', 'axle', 'steering'].includes(scene);

/** The dash's height from the shared set: the bump scene's strip and numbers fit the low one, every other the usual. */
export function sceneDashHeight(scene: SceneId, small: boolean): number {
  const height: DashHeight = scene === 'bump' ? 168 : 212;
  return dashHeight(height, small);
}
