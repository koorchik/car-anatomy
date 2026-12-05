// The keys of the suspension pages, as bindings for the shell's KeyMap (the plan of one layout, its keys): Space is
// the scene's event or its pause, since the section has no gas. [ ] (another scene, the TitleBlock's modes), ← →
// (another type of suspension) and T are the shell's (nav.ts), from the catalogue and the page's modes; the views are
// the shell's too (1/2/3, V). Without the DOM, so the test of the keys binds them as the section does.

import { t } from '../../i18n/t.ts';
import type { KeyBinding } from '../../shell/section.ts';
import type { SceneId } from './scenes.ts';

/** What the keys do; the section wires them to its scenes. */
export interface SuspensionKeyActions {
  /** The scene's event: drive over the obstacle again. False when the scene shown has none. */
  event(): boolean;
}

/**
 * What Space does in a scene, as the help and the hint name it: the scene's own button. Null where the scene has no
 * event (the travel rig, the tyre, the shaker), so the help does not offer a key that does nothing there.
 */
export function sceneEventLabel(scene: SceneId): string | null {
  switch (scene) {
    case 'bump':
      return t('Наїхати на перешкоду');
    case 'roll':
      return t('Різко повернути');
    case 'pitch':
      return t('Гальмо в підлогу');
    case 'lap':
      return t('Почати коло');
    case 'handling':
      return t('Почати маневр');
    case 'road':
    case 'active':
      return t('Спочатку');
    default:
      return null;
  }
}

/** The section's contexts, the most specific first. */
export const SUSPENSION_KEY_CONTEXTS = ['suspensions'] as const;

export function suspensionKeys(actions: SuspensionKeyActions): KeyBinding[] {
  return [
    {
      codes: ['Space'],
      // The page's own scene until the section names the one shown (sceneEventLabel).
      label: sceneEventLabel('bump'),
      down: (event) => {
        // A focused button or link takes Space itself, as a keyboard expects: the pause button pauses, a choice is chosen.
        if (inside(event.target, 'button, a[href], [role="button"]')) return false;
        if (!actions.event()) return false;
        event.preventDefault();
        return true;
      },
    },
  ];
}

/** Whether a key went to an element that matches `selector` or to something inside one. */
function inside(target: EventTarget | null, selector: string): boolean {
  const el = target as { closest?: (selector: string) => unknown } | null;
  return typeof el?.closest === 'function' && el.closest(selector) !== null;
}
