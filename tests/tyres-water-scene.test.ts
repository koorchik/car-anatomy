// The scene «Water» of a type's page (src/ui/tyres/water-scene.ts): what is left of the print on the road, where the car
// goes with it, the run past the speed of floating, the address, and the wheel with its water as the 3D draws them,
// without WebGL.

import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { TYRE_PAGES } from '../src/data/tyres.ts';
import { kmhToMps, KmPerH, Metres, Millimetres, mpsToKmh, SceneUnits, type MetresPerS, type Seconds } from '../src/shared/units.ts';
import { TYRE_IDS } from '../src/vehicle/vehicle.ts';
import { allowed, COMPARE_CARS, type CompareState } from '../src/ui/tyres/state.ts';
import { PRESSURE, ROLLS, WATER } from '../src/ui/tyres/state-code.ts';
import { asNew, asWorn, CHART_SPEEDS, CHART_TESTS, dryCurve, placeOnWay, readWater, RUN, RUN_S, runEnds, runSpeed, WATER_OPENS, waterQueryOf, waterStateOf, WAY, wayOf } from '../src/ui/tyres/water-reading.ts';
import { missedCase } from '../src/ui/tyres/water-markup.ts';
import { carryFleck, dryTo, heapAt, newShape, pressedAt, roomAt, waterAt, type WaterShape } from '../src/scene/tyres/water-surface.ts';

const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });

const { WaterModel } = await import('../src/scene/tyres/water-model.ts');
const { flattened, flattenUniforms, setFlatten } = await import('../src/scene/tyres/flatten.ts');
const { drawCalls } = await import('../src/scene/car/detail.ts');

const TOURING = waterStateOf('touring', {});
const set = (change: Partial<CompareState>, state = TOURING): CompareState => allowed({ ...state, ...change });
const at = (kmh: number): MetresPerS => kmhToMps(KmPerH(kmh));
const range = (min: number, max: number, step: number): number[] => Array.from({ length: Math.round((max - min) / step) + 1 }, (_, i) => Number((min + i * step).toFixed(1)));
const falls = (values: readonly number[], why: string): void => {
  values.slice(1).forEach((v, i) => expect(v, `${why} ${i + 1}`).toBeLessThanOrEqual(values[i]!));
  expect(values.at(-1), why).toBeLessThan(values[0]!);
};
const dry = (state: CompareState, kmh = 60): number => readWater(state, at(kmh)).dry;

describe('the dry share of the print', () => {
  it.each(TYRE_IDS)('%s: falls with the speed, the water and the width, and is gone from the speed of floating on', (type) => {
    const state = waterStateOf(type, {});
    const { floats } = readWater(state);
    const share = CHART_SPEEDS.map((kmh) => dry(state, kmh));
    falls(share, 'speed');
    expect(share).toEqual(dryCurve(floats));
    expect(share[0]).toBe(1);
    expect(readWater(state, floats).dry).toBe(0);
    expect(readWater(state, (0.98 * floats) as MetresPerS).dry).toBeGreaterThan(0);
    falls(range(WATER.min, WATER.max, WATER.step).map((water) => dry(set({ water: Millimetres(water) }, state), 50)), 'water');
    // In deep water a slick floats at the least the law allows whatever its width (atLeast), so the width shows in less of it.
    falls(range(-40, 40, 10).map((front) => dry(set({ front: Millimetres(front), water: Millimetres(2) }, state), 50)), 'width');
  });

  it('comes back with pressure and with tread: both put the floating off', () => {
    const pressures = range(PRESSURE.min, PRESSURE.max, PRESSURE.step).map((pressure) => readWater(set({ pressure: pressure as CompareState['pressure'] })));
    for (const [i, next] of pressures.slice(1).entries()) {
      expect(next.floats).toBeGreaterThan(pressures[i]!.floats);
      expect(next.dry).toBeGreaterThan(pressures[i]!.dry);
      // Horne's rule: as the square root of the pressure.
      expect(next.floats / pressures[0]!.floats).toBeCloseTo(Math.sqrt(next.pressure / pressures[0]!.pressure), 9);
    }
    const [worn, fresh] = [readWater(asWorn(TOURING)), readWater(asNew(set({ tread: Millimetres(3) })))];
    expect(worn.depth).toBe(1.6);
    expect(worn.floats).toBeLessThan(fresh.floats);
    expect(worn.dry).toBeLessThan(fresh.dry);
    expect(fresh.floats).toBe(readWater(TOURING).floats);
  });

  it('says where the law stands at its least and the water and the width no longer count', () => {
    const slick = set({ water: Millimetres(10), front: Millimetres(40) }, waterStateOf('slick', {}));
    expect(readWater(slick).atLeast).toBe(true);
    expect(readWater(set({ front: Millimetres(30) }, slick)).floats).toBe(readWater(slick).floats);
    expect(readWater(set({ water: Millimetres(2) }, slick)).atLeast).toBe(false);
    expect(readWater(TOURING).atLeast).toBe(false);
  });

  it('leaves the friction of the film where the grooves still take the water, and none on a floating tyre', () => {
    const { friction, onFilm } = readWater(set({ water: Millimetres(0) }), at(80));
    expect(friction).toBe(onFilm);
    const { floats } = readWater(TOURING);
    expect(readWater(TOURING, floats).friction).toBe(0);
  });

  it('shows on the chart only what a person has read in its source, with the depth it was measured at', () => {
    expect(CHART_TESTS.map(({ test }) => test.id)).toEqual(['tcs26-aquaplaning']);
    expect(CHART_TESTS[0]).toMatchObject({ water: 8, kmh: [80, 86] });
    // The cases the page tells the visitor it misses, one either way.
    const { measured, model } = missedCase();
    expect(model - measured).toBeGreaterThan(5);
    expect(model - measured).toBeLessThan(15);
  });
});

describe('the car from above', () => {
  it('goes straight on from the speed of floating, and round the bend well below it', () => {
    for (const { id: car } of COMPARE_CARS) {
      const state = set({ car });
      const { floats } = readWater(state);
      for (const v of [floats, (1.3 * floats) as MetresPerS]) {
        const way = wayOf(readWater(state, v));
        expect(way.outcome, car).toBe('straight');
        for (const s of [0, WAY.lead, WAY.length]) expect(placeOnWay(way.radius, s, { x: 0, y: 0, heading: 0 })).toEqual({ x: s, y: 0, heading: 0 });
      }
      expect(wayOf(readWater(state, at(40))), car).toEqual({ radius: WAY.radius, outcome: 'holds' });
      const limp = wayOf(readWater(state, (0.99 * floats) as MetresPerS));
      expect(limp.outcome, car).toBe('wide');
      const [bend, run] = [WAY.radius, limp.radius].map((radius) => placeOnWay(radius, WAY.length, { x: 0, y: 0, heading: 0 }).y);
      expect(run).toBeLessThan(bend!);
      expect(run).toBeGreaterThan(0);
    }
  });

  it('keeps its path in one piece where the straight becomes the arc', () => {
    const [a, b] = [-0.01, 0.01].map((off) => placeOnWay(WAY.radius, WAY.lead + off, { x: 0, y: 0, heading: 0 }));
    expect(Math.hypot(b!.x - a!.x, b!.y - a!.y)).toBeCloseTo(0.02, 5);
    expect(placeOnWay(Metres(50), WAY.lead + 50 * Math.PI, { x: 0, y: 0, heading: 0 }).y).toBeCloseTo(100, 6);
  });
});

describe('the run', () => {
  it('climbs from 40 km/h past the speed of floating without a step back, and returns', () => {
    for (const type of TYRE_IDS) {
      const { floats } = readWater(waterStateOf(type, {}));
      const own = KmPerH(55);
      const speeds = range(0, RUN.up, 0.1).map((s) => runSpeed(s as Seconds, floats, own));
      expect(speeds[0]).toBe(RUN.from);
      speeds.slice(1).forEach((v, i) => expect(v).toBeGreaterThan(speeds[i]!));
      expect(speeds.at(-1), type).toBe(runEnds(floats));
      expect(kmhToMps(runEnds(floats)), type).toBeGreaterThan(floats);
      expect(runSpeed(RUN_S, floats, own)).toBeCloseTo(own, 9);
    }
    // With no puddle there is nothing to float on: the run goes as far as the slider.
    expect(runEnds(Infinity as MetresPerS)).toBe(ROLLS.max);
  });
});

describe('the controls and the address', () => {
  it.each<[string, Partial<CompareState>]>([
    ['speed', { rolls: KmPerH(70) }], ['water', { water: Millimetres(4) }], ['tread', { tread: Millimetres(3) }], ['width', { front: Millimetres(-20) }],
    ['pressure', { pressure: 0.3 as CompareState['pressure'] }], ['temperature', { temperature: 5 as CompareState['temperature'] }], ['car', { car: COMPARE_CARS.find((car) => car.id !== TOURING.car)!.id }],
  ])('%s moves what the scene shows', (_name, change) => {
    // What the model makes of the setting, not the setting itself, which a reading repeats.
    const outcome = ({ dry: share, floats, friction }: ReturnType<typeof readWater>) => ({ share, floats, friction });
    expect(outcome(readWater(set(change)))).not.toEqual(outcome(readWater(TOURING)));
  });

  it('opens on the water of the tests under a front wheel, and carries back every setting but those', () => {
    expect(TOURING).toMatchObject({ ...WATER_OPENS, types: ['touring'], surface: 'wet', axle: 0, water: 8 });
    expect(waterQueryOf(TOURING).y).toBeUndefined();
    expect(waterStateOf('winter', { g: 'ice', t: 'semi' })).toMatchObject({ types: ['winter'], surface: 'wet' });
    // No water at all is a setting of its own here, and stays one in the link.
    for (const change of [{ water: Millimetres(0) }, { rolls: KmPerH(0) }, { rolls: KmPerH(133), water: Millimetres(2.5), tread: Millimetres(2.4) }]) {
      const state = set(change);
      const { c, y } = waterQueryOf(state);
      expect(waterStateOf('touring', { ...(c && { c }), ...(y && { y }) })).toEqual(state);
    }
  });

  it('stands on the page of every type', () => {
    for (const { id, scenes } of TYRE_PAGES) expect(scenes, id).toContain('water');
  });
});

describe('the surface of the water', () => {
  const shape = (change: Partial<WaterShape> = {}): WaterShape => ({ ...newShape(), film: 0.08, half: 1, front: 0.6, dry: 0.5, radius: 3.3, tread: 0.08, grooves: [{ from: -0.1, to: 0.1 }], ...change });

  it('reaches under the front of the print as far as the model says, and no further', () => {
    for (const share of [1, 0.7, 0.3, 0]) {
      const s = shape({ dry: share });
      const edge = dryTo(s);
      expect((edge + s.front) / (2 * s.front)).toBeCloseTo(share, 12);
      for (let z = -s.front; z <= s.front; z += 0.01) {
        const water = waterAt(s, 0.5, z);
        if (z <= edge) expect(water, `${share} ${z}`).toBeCloseTo(0, 9);
        else expect(water, `${share} ${z}`).toBeGreaterThan(0);
        // The groove keeps its water even where the rib beside it stands on the road.
        expect(waterAt(s, 0, z)).toBeGreaterThan(0);
      }
    }
  });

  it('never stands above the rubber over it, and carries it only where it touches', () => {
    for (const share of [1, 0.4, 0]) {
      const s = shape({ dry: share });
      for (let x = -2; x <= 2; x += 0.13) for (let z = -3; z <= 3; z += 0.07) {
        expect(waterAt(s, x, z)).toBeLessThanOrEqual(roomAt(s, x, z));
        const pressed = pressedAt(s, x, z);
        expect(pressed >= 0 && pressed <= 1).toBe(true);
        // Behind the print and over its dry part nothing carries the tyre.
        if (z < dryTo(s)) expect(pressed).toBe(0);
        if (pressed === 1) expect(waterAt(s, x, z)).toBe(roomAt(s, x, z));
      }
    }
  });

  it('heaps up higher ahead of the wheel the more of it the water carries', () => {
    const heaps = [1, 0.8, 0.5, 0.2, 0].map((share) => heapAt(shape({ dry: share }), 0, 0.65));
    heaps.slice(1).forEach((heap, i) => expect(heap).toBeGreaterThan(heaps[i]!));
    expect(heapAt(shape(), 3, 4)).toBeCloseTo(0.08, 3);
  });

  it('sends the foam into a groove while the print stands, aside at its edge, and straight on under a floating tyre', () => {
    const carried = (of: WaterShape, x: number, z: number) => {
      const fleck = { x, z };
      carryFleck(of, fleck);
      expect(fleck.z).toBe(z);
      return fleck.x;
    };
    const s = shape({ dry: 1 });
    expect(carried(s, 0.3, 3)).toBe(0.3);
    expect(Math.abs(carried(s, 0.3, 0))).toBeLessThan(0.1);
    expect(carried(s, 0.95, 0)).toBeGreaterThan(s.half);
    expect(carried(shape({ dry: 0 }), 0.3, 0)).toBe(0.3);
  });
});

describe('the wheel in 3D', () => {
  const frameOf = (state: CompareState, kmh = 60, rolled = 0) => {
    const { print, dry: share, water } = readWater(state, at(kmh));
    return { print, dry: share, water, thrown: 1, rolled: SceneUnits(rolled) };
  };
  const make = (state: CompareState, kmh = 60) => {
    const { type, size, depth } = readWater(state);
    const model = new WaterModel({ type, size, depth });
    model.update(frameOf(state, kmh));
    return model;
  };

  it.each(TYRE_IDS)('%s has finite bounds and stays within 80 draw calls in every view, still and afloat', (type) => {
    const state = waterStateOf(type, {});
    const model = make(state);
    for (const view of ['solid', 'xray', 'mechanism'] as const) {
      for (const kmh of [0, 60, 160]) {
        model.setView(view);
        model.setExplode(view === 'xray' ? 1 : 0);
        model.update(frameOf(state, kmh, 137));
        model.group.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(model.group);
        for (const v of [...box.min.toArray(), ...box.max.toArray()]) expect(Number.isFinite(v), view).toBe(true);
        expect(drawCalls(model.group), view).toBeLessThanOrEqual(80);
      }
    }
    model.dispose();
  });

  it('writes no height or colour that is not a number, in any water', () => {
    const model = make(TOURING);
    for (const water of [0, 0.5, 8, 10]) {
      for (const kmh of [0, 40, 90, 160]) {
        model.update(frameOf(set({ water: Millimetres(water) }), kmh, 12.3));
        model.group.traverse((o) => {
          const { geometry } = o as THREE.Mesh;
          if (geometry) for (const name of ['position', 'color', 'normal']) for (const v of geometry.getAttribute(name)?.array ?? []) if (!Number.isFinite(v)) throw new Error(`${name} at ${water} mm, ${kmh} km/h`);
          if (o instanceof THREE.InstancedMesh) for (const v of o.instanceMatrix.array) if (!Number.isFinite(v)) throw new Error(`an instance at ${water} mm, ${kmh} km/h`);
        });
      }
    }
  });

  it('takes another tyre without leaving the last one behind', () => {
    const model = make(TOURING);
    const count = (): number => {
      let n = 0;
      model.group.traverse(() => n++);
      return n;
    };
    const before = count();
    for (const type of ['slick', 'studded', 'touring'] as const) {
      const state = waterStateOf(type, {});
      const { size, depth } = readWater(state);
      model.setLook({ type, size, depth });
      model.update(frameOf(state));
    }
    expect(count()).toBe(before);
  });

  it('lies on the road over the dry part and rides up ahead of it, whatever the turn of the wheel', () => {
    const { print } = readWater(TOURING);
    const radius = 3.4;
    const loaded = Metres((radius - print.sag / 100) as number) as unknown as SceneUnits;
    const front = print.length / 200;
    for (const share of [1, 0.5, 0]) {
      const u = flattenUniforms();
      setFlatten(u, 0 as Parameters<typeof setFlatten>[1], loaded, radius as SceneUnits, print, { inner: print.length, outer: print.length });
      const from = front * (2 * share - 1);
      u.uLift.value.set(share < 1 ? 0.04 : 0, from, Math.max(1e-3, front - from));
      const out = new THREE.Vector3();
      const foot = (z: number): number => flattened(u, new THREE.Vector3(0, -Math.sqrt(radius * radius - z * z), z), 0, out).y;
      expect(foot(front * 0.95)).toBeCloseTo(share < 1 ? 0.04 * ((0.95 * front - from) / (front - from)) : 0, 2);
      if (share > 0) expect(foot(-front * 0.9)).toBeCloseTo(0, 2);
    }
  });
});

it('floats a new summer tyre in the tests’ water at about the speed they measured', () => {
  // 235/55 R17 in the test, 245/35 R20 on the car the page opens with.
  const { floats } = readWater(TOURING);
  expect(mpsToKmh(floats)).toBeGreaterThan(74);
  expect(mpsToKmh(floats)).toBeLessThan(92);
});
