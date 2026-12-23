// What the suspension page tells the shell's TitleBlock (the plan of one layout, ModeTabs): its name (the type, or the
// car on a car page with the type in the line under it) and its scenes as the page's modes. The scenes are more than
// six, so the shell draws them as one button 'Scene: Obstacle ▾' with the list, which keeps them to one line on a
// phone; [ and ] step through them. Each mode is a link to the page with its `?s=`, so a click, a key and a new tab all
// open the same scene. Without the DOM, so the tests build the title as the section does.

import { t } from '../../i18n/t.ts';
import type { RouteTarget } from '../../shell/router.ts';
import type { PageAction, PageMode, TitleState } from '../../shell/title-block.ts';
import { choicePath, titleOf, type PageChoice } from './pages.ts';
import { defaultSceneOf, pageScenesOf, sceneLabel, scenesOf, type SceneId } from './scenes.ts';
import { TYRE_HEADING } from './tyre-scene.ts';

/** The target of a scene of a page: the page's own scene has no `s=`; the axle the address asked for stays; `extra` adds the scene's own keys (the lap's tyres). */
export function sceneTarget(choice: PageChoice, scene: SceneId, extra: Record<string, string | null> = {}): RouteTarget {
  const s = scene === defaultSceneOf(pageScenesOf(choice.page)) ? null : scene;
  return { section: 'suspensions', page: 'catalogue', path: choicePath(choice), query: { s, ...(choice.axle ? { axle: choice.axle } : {}), ...extra } };
}

/**
 * The page's scenes as modes, the one shown current. `href` writes a target as the router does (the visitor's
 * context kept); `extra` gives a scene's own keys for its link.
 */
export function sceneModes(
  choice: PageChoice,
  shown: SceneId,
  steering: boolean,
  href: (target: RouteTarget) => string,
  extra: (scene: SceneId) => Record<string, string | null> = () => ({}),
): PageMode[] {
  return scenesOf(pageScenesOf(choice.page), steering).map((scene) => ({
    key: scene,
    label: sceneLabel(scene),
    href: href(sceneTarget(choice, scene, extra(scene))),
    current: scene === shown,
  }));
}

/**
 * The TitleBlock's state for a page in a scene. The tyre scene's tyre belongs to no page: its line says what the scene
 * shows, while the name, the neighbours and the cars stay the page's, so ← → still go to another type.
 */
export function pageTitle(choice: PageChoice, scene: SceneId, modes: PageMode[], actions: PageAction[] = []): TitleState {
  const heading = titleOf(choice);
  return { title: heading.title, sub: escapeHtml(scene === 'tyre' ? TYRE_HEADING.sub : heading.sub), modes, modeLabel: t('Сцена'), actions };
}

/** The line under the name is markup in the TitleBlock: a car's name or a source may hold '&' or '<'. */
const escapeHtml = (s: string): string => s.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]!);
