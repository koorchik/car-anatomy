// The links between the scenes of the suspensions and those of the brakes that go on from them (stage B7c): a pair leads
// both ways, each address opens a page that is there on a scene it has, and a scene still to come has no link.

import { describe, expect, it } from 'vitest';
import { BRAKE_PAGE_CAR, brakeSceneFor, OPEN_BRAKE_PAGES, OPEN_LINKED_SCENES, SUSPENSION_SCENE_OF, type LinkedBrakeScene } from '../src/data/brake-links.ts';
import { scenesOfPage } from '../src/data/brakes.ts';
import { SUSPENSION_PAGES } from '../src/data/suspensions.ts';
import { pageHasCar, pageShown } from '../src/shell/registry.ts';
import { parseRoute } from '../src/shell/routes.ts';
import { sceneModule } from '../src/ui/brakes/scenes.ts';
import { suspensionLink } from '../src/ui/brakes/suspension-link.ts';
import { brakeLink } from '../src/ui/suspensions/brake-link.ts';
import { pageScenesOf, sceneOf, scenesOf } from '../src/ui/suspensions/scenes.ts';

const LINKED = Object.keys(SUSPENSION_SCENE_OF) as LinkedBrakeScene[];

describe('the scenes of the brakes and of the suspensions', () => {
  it.each(LINKED)('%s is open to the suspensions exactly when something plays it (OPEN_LINKED_SCENES)', (scene) => {
    expect(OPEN_LINKED_SCENES.includes(scene), `src/data/brake-links.ts, OPEN_LINKED_SCENES: ${scene}`).toBe(sceneModule(scene) !== undefined);
  });

  it.each(['pitch', 'handling'] as const)('%s leads to the car’s own page of the brakes, or to the usual one', (scene) => {
    const brakes = brakeSceneFor(scene);
    if (!brakes) {
      expect(brakeLink(scene, null)).toBeNull();
      return;
    }
    for (const [car, page] of [[null, 'floating'], ['civic-type-r-fk8', 'floating'], ['porsche-718-cayman-gt4', 'fixed'], ['tesla-model-3-lr-awd', scene === 'pitch' ? 'blended' : 'floating']] as const) {
      const route = parseRoute(brakeLink(scene, car)!.href);
      expect([route.section, ...route.path, route.query.s]).toEqual(['brakes', page, brakes]);
      expect(OPEN_BRAKE_PAGES).toContain(page);
      expect(scenesOfPage(page)).toContain(brakes);
    }
  });

  it.each(LINKED.flatMap((scene) => OPEN_BRAKE_PAGES.map((page) => [scene, page] as const)))('%s on the page %s leads back to its scene of the suspensions', (scene, page) => {
    const car = BRAKE_PAGE_CAR[page];
    const route = parseRoute(suspensionLink(scene, car)!.href);
    const [id, own] = route.path;
    expect(route.section).toBe('suspensions');
    expect(pageShown('suspensions', id!)).toBe(true);
    if (own) expect(pageHasCar('suspensions', id!, own)).toBe(true);
    expect(own).toBe(page === 'fixed' ? car : undefined);
    expect(sceneOf(route.query)).toBe(SUSPENSION_SCENE_OF[scene]);
    expect(scenesOf(pageScenesOf(SUSPENSION_PAGES.find((p) => p.id === id)!))).toContain(SUSPENSION_SCENE_OF[scene]);
  });

  it('say nothing on a scene the suspensions have nothing for', () => {
    for (const scene of ['heat', 'press', 'toString']) expect(suspensionLink(scene, 'bmw-m3-e30'), scene).toBeNull();
  });
});
