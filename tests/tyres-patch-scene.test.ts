// The scene «Patch» of a type's page (src/ui/tyres/patch-scene.ts): what the sliders do to the print and to the curves,
// the ghost of the factory tyre, the sweep of the load, and the wheel as the 3D draws it, without WebGL.

import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { OPEN_TYRE_PAGES, TYRE_PAGES } from '../src/data/tyres.ts';
import { degToRad, Degrees, Metres, Millimetres, Newtons, Radians, Seconds } from '../src/shared/units.ts';
import { areaOf, printEdges } from '../src/tyres/patch.ts';
import { TYRE_IDS } from '../src/vehicle/vehicle.ts';
import { asMade, factoryPrint, forceCamber, loadCurves, loadCurvesKey, measuredTo, patchShares, readPatch, SWEPT_LOADS } from '../src/ui/tyres/patch-reading.ts';
import { patchStateOf } from '../src/ui/tyres/patch-state.ts';
import { allowed, COMPARE_CARS, type CompareState } from '../src/ui/tyres/state.ts';
import { LOAD } from '../src/ui/tyres/state-code.ts';

const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });

const { PatchModel } = await import('../src/scene/tyres/patch-model.ts');
const { TREAD_PATTERNS } = await import('../src/scene/tyres/tread-pattern.ts');
const { flattened, flattenUniforms, setFlatten } = await import('../src/scene/tyres/flatten.ts');
const { drawCalls } = await import('../src/scene/car/detail.ts');
const { sweptLoad } = await import('../src/ui/tyres/patch-scene.ts');
const { TYPE_SCENES } = await import('../src/ui/tyres/type-scenes.ts');

const STREET = patchStateOf('street', {});
const set = (change: Partial<CompareState>, state = STREET): CompareState => allowed({ ...state, ...change });
const mmOf = Millimetres;

describe('the print', () => {
  it('keeps its area whatever the width: a wider one is shorter', () => {
    const own = readPatch(STREET).print;
    for (const car of COMPARE_CARS) {
      const base = set({ car: car.id });
      const area = areaOf(readPatch(base).print);
      let before: ReturnType<typeof readPatch>['print'] | null = null;
      for (let mm = -40; mm <= 40; mm += 10) {
        const { print } = readPatch(set({ front: mmOf(mm) }, base));
        expect(areaOf(print) / area, `${car.id} ${mm}`).toBeCloseTo(1, 9);
        if (before && print.width > before.width) expect(print.length).toBeLessThan(before.length);
        before = print;
      }
    }
    // The three widths of the plan's check on the 718 GT4: 205 and 245 mm in front, 295 mm behind.
    const narrow = readPatch(set({ front: mmOf(-40) }));
    expect(narrow.size.widthMm).toBe(205);
    expect([narrow.print.length > own.length, narrow.print.width < own.width]).toEqual([true, true]);
    expect(readPatch(set({ axle: 1 })).size.widthMm).toBe(295);
  });

  it('is the ghost itself at the factory size, and the ghost never follows the sliders', () => {
    for (const type of OPEN_TYRE_PAGES) {
      for (const axle of [0, 1] as const) {
        const state = set({ axle }, patchStateOf(type, {}));
        for (const load of [2000, 4000, 8000].map(Newtons)) expect(readPatch(state, load).print, `${type} ${axle}`).toEqual(factoryPrint(state, load));
      }
    }
    const changed = set({ front: mmOf(-40), pressure: 0.5 as CompareState['pressure'], camber: Degrees(-5), tread: mmOf(2) });
    expect(factoryPrint(changed)).toEqual(factoryPrint(STREET));
    expect(readPatch(changed).print).not.toEqual(factoryPrint(changed));
    expect(readPatch(asMade(changed)).print).toEqual(factoryPrint(changed));
  });

  it('grows with the load and shrinks with the pressure', () => {
    const lengths = SWEPT_LOADS.map((load) => readPatch(STREET, load).print.length);
    lengths.slice(1).forEach((length, i) => expect(length).toBeGreaterThan(lengths[i]!));
    const [soft, hard] = [-0.6, 0.6].map((bar) => areaOf(readPatch(set({ pressure: bar as CompareState['pressure'] })).print));
    expect(soft).toBeGreaterThan(areaOf(readPatch(STREET).print));
    expect(hard).toBeLessThan(areaOf(readPatch(STREET).print));
  });

  it('leans into a trapezoid of the same area, longer on the edge the wheel leans on', () => {
    const { print } = readPatch(STREET);
    for (const degrees of [-5, -2, 2, 5]) {
      const { inner, outer } = readPatch(set({ camber: Degrees(degrees) })).edges;
      expect((inner + outer) / 2).toBeCloseTo(print.length, 9);
      expect(Math.sign(outer - inner), String(degrees)).toBe(Math.sign(degrees));
    }
    expect(readPatch(STREET).edges).toEqual({ inner: print.length, outer: print.length });
  });
});

describe('the controls', () => {
  const told = (state: CompareState) => {
    const { print, edges, contact, across, along, moment, friction, temperature } = readPatch(state);
    return { print, edges, contact, across, along, moment, friction, temperature };
  };

  it.each<[string, Partial<CompareState>]>([
    ['load', { load: Newtons(5000) }],
    ['width in front', { front: mmOf(10) }],
    ['pressure', { pressure: 0.2 as CompareState['pressure'] }],
    ['camber', { camber: Degrees(1) }],
    ['slip angle', { slip: Degrees(6) }],
    ['slip along', { along: 5 }],
    ['temperature', { temperature: 40 as CompareState['temperature'] }],
    ['tread', { tread: mmOf(3) }],
    ['axle', { axle: 1 }],
    ['car', { car: COMPARE_CARS.find((car) => car.id !== STREET.car)!.id }],
  ])('%s moves the patch or a curve', (_name, change) => {
    expect(told(set(change))).not.toEqual(told(STREET));
  });

  it('width behind and the profile move it too, where they are the wheel shown or change the size', () => {
    const rear = set({ axle: 1 });
    expect(told(set({ rear: mmOf(10) }, rear)).print).not.toEqual(told(rear).print);
    // The other axle's width leaves this wheel alone, so the page hides that slider.
    expect(told(set({ rear: mmOf(10) }))).toEqual(told(STREET));
    const steps = [-1, 1].map((profile) => set({ profile })).filter((state) => state.profile !== 0);
    for (const state of steps) expect(told(state)).not.toEqual(told(STREET));
  });

  it('tells what sticks and what slides so that the two make a hundred', () => {
    const shares = (adhesion: number) => patchShares({ contact: { ...readPatch(STREET).contact, adhesion } });
    expect(shares(0.004)).toEqual(shares(0));
    expect(shares(0.996)).toEqual({ stick: 100, slide: 0 });
    // Rounded apart, both halves would go up.
    expect(shares(0.595)).toEqual({ stick: 60, slide: 40 });
    expect(shares(0.594)).toEqual({ stick: 59, slide: 41 });
  });

  it('holds the forces at the camber the curves are good for while the picture leans on', () => {
    const [at, past] = [set({ camber: Degrees(3.5) }), set({ camber: Degrees(5) })].map((state) => readPatch(state));
    expect(forceCamber(Degrees(5))).toBe(3.5);
    expect(past!.across).toBe(at!.across);
    expect(past!.edges.outer).toBeGreaterThan(at!.edges.outer);
  });
});

describe('«Load it»', () => {
  it('goes from 2 to 8 kN without a step back, waits, and returns to the visitor’s load', () => {
    const own = Newtons(4300);
    const loads = Array.from({ length: 41 }, (_, i) => sweptLoad(Seconds(i / 10), own));
    expect([loads[0], loads.at(-1)]).toEqual([LOAD.min, LOAD.max]);
    loads.slice(1).forEach((load, i) => expect(load).toBeGreaterThan(loads[i]!));
    expect(sweptLoad(Seconds(4.9), own)).toBe(LOAD.max);
    expect(sweptLoad(Seconds(6), own)).toBeCloseTo(own, 6);
  });

  it('works its curves out again only for a tyre that changed: every control but the load and the slips', () => {
    const key = loadCurvesKey(STREET);
    for (const change of [{ load: Newtons(5000) }, { slip: Degrees(6) }, { along: 5 }]) {
      expect(loadCurvesKey(set(change))).toBe(key);
      expect(loadCurves(set(change))).toEqual(loadCurves(STREET));
    }
    const moves: Array<Partial<CompareState>> = [
      { front: mmOf(10) }, { rear: mmOf(10) }, { pressure: 0.2 as CompareState['pressure'] }, { camber: Degrees(1) },
      { temperature: 40 as CompareState['temperature'] }, { tread: mmOf(3) }, { axle: 1 }, { car: COMPARE_CARS.find((car) => car.id !== STREET.car)!.id },
    ];
    for (const change of moves) expect(loadCurvesKey(set(change)), JSON.stringify(change)).not.toBe(key);
    expect(loadCurvesKey(patchStateOf('semi', {}))).not.toBe(key);
    // Not every width takes another profile, so the step is written past the panel's bounds.
    expect(loadCurvesKey({ ...STREET, profile: 1 })).not.toBe(key);
  });

  it('quotes a friction that is the force it holds over the load, at every moment', () => {
    for (const load of SWEPT_LOADS) {
      const { holds, friction } = readPatch(STREET, load);
      expect(holds / load).toBeCloseTo(friction, 12);
    }
  });

  it.each(OPEN_TYRE_PAGES)('%s holds more force and less of its load all the way', (type) => {
    for (const car of COMPARE_CARS) {
      const state = set({ car: car.id }, patchStateOf(type, {}));
      const { holds, friction } = loadCurves(state);
      const end = measuredTo(readPatch(state));
      for (let i = 1; i < SWEPT_LOADS.length; i++) {
        expect(holds[i], `${car.id} ${SWEPT_LOADS[i]}`).toBeGreaterThan(holds[i - 1]!);
        // Past the end of its set's range the model holds the friction where it was, and the page dots the curve; the
        // search for the peak steps by 0.05°, which leaves a trace in the seventh digit.
        if (SWEPT_LOADS[i]! <= end) expect(friction[i], `${car.id} ${SWEPT_LOADS[i]}`).toBeLessThan(friction[i - 1]!);
        else expect(friction[i]! - friction[i - 1]!, `${car.id} ${SWEPT_LOADS[i]}`).toBeLessThan(1e-5);
      }
    }
  });
});

describe('the wheel in 3D', () => {
  const frameOf = (state: CompareState) => ({ ...readPatch(state), slip: degToRad(state.slip), camber: degToRad(state.camber), ghost: factoryPrint(state) });
  const make = (state: CompareState) => {
    const { type, size, depth } = readPatch(state);
    const model = new PatchModel({ type, size, depth, carcass: 'radial' });
    model.update(frameOf(state));
    return model;
  };

  it.each(TYRE_IDS)('%s has finite bounds and stays under 60 draw calls in every view', (type) => {
    const model = make(set({ camber: Degrees(-5), load: Newtons(8000) }, patchStateOf(type, {})));
    for (const view of ['solid', 'xray', 'mechanism'] as const) {
      model.setView(view);
      model.setExplode(view === 'xray' ? 1 : 0);
      const box = new THREE.Box3().setFromObject(model.group);
      for (const v of [...box.min.toArray(), ...box.max.toArray()]) expect(Number.isFinite(v), view).toBe(true);
      expect(drawCalls(model.group), view).toBeLessThan(60);
    }
    model.dispose();
  });

  it('frames every tyre alike, so a longer print looks longer', () => {
    const frame = (state: CompareState): THREE.Box3 => {
      const model = make(state);
      const outside = model.group.children.filter((o) => o.userData.noFit);
      for (const o of outside) model.group.remove(o);
      return new THREE.Box3().setFromObject(model.group);
    };
    expect(frame(set({ front: mmOf(-40) }))).toEqual(frame(set({ axle: 1, load: Newtons(8000) })));
  });

  it('takes another tyre without leaving the last one behind', () => {
    const model = make(STREET);
    const count = (): number => {
      let n = 0;
      model.group.traverse(() => n++);
      return n;
    };
    const before = count();
    for (const type of ['slick', 'studded', 'street'] as const) {
      const state = patchStateOf(type, {});
      const { size, depth } = readPatch(state);
      model.setLook({ type, size, depth, carcass: 'radial' });
      model.update(frameOf(state));
    }
    expect(count()).toBe(before);
  });

  it('has a tread for every type: the slick alone without a groove', () => {
    for (const type of TYRE_IDS) {
      const { ribs } = TREAD_PATTERNS[type];
      expect(ribs.length === 1 && ribs[0]!.gap === 0, type).toBe(type === 'slick');
    }
  });

  it('lies flat on the road over the print and nowhere under it', () => {
    const { print, edges, size } = readPatch(STREET);
    const u = flattenUniforms();
    const radius = 3.4;
    const loaded = radius - print.sag / 100;
    setFlatten(u, Radians(0), loaded, radius, print, edges);
    const out = new THREE.Vector3();
    const half = print.length / 200;
    for (const x of [-0.8, 0, 0.8].map((share) => (share * print.width) / 200)) {
      // Round the foot of the tyre, in the hub's frame.
      for (let a = -40; a <= 40; a += 2) {
        const at = (a * Math.PI) / 180;
        flattened(u, new THREE.Vector3(x, -radius * Math.cos(at), radius * Math.sin(at)), 0, out);
        const height = out.y;
        expect(height, `${x} ${a}`).toBeGreaterThan(-1e-6);
        if (Math.abs(radius * Math.sin(at)) < 0.9 * half) expect(height, `${x} ${a}`).toBeLessThan(0.02);
      }
    }
    expect(size.widthMm).toBe(245);
  });
});

describe('the pages', () => {
  it('list only scenes that are built, the first one first', () => {
    const built = TYPE_SCENES.map((scene) => scene.id);
    for (const page of TYRE_PAGES) {
      expect(page.scenes.length).toBeGreaterThan(0);
      for (const scene of page.scenes) expect(built).toContain(scene);
    }
  });

  it('show a dry road whatever road the link was made on', () => {
    expect(patchStateOf('semi', { g: 'ice', t: 'winter' })).toMatchObject({ types: ['semi'], surface: 'dry' });
    const { print } = readPatch(patchStateOf('semi', { g: 'ice' }));
    expect(printEdges(print, Metres(0.33), Radians(0))).toEqual({ inner: print.length, outer: print.length });
  });
});
