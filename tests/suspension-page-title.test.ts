// The suspension page on the shared TitleBlock (the plan of one layout, stage U7a): its name is the type, or the car
// with the type in the line under it; its scenes are the page's modes, which the shell draws as one list 'Scene ▾'
// since there are more than six, and each scene's link opens that scene on the same page and car.

import { describe, expect, it } from 'vitest';
import { SUSPENSION_PAGES, suspensionPage } from '../src/data/suspensions.ts';
import type { RouteTarget } from '../src/shell/router.ts';
import { formatRoute, parseRoute } from '../src/shell/routes.ts';
import { modesHtml } from '../src/shell/title-block.ts';
import { SUSPENSION_CATALOGUE } from '../src/ui/suspensions/catalogue.ts';
import { pageTitle, sceneModes } from '../src/ui/suspensions/page-title.ts';
import { pageName, type PageChoice } from '../src/ui/suspensions/pages.ts';
import { defaultSceneOf, pageScenesOf, sceneOf, scenesOf } from '../src/ui/suspensions/scenes.ts';
import { TYRE_HEADING } from '../src/ui/suspensions/tyre-scene.ts';

/** A target written as the router writes it without a visitor's context: the keys given null left out. */
const href = (target: RouteTarget): string =>
  formatRoute({ ...target, query: Object.fromEntries(Object.entries(target.query ?? {}).filter((e): e is [string, string] => e[1] !== null)) });

const page = (id: string): PageChoice => ({ page: suspensionPage(id)!, car: null });

describe('the suspension page in the TitleBlock', () => {
  it('lists every scene of each page as a mode, the one shown current, and opens it on the same page and car', () => {
    for (const p of SUSPENSION_PAGES) {
      for (const choice of [{ page: p, car: null }, ...p.cars.map((car) => ({ page: p, car }))]) {
        const kind = pageScenesOf(p);
        for (const steering of [true, false]) {
          const scenes = scenesOf(kind, steering);
          const shown = scenes[scenes.length - 1]!;
          const modes = sceneModes(choice, shown, steering, href);
          expect(modes.map((m) => m.key), p.id).toEqual(scenes);
          expect(modes.filter((m) => m.current).map((m) => m.key)).toEqual([shown]);
          for (const mode of modes) {
            const route = parseRoute(mode.href);
            expect(route.section).toBe('suspensions');
            expect(route.page).toBe('catalogue');
            expect(sceneOf(route.query), mode.href).toBe(mode.key === defaultSceneOf(kind) ? 'bump' : mode.key);
            // The page's own scene needs no `s=`, as the address had it before.
            expect('s' in route.query, mode.href).toBe(mode.key !== defaultSceneOf(kind));
            expect(SUSPENSION_CATALOGUE.locate(route), mode.href).toEqual({ item: p.id, variant: choice.car?.link.car ?? p.id });
          }
        }
      }
    }
  });

  it('puts more than six scenes behind one button, so they take one line on a phone', () => {
    const modes = sceneModes(page('macpherson'), 'roll', true, href);
    expect(modes.length).toBeGreaterThan(6);
    const html = modesHtml(modes, pageTitle(page('macpherson'), 'roll', modes).modeLabel);
    expect(html).toContain('class="btn mode-menu-open"');
    expect(html).toContain('Сцена: Крен ▾');
    expect(html.match(/role="option"/g)).toHaveLength(modes.length);
    // A solid axle opens on its rig, which comes first.
    expect(sceneModes(page('live-axle'), 'axle', true, href)[0]!.key).toBe('axle');
  });

  it('gives a scene its own keys in its link: the lap its tyres', () => {
    const modes = sceneModes(page('macpherson'), 'bump', true, href, (scene): Record<string, string | null> => (scene === 'lap' ? { t: 'semi' } : {}));
    expect(modes.find((m) => m.key === 'lap')!.href).toBe('#/suspensions/macpherson?s=lap&t=semi');
    expect(modes.find((m) => m.key === 'bump')!.href).toBe('#/suspensions/macpherson');
  });

  it('names the type, or the car with the type in the line under it, in every scene', () => {
    const macpherson = page('macpherson');
    const modes = sceneModes(macpherson, 'bump', true, href);
    expect(pageTitle(macpherson, 'bump', modes).title).toBe(pageName('macpherson'));
    const p = SUSPENSION_PAGES.find((x) => x.cars.length)!;
    const car = { page: p, car: p.cars[0]! };
    const state = pageTitle(car, 'roll', sceneModes(car, 'roll', true, href));
    expect(state.title).not.toBe(pageName(p.id));
    expect(state.sub).toContain(pageName(p.id));
    // The tyre scene keeps the page's name, so the neighbours and the cars stay; its line says what the scene shows.
    const tyre = pageTitle(macpherson, 'tyre', modes);
    expect(tyre.title).toBe(pageName('macpherson'));
    expect(tyre.sub).toBe(TYRE_HEADING.sub);
  });
});
