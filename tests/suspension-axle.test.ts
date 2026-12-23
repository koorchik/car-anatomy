// Which axle of a car a suspension page shows (src/ui/suspensions/axle.ts, stage X10): a page with both axles of a car
// takes `axle=` from the address, its corner, its title and its scenes follow, and the chips lead from one to the other,
// on the same page or between the two pages that have the car.

import { describe, expect, it } from 'vitest';
import { SUSPENSION_CAR_LINKS } from '../src/data/suspension-links.ts';
import { pageCar, SUSPENSION_PAGES, suspensionPage } from '../src/data/suspensions.ts';
import { formatRoute, parseRoute } from '../src/shell/routes.ts';
import type { RouteTarget } from '../src/shell/router.ts';
import { pageCorner } from '../src/suspension-designer/page-cars.ts';
import { axleActions } from '../src/ui/suspensions/axle.ts';
import { sceneModes, sceneTarget } from '../src/ui/suspensions/page-title.ts';
import { choiceOf, titleOf } from '../src/ui/suspensions/pages.ts';
import { pageScenesOf, SCENES, scenesOf } from '../src/ui/suspensions/scenes.ts';

const CAYMAN = 'porsche-718-cayman-gt4';
const both = SUSPENSION_CAR_LINKS.filter((l) => l.both);
const hashOf = (target: RouteTarget): string => formatRoute({ section: target.section, page: target.page, path: target.path, query: Object.fromEntries(Object.entries(target.query ?? {}).filter((e): e is [string, string] => e[1] !== null)) });

describe('the axle of a suspension page', () => {
  it('has both axles of exactly the cars whose design has the page’s layout at both ends', () => {
    for (const page of SUSPENSION_PAGES) {
      for (const car of page.cars) {
        const { layoutF, layoutR } = car.design;
        // A front that stands in for one the designer cannot build is not the car's own (PageCar.frontStandIn).
        expect(car.link.both ?? false, `${page.id}/${car.link.car}`).toBe(layoutF === page.id && layoutR === page.id && !car.frontStandIn);
      }
    }
    expect(both.map((l) => l.car)).toContain(CAYMAN);
  });

  it.each(both.map((l) => [l.car, l] as const))('%s: shows the front and the rear, each its own corner', (_id, link) => {
    const page = suspensionPage(link.page)!;
    const front = choiceOf([link.page, link.car], { axle: 'front' });
    const rear = choiceOf([link.page, link.car], { axle: 'rear' });
    expect([front.car!.link.end, rear.car!.link.end]).toEqual(['F', 'R']);
    expect(titleOf(front).sub).toContain('Передня підвіска');
    expect(titleOf(rear).sub).toContain('Задня підвіска');
    expect(pageCorner(page, front.car).axle).not.toEqual(pageCorner(page, rear.car).axle);
    // The same address gives the same object: the scenes tell a new choice by it.
    expect(choiceOf([link.page, link.car], { axle: 'front' }).car).toBe(front.car);
    // Without the key, and with a word nobody knows, the page opens as its list says.
    for (const query of [{}, { axle: 'middle' }]) expect(choiceOf([link.page, link.car], query as Record<string, string>).car).toBe(pageCar(page, link.car));
  });

  it('leaves a car with one axle on the page as it is, whatever the address asks', () => {
    for (const link of SUSPENSION_CAR_LINKS.filter((l) => !l.both)) {
      for (const axle of ['front', 'rear']) expect(choiceOf([link.page, link.car], { axle })).toEqual(choiceOf([link.page, link.car]));
    }
    expect(choiceOf(['macpherson'], { axle: 'rear' })).toEqual(choiceOf(['macpherson']));
  });

  it('keeps the axle in every scene’s address', () => {
    const choice = choiceOf(['macpherson', CAYMAN], { axle: 'front' });
    for (const mode of sceneModes(choice, 'bump', true, hashOf)) expect(parseRoute(mode.href).query.axle, mode.key).toBe('front');
    expect(sceneTarget(choice, 'lap', { t: 'semi' }).query).toMatchObject({ s: 'lap', axle: 'front', t: 'semi' });
    // An address that does not say keeps its short form.
    expect(hashOf(sceneTarget(choiceOf(['macpherson', CAYMAN]), 'roll'))).toBe(`#/suspensions/macpherson/${CAYMAN}?s=roll`);
  });
});

describe('«Передня вісь / Задня вісь»', () => {
  const press = (path: string[], query: Record<string, string>, scene: (typeof SCENES)[number], key: string): string => {
    let went = '';
    const actions = axleActions(choiceOf(path, query).car, scene, (target) => (went = hashOf(target)));
    actions.find((a) => a.key === key)!.run();
    return went;
  };

  it('are chips of one row, the axle shown pressed, and lead to the other in the same scene', () => {
    const actions = axleActions(choiceOf(['macpherson', CAYMAN]).car, 'bump', () => undefined);
    expect(actions.map((a) => [a.label, a.pressed, a.chips])).toEqual([['Передня вісь', false, 'Вісь'], ['Задня вісь', true, 'Вісь']]);
    expect(press(['macpherson', CAYMAN], {}, 'bump', 'axle-front')).toBe(`#/suspensions/macpherson/${CAYMAN}?axle=front`);
    expect(press(['macpherson', CAYMAN], { axle: 'front' }, 'travel', 'axle-rear')).toBe(`#/suspensions/macpherson/${CAYMAN}?s=travel&axle=rear`);
  });

  it('go between the two pages of a car whose axles are of two types', () => {
    const civic = 'civic-type-r-fk8';
    expect(press(['macpherson', civic], {}, 'springs', 'axle-rear')).toBe(`#/suspensions/multilink/${civic}?s=springs`);
    expect(press(['multilink', civic], {}, 'bump', 'axle-front')).toBe(`#/suspensions/macpherson/${civic}`);
  });

  it('are absent where there is nothing to choose: a type’s own corner, one axle, a scene of the whole car', () => {
    const none = (path: string[], scene: (typeof SCENES)[number]) => axleActions(choiceOf(path).car, scene, () => undefined);
    expect(none(['macpherson'], 'bump')).toEqual([]);
    expect(none(['double-wishbone', 'mazda-mx5-nd'], 'bump')).toEqual([]);
    for (const scene of ['lap', 'steering', 'tyre', 'handling', 'pitch', 'roll'] as const) expect(none(['macpherson', CAYMAN], scene), scene).toEqual([]);
  });

  it('lead every such car to an address that shows the axle named, in a scene its page has', () => {
    for (const link of SUSPENSION_CAR_LINKS) {
      const choice = choiceOf([link.page, link.car]);
      for (const scene of scenesOf(pageScenesOf(choice.page))) {
        axleActions(choice.car, scene, (target) => {
          const route = parseRoute(hashOf(target));
          const next = choiceOf(route.path, route.query);
          expect(next.car!.link.car).toBe(link.car);
          if (route.query.s) expect(scenesOf(pageScenesOf(next.page))).toContain(route.query.s);
          expect(next.car!.link.end).toBe(expected);
        }).forEach((action) => {
          expected = action.key === 'axle-front' ? 'F' : 'R';
          action.run();
        });
      }
    }
  });
  let expected: 'F' | 'R' = 'F';
});
