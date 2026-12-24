// The ways to the laps against the clock and back (src/ui/tyres/attack-target.ts, attack-pages.ts): every link opens the
// car it names, on the tyres and at the metre of the page it stands on.

import { describe, expect, it } from 'vitest';
import { CAR_LIST, CARS } from '../src/data/cars.ts';
import { SUMP_CARS } from '../src/data/sump-cars.ts';
import { backToCar } from '../src/shell/menu-model.ts';
import { formatRoute, parseRoute } from '../src/shell/routes.ts';
import { Router } from '../src/shell/router.ts';
import { Metres } from '../src/shared/units.ts';
import { hasCarLap } from '../src/ui/car/lap-cars.ts';
import { factsOf } from '../src/ui/tyres/attack-job.ts';
import { attackTypeHref, carLapHref, oilHref } from '../src/ui/tyres/attack-pages.ts';
import { ATTACK_CARS, stateOf } from '../src/ui/tyres/attack-state.ts';
import { attackTarget, hasAttack } from '../src/ui/tyres/attack-target.ts';
import { attackHref } from '../src/ui/tyres/pages.ts';
import { typeArticleHtml } from '../src/ui/tyres/type-article.ts';
import { TRACK_TYRE_IDS, TYRE_GROUPS } from '../src/vehicle/vehicle.ts';

const routerAt = (hash: string): Router => new Router(() => ({ location: { hash, pathname: '/', search: '', origin: '' }, history: { replaceState: () => undefined } }) as unknown as Window);
const opened = (hash: string) => {
  const route = parseRoute(hash);
  expect(route).toMatchObject({ section: 'tyres', page: 'attack' });
  return { route, state: stateOf(route.query) };
};

describe('the ways to the laps against the clock', () => {
  it('lead from the lap of every car of the overview to that car on its own tyres, and back to it', () => {
    const cars = CAR_LIST.filter(({ id }) => hasCarLap(id));
    expect(cars.length).toBeGreaterThan(3);
    for (const car of cars) {
      const target = attackTarget(car.id, car.tyre.id, Metres(640.2))!;
      const { route, state } = opened(routerAt(`#/car/${car.id}?m=lap`).href({ ...target, query: { ...target.query, car: car.id } }));
      expect(state).toMatchObject({ car: car.id, tyre: car.tyre.id });
      expect(route.query.ls).toBe('640');
      expect(parseRoute(backToCar(route)!)).toMatchObject({ section: 'car', page: 'overview', path: [car.id] });
      // Ghosts of the other types of a lap come along.
      expect(state.ghosts).toEqual(TRACK_TYRE_IDS.filter((id) => id !== car.tyre.id));
    }
  });

  it('lead from the suspensions’ lap scene to its car on its tyres, and keep the car the visitor came from', () => {
    for (const { car } of SUMP_CARS) {
      for (const tyre of TRACK_TYRE_IDS) {
        const target = attackTarget(car, tyre, Metres(12));
        expect(!!target, car).toBe(hasAttack(car));
        if (!target) continue;
        const { route, state } = opened(routerAt('#/suspensions/macpherson?s=lap&car=porsche-718-cayman-gt4').href(target));
        expect(state).toMatchObject({ car, tyre });
        expect(route.query.car).toBe('porsche-718-cayman-gt4');
      }
    }
  });

  it('lead from the article of every track type and from the car builder', () => {
    for (const type of TYRE_GROUPS.track) expect(opened(attackTypeHref(type)).state).toMatchObject({ car: ATTACK_CARS[0]!.id, tyre: type });
    // The page of a track type names its own car; a car that does not lap gives way to the first.
    for (const type of TYRE_GROUPS.track) {
      expect(typeArticleHtml(type)).toContain('id="typ-attack"');
      expect(opened(attackTypeHref(type, 'civic-type-r-fk8')).state).toMatchObject({ car: 'civic-type-r-fk8', tyre: type });
      expect(attackTypeHref(type, 'luaz-969m')).toBe(attackTypeHref(type));
    }
    for (const type of [...TYRE_GROUPS.road, ...TYRE_GROUPS.winter]) expect(typeArticleHtml(type)).not.toContain('typ-attack');
    expect(opened(attackHref('slick', 'civic-type-r-fk8')!).state).toMatchObject({ car: 'civic-type-r-fk8', tyre: 'slick', ghosts: [] });
  });

  it('are not there for a car that does not lap here', () => {
    for (const id of [undefined, 'nobody', 'constructor', 'luaz-969m', 'toyota-prius-xw30']) expect(attackTarget(id, 'street')).toBeNull();
  });
});

describe('the ways from the laps against the clock', () => {
  it('are offered only to pages that have the car, and open it there', () => {
    for (const car of ATTACK_CARS) {
      const facts = factsOf(car.id);
      expect(facts.carLap, car.id).toBe(hasCarLap(car.id));
      expect(facts.oilPage, car.id).toBe(SUMP_CARS.some((one) => one.car === car.id));
      if (facts.carLap) expect(parseRoute(carLapHref(car, Metres(100)))).toMatchObject({ page: 'overview', path: [car.id], query: { m: 'lap', ls: '100' } });
      if (facts.oilPage) expect(SUMP_CARS.find((one) => one.engineId === parseRoute(oilHref(car, Metres(100), 'semi')).path.join('/'))!.car).toBe(car.id);
    }
    expect(factsOf('porsche-718-cayman-gt4')).toEqual({ ownGearbox: true, carLap: true, oilPage: true });
    expect(CARS['porsche-718-cayman-gt4']).toBe(ATTACK_CARS[0]);
    expect(formatRoute(parseRoute(routerAt('#/tyres/attack?car=civic-type-r-fk8').link('#/sump')))).toContain('car=civic-type-r-fk8');
  });
});
