// The wheel of the scene «Patch» as the 3D draws it, without WebGL: the sidewall code builds a wheel of exactly the size it
// describes, the cut shows every layer with its card, a bias carcass loses its belt, and the scene's numbers follow its
// sliders. The suspensions' scene «Tyre» had these checks until it moved to the tyres (stage T3b); with it came the way
// in from a corner's Setup panel, which has to open that corner's own tyre.

import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { partIn } from '../src/scene/parts-registry.ts';
import { Degrees, Inches, Metres, Millimetres, Newtons, NewtonsPerMetre, Radians, SlipRatio } from '../src/shared/units.ts';

const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });

const { TyreModel } = await import('../src/scene/suspension/tyre-model.ts');
const { TYRE_PARTS } = await import('../src/scene/suspension/tyre-parts.ts');
const { decodeSidewall } = await import('../src/vehicle/tyre-sidewall.ts');
const { contactPatch } = await import('../src/vehicle/tyre-patch.ts');
const { tyreAt } = await import('../src/vehicle/tyre.ts');
const { SUSPENSION_PAGES } = await import('../src/data/suspensions.ts');
const { parseRoute } = await import('../src/shell/routes.ts');
const { factorySetup, SETUP_RANGES } = await import('../src/suspension/setup.ts');
const { pageCorner } = await import('../src/suspension-designer/page-cars.ts');
const { readPatch } = await import('../src/ui/tyres/patch-reading.ts');
const { patchStateOf } = await import('../src/ui/tyres/patch-state.ts');
const { nearestWheel, wheelLink } = await import('../src/ui/tyres/wheel-link.ts');
const { allowed, COMPARE_CARS } = await import('../src/ui/tyres/state.ts');
const { PRESSURE } = await import('../src/ui/tyres/state-code.ts');
const { BarGauge } = await import('../src/shared/units.ts');
const { nominalPressure } = await import('../src/tyres/shod.ts');
const { lateralCurve, longitudinalCurve } = await import('../src/vehicle/tyre-curves.ts');

const patch = contactPatch({ set: tyreAt('street', Newtons(4000)).set, fz: Newtons(4000), alpha: Radians(0.07), kappa: SlipRatio(0), camber: Radians(0), freeRadiusM: Metres(0.3266), ktNm: NewtonsPerMetre(280835), widthM: Metres(0.196) });

/** Size of what is visible under `root`, scene units. */
function visibleBox(root: THREE.Object3D): THREE.Box3 {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3();
  root.traverse((o) => {
    let shown = true;
    for (let p: THREE.Object3D | null = o; p && p !== root.parent; p = p.parent) shown &&= p.visible;
    const mesh = o as THREE.Mesh;
    if (shown && mesh.isMesh && mesh.userData.part === 'susp.tyre') box.expandByObject(mesh);
  });
  return box;
}

describe('the wheel of the patch', () => {
  it('is as big as the sidewall code says', () => {
    for (const text of ['245/40 R18 97Y', '185/80 R14 90T', '315/30 R21 105Y']) {
      const code = decodeSidewall(text)!;
      const model = new TyreModel({ size: code.size, carcass: 'radial' });
      model.update({ alpha: 0, camber: 0, patch: { ...patch, deflectionM: Metres(0) } });
      model.setView('solid');
      const box = visibleBox(model.group);
      const size = box.getSize(new THREE.Vector3());
      // Height and length of the unloaded wheel: the outer diameter, in scene units of 100 mm (to 1 mm).
      expect(size.y * 100).toBeCloseTo(code.outerDiameterMm, 0);
      expect(size.z * 100).toBeCloseTo(code.outerDiameterMm, 0);
      expect(model.outerRadiusM * 2000).toBeCloseTo(code.outerDiameterMm, 6);
      // The section is no wider than the tyre.
      expect(size.x * 100).toBeLessThanOrEqual(code.size.widthMm + 1);
      model.dispose();
    }
  });

  it('stands on the road pressed by its deflection', () => {
    const code = decodeSidewall('245/40 R18 97Y')!;
    const model = new TyreModel({ size: code.size, carcass: 'radial' });
    model.update({ alpha: 0, camber: 0, patch });
    model.setView('solid');
    const box = visibleBox(model.group);
    expect(box.min.y * 100).toBeCloseTo(-patch.deflectionM * 1000, 0);
    model.dispose();
  });

  it('builds again for a new size, and a bias carcass has no belt', () => {
    const a = decodeSidewall('245/40 R18 97Y')!;
    const b = decodeSidewall('185/80 R14 90T')!;
    const model = new TyreModel({ size: a.size, carcass: 'radial' });
    model.update({ alpha: 0, camber: 0, patch: { ...patch, deflectionM: Metres(0) } });
    model.setLook({ size: b.size, carcass: 'bias' });
    model.setView('solid');
    expect(visibleBox(model.group).getSize(new THREE.Vector3()).y * 100).toBeCloseTo(b.outerDiameterMm, 0);
    const keys = new Set<string>();
    model.group.traverse((o) => o.userData.part && keys.add(o.userData.part as string));
    expect(keys.has('susp.tyre-belt')).toBe(false);
    model.setLook({ size: b.size, carcass: 'radial' });
    keys.clear();
    model.group.traverse((o) => o.userData.part && keys.add(o.userData.part as string));
    expect(keys.has('susp.tyre-belt')).toBe(true);
    model.dispose();
  });

  it('cuts the tyre open in the X-ray, with a card for every layer, and keeps only cords and wires in the mechanism', () => {
    const code = decodeSidewall('245/40 R18 97Y')!;
    const model = new TyreModel({ size: code.size, carcass: 'radial' });
    model.update({ alpha: 0.05, camber: -0.03, patch });
    const shown = (): Set<string> => {
      const keys = new Set<string>();
      model.group.updateMatrixWorld(true);
      model.group.traverseVisible((o) => o.userData.part && keys.add(o.userData.part as string));
      return keys;
    };
    model.setView('xray');
    const xray = shown();
    for (const key of ['susp.tyre-tread', 'susp.tyre-belt', 'susp.tyre-carcass', 'susp.tyre-bead', 'susp.tyre-sidewall', 'susp.tyre-liner', 'susp.contact-patch']) {
      expect(xray.has(key), key).toBe(true);
      expect(partIn(TYRE_PARTS, key), key).toBeTruthy();
    }
    expect(xray.has('susp.tyre')).toBe(false);
    model.setView('mechanism');
    const mech = shown();
    expect(mech.has('susp.tyre-tread')).toBe(false);
    expect(mech.has('susp.tyre-carcass')).toBe(true);
    expect(mech.has('susp.wheel')).toBe(false);
    model.setView('solid');
    expect(shown().has('susp.tyre-tread')).toBe(false);
    expect(shown().has('susp.tyre')).toBe(true);
    model.dispose();
  });
});

type State = ReturnType<typeof patchStateOf>;
const STREET = patchStateOf('street', {});
const set = (change: { [K in keyof State]?: State[K] extends number | null ? number : State[K] }, state = STREET): State => allowed({ ...state, ...change } as State);

describe('the numbers of the patch', () => {
  it('reads the patch off the size the wheel has, and the pressure off the shared stiffness law', () => {
    const base = readPatch(STREET);
    const code = decodeSidewall(`${base.size.widthMm}/${base.size.aspect} R${base.size.rimIn}`)!;
    const model = new TyreModel({ size: { ...base.size, speed: '' }, carcass: 'radial' });
    expect(model.outerRadiusM * 2000).toBeCloseTo(code.outerDiameterMm, 6);
    model.dispose();
    const narrow = readPatch(set({ front: -40 }));
    expect(narrow.contact.widthM).toBeLessThan(base.contact.widthM);
    // +10 % pressure: +8 % vertical stiffness, a shorter patch.
    const share = 0.2 / nominalPressure('street');
    const pumped = readPatch(set({ pressure: 0.2 }));
    expect(pumped.spring / base.spring).toBeCloseTo(1 + 0.8 * share, 9);
    expect(pumped.contact.lengthM).toBeLessThan(base.contact.lengthM);
    // A type that is not one, and a code that cannot be read, open the wheel as the car was made.
    expect(readPatch(patchStateOf('street', { c: 'nonsense', y: 'nonsense' }))).toEqual(base);
  });

  it('draws the slip charts through the readout, so slip along takes side force away and slip angle force along', () => {
    const r = readPatch(set({ slip: 8, along: 10 }));
    const { set: curves } = r.tyre;
    const [fy] = lateralCurve(curves, Newtons(4000), Radians(0), [Degrees(8)], 0.1);
    const [fx] = longitudinalCurve(curves, Newtons(4000), Radians(0), [SlipRatio(0.1)], 8 * (Math.PI / 180));
    expect(fy).toBeCloseTo(r.across, 6);
    expect(fx).toBeCloseTo(r.along, 6);
    // The friction ellipse: each slip leaves the other force less than it has alone.
    expect(fy).toBeLessThan(lateralCurve(curves, Newtons(4000), Radians(0), [Degrees(8)])[0]!);
    expect(fx).toBeLessThan(longitudinalCurve(curves, Newtons(4000), Radians(0), [SlipRatio(0.1)])[0]!);
  });

  it('slides more of the patch at a larger slip angle', () => {
    const shares = [1, 3, 5, 7, 9].map((slip) => readPatch(set({ slip })).contact.adhesion);
    for (let i = 1; i < shares.length; i++) expect(shares[i]!).toBeLessThan(shares[i - 1]!);
  });
});

describe('«The tyre close by» of the Setup panel', () => {
  const wheels = SUSPENSION_PAGES.flatMap((page) =>
    [null, ...page.cars].map((car) => {
      const corner = pageCorner(page, car);
      return { name: `${page.id} ${car?.link.car ?? 'typical'}`, corner, wheel: { type: corner.tyre, size: corner.tyreSize, car: car?.link.car ?? null, axle: (car?.link.end ?? page.base.end) === 'F' ? (0 as const) : (1 as const) } };
    }),
  );
  const opened = (href: string) => {
    const { section, path, query } = parseRoute(href);
    expect([section, query.s]).toEqual(['tyres', 'patch']);
    return { type: path[0], reading: readPatch(patchStateOf(path[0] as State['types'][number], query)) };
  };

  it.each(wheels)('$name: opens its type, at the pressure it has, in its own size or in the one it names', ({ corner, wheel }) => {
    const pressureBar = factorySetup(corner).pressureBar + 0.3;
    const { href, instead, pressedTo } = wheelLink({ ...wheel, pressure: BarGauge(pressureBar) });
    expect(pressedTo).toBeNull();
    const { type, reading } = opened(href);
    expect(type).toBe(corner.tyre);
    expect(reading.pressure).toBeCloseTo(pressureBar, 6);
    const { widthMm, aspect, rimIn } = instead ?? corner.tyreSize ?? { widthMm: 245, aspect: 40, rimIn: 18 };
    expect(reading.size).toMatchObject({ widthMm, aspect, rimIn });
    // A car the tyres' pages have comes on its own wheels, with nothing changed.
    if (COMPARE_CARS.some((car) => car.id === wheel.car)) expect([instead, reading.size]).toEqual([null, reading.factory]);
  });

  it('takes the nearest size any car there can wear: the width first, a diameter within a tenth', () => {
    expect(nearestWheel({ widthMm: Millimetres(225), aspect: 40, rimIn: Inches(18) }).size).toMatchObject({ widthMm: 225, aspect: 40, rimIn: 18 });
    expect(nearestWheel({ widthMm: Millimetres(225), aspect: 45, rimIn: Inches(17) }).size.widthMm).toBe(225);
    for (const { corner, name } of wheels) {
      if (!corner.tyreSize || corner.tyreSize.widthMm < 140 || corner.tyreSize.aspect > 85) continue;
      const diameter = (s: { widthMm: number; aspect: number; rimIn: number }): number => 25.4 * s.rimIn + (2 * s.widthMm * s.aspect) / 100;
      expect(diameter(nearestWheel(corner.tyreSize).size) / diameter(corner.tyreSize), name).toBeGreaterThan(0.9);
      expect(diameter(nearestWheel(corner.tyreSize).size) / diameter(corner.tyreSize), name).toBeLessThan(1.1);
    }
  });

  it('keeps a pressure beyond the tyres’ own slider at that slider’s end, and says so', () => {
    const { corner, wheel } = wheels[0]!;
    const nominal = factorySetup(corner).pressureBar;
    const ends = SETUP_RANGES.pressureBar.map((bar) => {
      const { href, pressedTo } = wheelLink({ ...wheel, pressure: BarGauge(bar) });
      const { pressure } = opened(href).reading;
      expect(pressedTo).toBeCloseTo(pressure, 6);
      return pressure;
    });
    expect(ends[0]).toBeCloseTo(nominal + PRESSURE.min, 6);
    expect(ends[1]).toBeCloseTo(nominal + PRESSURE.max, 6);
    // No pressure at all is the type's own.
    expect(opened(wheelLink({ ...wheel, pressure: Number.NaN as ReturnType<typeof BarGauge> }).href).reading.pressure).toBeCloseTo(nominal, 6);
  });
});
