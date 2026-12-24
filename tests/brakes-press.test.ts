// The scene 'Pedal' of the brakes' pages (stage B5a): what it shows is the core's own hydraulics and torques, broken
// circuits included; no control of it is dead; the chain of figures beside the parts multiplies through; the address
// carries its changes beside the other scenes'; and the four brakes with the whole system keep a phone's budget of draws.

import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { paramRange } from '../src/brake-designer/constraints.ts';
import type { BrakeDesign } from '../src/brake-designer/design.ts';
import { editBrakes } from '../src/brake-designer/edit.ts';
import { brakesToSpec } from '../src/brake-designer/to-spec.ts';
import { fixedSplitLimit } from '../src/brakes/balance.ts';
import { Hydraulics, newHydraulicState, noFaults } from '../src/brakes/hydraulics.ts';
import { FMVSS_135, newPedalState, PedalChain, TEST_PEDAL, type PedalCar } from '../src/brakes/press.ts';
import type { BrakeSpec } from '../src/brakes/spec.ts';
import { M, N, S } from '../src/brakes/units.ts';
import { ColdBrakes } from '../src/brakes/wheel-brakes.ts';
import { tyreGrip } from '../src/brakes/grip.ts';
import { brakeCarOf } from '../src/data/brake-cars.ts';
import { BRAKE_PAGE_IDS, type BrakePageId } from '../src/data/brake-links.ts';
import { brakesOf } from '../src/data/brake-records.ts';
import { brakePage, scenesOfPage } from '../src/data/brakes.ts';
import { carBodyById } from '../src/data/car-bodies.ts';
import { FOOT_SCALE, NEAR, PressModel, ROAD_SCALE } from '../src/scene/brakes/press-model.ts';
import { drawCalls } from '../src/scene/car/detail.ts';
import { PHONE_DRAWS } from '../src/scene/car/road-look.ts';
import { chainLabels, type ChainLabel } from '../src/ui/brakes/press-chain.ts';
import { BREAKS, clampPress, factoryPress, pressFromQuery, pressQuery, writeFaults, type PressSetup } from '../src/ui/brakes/press-setup.ts';
import { pressEstimates } from '../src/ui/brakes/record-facts.ts';
import { sceneModule } from '../src/ui/brakes/scenes.ts';
import { BY_WIRE_OPTION, brakesB, editOnPage, pageOptions, withOption } from '../src/ui/brakes/page-brakes.ts';
import { factorySetup, setupFromQuery, setupQuery } from '../src/ui/brakes/setup.ts';
import { tyreRadiiM } from '../src/vehicle/car.ts';
import { G } from '../src/vehicle/constants.ts';
import { FL, FR, RL, RR, WHEELS } from '../src/vehicle/wheel-bus.ts';

interface PageCase {
  id: BrakePageId;
  own: BrakeSpec;
  car: PedalCar;
  factory: PressSetup;
}
const CASES: readonly PageCase[] = BRAKE_PAGE_IDS.map((id) => {
  const page = brakePage(id)!;
  const body = carBodyById(page.car)!;
  const own = brakesOf(page.car)!.spec;
  const radii = tyreRadiiM(body);
  return { id, own, car: { ...brakeCarOf(body), radii: { front: M(radii.front), rear: M(radii.rear) }, mu: tyreGrip(body, page.balance!.tyre, 'dry').mu }, factory: factoryPress(page.car) };
});
/** A brake of the page's car with one thing changed on its panel. */
const made = ({ factory }: PageCase, key: keyof BrakeDesign, value: BrakeDesign[keyof BrakeDesign]): BrakeDesign => editOnPage(factory.brakes, key, value);
const wired = ({ factory: { brakes } }: PageCase): BrakeDesign => withOption(brakes, pageOptions(brakes.car).find((o) => o.id === BY_WIRE_OPTION)!);
const of = (id: BrakePageId): PageCase => CASES.find((c) => c.id === id)!;

/** What the scene works out for a setup under a foot. */
function pressed({ car, factory }: PageCase, change: Partial<PressSetup>, foot: number) {
  const setup = { ...factory, ...change };
  const spec = brakesToSpec(setup.brakes);
  const chain = new PedalChain(spec, car);
  const faults = writeFaults(setup, noFaults());
  return { setup, spec, chain, faults, state: chain.solve(N(foot), faults, newPedalState()) };
}

/** Every setup that breaks or changes one thing, for the car's own ways of being built. */
function changes(page: PageCase): Array<Partial<PressSetup>> {
  const { own, factory } = page;
  const { brakes } = factory;
  const other = own.circuits === 'diagonal' ? ('front-rear' as const) : ('diagonal' as const);
  const rear = brakes.brakeR === 'drum' ? ('cylinderMmR' as const) : ('boreMmR' as const);
  return [
    { boosterFailed: true },
    { broken: 'first' },
    { broken: 'second' },
    { brakes: made(page, 'circuits', other), broken: 'first' },
    { airCm3: 8 },
    { brakes: made(page, brakes.brakeF === 'drum' ? 'cylinderMmF' : 'boreMmF', paramRange(brakes, brakes.brakeF === 'drum' ? 'cylinderMmF' : 'boreMmF').max) },
    { brakes: made(page, rear, paramRange(brakes, rear).min) },
    ...(own.regen ? [{ brakes: wired(page) }] : []),
  ];
}

describe('the scene Pedal', () => {
  it('is on all four pages, and floating and blended open on it', () => {
    expect(sceneModule('press')?.label()).toBe('Педаль');
    for (const id of BRAKE_PAGE_IDS) expect(scenesOfPage(id), id).toContain('press');
    expect(BRAKE_PAGE_IDS.filter((id) => scenesOfPage(id)[0] === 'press')).toEqual(['floating', 'blended']);
  });

  it('asks for the stops FMVSS 135 names: 70 m from 100 km/h sound, 168 m with a part lost', () => {
    const distance = (g: number): number => 0.1 * 100 + (100 / 3.6) ** 2 / (2 * G * g);
    expect(distance(FMVSS_135.soundG)).toBeCloseTo(70, 9);
    expect(distance(FMVSS_135.failedG)).toBeCloseTo(168, 9);
    expect(TEST_PEDAL).toBe(500);
  });
});

describe.each(CASES)('the chain of $id', (page) => {
  it('is the hydraulics and the cold brakes of the core, whatever is broken', () => {
    for (const change of [{}, ...changes(page)]) {
      const { spec, state, faults } = pressed(page, change, 180);
      const line = new Hydraulics(spec).solve(N(180), newHydraulicState(), faults);
      const torque = new Float64Array(WHEELS);
      new ColdBrakes(spec).torques(line.pressure, [1, 1, 1, 1], torque);
      expect([...state.line.pressure]).toEqual([...line.pressure]);
      expect([...state.torqueNm]).toEqual([...torque]);
      const road = [...torque].reduce((sum, m, w) => sum + m / (w < RL ? page.car.radii.front : page.car.radii.rear), 0);
      expect(state.askedG).toBeCloseTo(road / (page.car.massKg * G), 12);
    }
  });

  it('leaves nothing at the wheels of a broken circuit, and the others what they had', () => {
    const whole = pressed(page, {}, 120).state;
    for (const circuits of ['front-rear', 'diagonal'] as const) {
      const brakes = made(page, 'circuits', circuits);
      const sound = pressed(page, { brakes }, 120).state;
      for (const broken of ['first', 'second'] as const) {
        const { state } = pressed(page, { brakes, broken }, 120);
        const first = circuits === 'front-rear' ? [FL, FR] : [FL, RR];
        for (const w of [FL, FR, RL, RR]) {
          const lost = first.includes(w) === (broken === 'first');
          expect(state.torqueNm[w]!).toBeCloseTo(lost ? 0 : sound.torqueNm[w]!, 6);
        }
      }
    }
    expect(whole.askedG).toBeGreaterThan(0);
  });

  it('has no dead control: each changes a figure of the scene', () => {
    const foot = 200;
    const figures = (change: Partial<PressSetup>): number[] => {
      const { state } = pressed(page, change, foot);
      return [...state.torqueNm, state.line.pedalTravelM, state.askedG];
    };
    for (const change of changes(page)) expect(figures(change), JSON.stringify(change)).not.toEqual(figures({}));
    // How the circuits go shows only once one of them is lost.
    const other = page.own.circuits === 'diagonal' ? 'front-rear' : 'diagonal';
    expect(figures({ brakes: made(page, 'circuits', other), broken: 'second' })).not.toEqual(figures({ broken: 'second' }));
  });

  it('slows by no more than the brakes ask, nor than the tyres hold', () => {
    const { chain } = pressed(page, {}, 0);
    let before = 0;
    for (let foot = 0; foot <= 500; foot += 20) {
      const { askedG, slowsG } = chain.solve(N(foot), noFaults(), newPedalState());
      expect(slowsG).toBeLessThanOrEqual(Math.min(askedG, page.car.mu) + 1e-9);
      expect(slowsG).toBeGreaterThanOrEqual(before - 1e-6);
      before = slowsG;
    }
    // With the brakes in order the standard's foot is enough on every page, on the page's own tyres.
    expect(before).toBeGreaterThan(FMVSS_135.soundG);
    const foot = chain.footAsking(1);
    expect(chain.solve(foot, noFaults(), newPedalState()).askedG).toBeCloseTo(1, 6);
  });

  it('stops the hardest with no wheel past its tyre: under ABS the full foot, without it the foot of the first lock', () => {
    const { chain, spec } = pressed(page, {}, 0);
    const best = chain.hardest(TEST_PEDAL);
    if (spec.abs) {
      expect(best).toEqual({ g: chain.solve(TEST_PEDAL, noFaults(), newPedalState()).slowsG, footN: TEST_PEDAL, locks: null });
      return;
    }
    // The formulas of the scene 'Between the axles' find the same limit on the split these lines give at that foot. The
    // servo and the pedal's spring move the split a little with the foot, so the page's own one share comes only near.
    const { roadN } = chain.solve(best.footN, noFaults(), newPedalState());
    const share = (roadN[FL]! + roadN[FR]!) / roadN.reduce((sum, f) => sum + f, 0);
    const limit = fixedSplitLimit(page.car, share, page.car.mu);
    expect(best.locks).toBe(limit.by);
    expect(best.g).toBeCloseTo(limit.z, 6);
    const ofPage = fixedSplitLimit(page.car, brakePage(page.id)!.balance!.frontForceShare, page.car.mu);
    expect(best.locks).toBe(ofPage.by);
    expect(best.g).toBeCloseTo(ofPage.z, 1);
    const harder = chain.solve(N(best.footN * 1.02), noFaults(), newPedalState());
    expect(harder.slowsG).toBeLessThan(harder.askedG - 1e-4);
  });

  it('finds that first lock whatever pistons the visitor takes and whatever is lost', () => {
    const { factory, car } = page;
    const { brakes } = factory;
    const [front, rear] = [brakes.brakeF === 'drum' ? 'cylinderMmF' : 'boreMmF', brakes.brakeR === 'drum' ? 'cylinderMmR' : 'boreMmR'] as const;
    const between = ({ min, max }: { min: number; max: number }): number[] => [0, 0.25, 0.5, 0.75, 1].map((k) => min + (max - min) * k);
    const state = newPedalState();
    for (const frontMm of between(paramRange(brakes, front)))
      for (const rearMm of between(paramRange(brakes, rear)))
        for (const { circuits = brakes.circuits, ...change } of [{}, { boosterFailed: true }, { broken: 'first' as const }, { circuits: 'diagonal' as const, broken: 'second' as const }]) {
          const setup = { ...factory, brakes: editBrakes(brakes, { [front]: frontMm, [rear]: rearMm, circuits }), ...change };
          // Any of the cars, as if it had no ABS.
          const chain = new PedalChain({ ...brakesToSpec(setup.brakes), abs: false }, car);
          const faults = writeFaults(setup, noFaults());
          const best = chain.hardest(TEST_PEDAL, faults);
          /** What the axles' wheels ask of their tyres under a foot: force over load. */
          const use = (foot: number): { front: number; rear: number } => {
            const { askedG, roadN } = chain.solve(N(foot), faults, state);
            const weight = car.massKg * G;
            const front = weight * (car.frontShare + (askedG * car.cgHeightM) / car.wheelbaseM);
            return { front: (2 * Math.max(roadN[FL]!, roadN[FR]!)) / front, rear: (2 * Math.max(roadN[RL]!, roadN[RR]!)) / (weight - front) };
          };
          const what = JSON.stringify(setup);
          // Every softer foot leaves all the wheels turning, and at this one the axle named is at its tyres' limit.
          for (let k = 1; k < 20; k++) {
            const { front, rear } = use((best.footN * k) / 20);
            expect(Math.max(front, rear), what).toBeLessThan(car.mu);
          }
          const last = use(best.footN);
          expect(Math.max(last.front, last.rear), what).toBeLessThan(car.mu + 1e-6);
          if (best.locks) expect(last[best.locks], what).toBeCloseTo(car.mu, 6);
          else expect(best.footN, what).toBe(TEST_PEDAL);
        }
  });

  it('names what its forces are estimated from', () => {
    const words = pressEstimates(brakesOf(brakePage(page.id)!.car)!);
    expect(words).toContain('важіль педалі');
    // Of the parking brake and of the heat nothing: they are not on the way from the foot.
    expect(words.join()).not.toMatch(/стоянков|рідина|товщина/);
  });

  it('writes a label for every spot of its model, and multiplies through', () => {
    for (const change of [{}, ...changes(page), { boosterFailed: true, broken: 'first' as const }, { boosterFailed: true, broken: 'second' as const }]) {
      for (const foot of [0, 180]) {
        const { spec, chain, setup, state } = pressed(page, change, foot);
        const labels = chainLabels({ spec, chain, setup, state, footN: foot, radii: page.car.radii });
        expect(new Set(labels.map((l) => l.spot)).size).toBe(labels.length);
        expect(JSON.stringify(labels)).not.toMatch(/\{\w+\}|NaN|undefined|Infinity|∞/);
      }
    }
    const { spec, chain, state } = pressed(page, {}, 180);
    for (const w of [NEAR.front, NEAR.rear]) {
      expect(state.padN[w]!).toBeCloseTo(state.line.pressure[w]! * chain.brakes.wheels[w]!.area, 6);
      expect(state.padN[w]! * chain.torquePerPadN(w)).toBeCloseTo(state.torqueNm[w]!, 6);
      expect(state.roadN[w]! * (w < RL ? page.car.radii.front : page.car.radii.rear)).toBeCloseTo(state.torqueNm[w]!, 6);
    }
    expect(state.line.pushrodN).toBeCloseTo(180 * spec.pedalRatio, 9);
  });
});

describe('what the scene tells', () => {
  const asks = (id: BrakePageId, change: Partial<PressSetup>, foot: number): number => pressed(of(id), change, foot).state.askedG;

  it('the front circuit of the LuAZ takes almost everything with it, a crossed one half', () => {
    const whole = asks('drum', {}, 200);
    expect(asks('drum', { broken: 'first' }, 200) / whole).toBeLessThan(0.2);
    expect(asks('drum', { brakes: made(of('drum'), 'circuits', 'diagonal'), broken: 'first' }, 200)).toBeGreaterThan(asks('drum', { broken: 'first' }, 200));
    const { state } = pressed(of('floating'), { brakes: made(of('floating'), 'circuits', 'diagonal'), broken: 'first' }, 200);
    expect(state.askedG / asks('floating', {}, 200)).toBeCloseTo(0.5, 9);
  });

  it('the booster in one line of the LuAZ: the master cylinder says what comes before it, whichever circuit is lost', () => {
    const page = of('drum');
    const value = (change: Partial<PressSetup>, spot: string): string => {
      const p = pressed(page, change, 200);
      return chainLabels({ ...p, footN: 200, radii: page.car.radii }).find((l) => l.spot === spot)!.lines[0]!.value;
    };
    const before = value({}, 'master');
    expect(before).not.toBe('0 бар');
    for (const broken of ['first', 'second'] as const) expect(value({ broken }, 'master'), broken).toBe(before);
    expect(value({ broken: 'first' }, 'lineBooster')).toBe('0 бар');
    expect(value({ broken: 'second' }, 'lineBooster')).toBe(value({}, 'lineBooster'));
  });

  it('a booster keeps its gain in words with the foot off the pedal', () => {
    for (const [id, spot, gain] of [['fixed', 'booster', '×5'], ['floating', 'booster', '×4,5'], ['drum', 'lineBooster', '×2,4']] as const) {
      const p = pressed(of(id), {}, 0);
      expect(chainLabels({ ...p, footN: 0, radii: of(id).car.radii }).find((l) => l.spot === spot)!.lines[0]!.how, id).toContain(gain);
    }
  });

  it('air in one circuit with the other broken puts the pedal on the floor, and no area makes that pressure of the force', () => {
    for (const id of ['fixed', 'floating', 'drum'] as const) {
      const p = pressed(of(id), { airCm3: 12, broken: 'second' }, 500);
      expect(p.state.line.floored, id).toBe(true);
      expect(p.state.askedG, id).toBeLessThan(0.05);
      const master = chainLabels({ ...p, footN: 500, radii: of(id).car.radii }).find((l) => l.spot === 'master')!.lines[0]!;
      expect(master.how, id).toBe('обидва поршні на упорі');
    }
  });

  it('the pump of a by-wire pedal feels no air, and a failed one leaves the foot alone', () => {
    const page = of('blended');
    const brakes = wired(page);
    expect(page.factory.brakes.booster).not.toBe('by-wire');
    const wire = pressed(page, { brakes }, 100);
    expect(pressed(page, { brakes, airCm3: 10 }, 100).state.line.pedalTravelM).toBe(wire.state.line.pedalTravelM);
    const failed = pressed(page, { brakes, boosterFailed: true }, 100);
    const plain = new Hydraulics({ ...wire.spec, booster: { kind: 'none' } }).solve(N(100), newHydraulicState());
    expect([...failed.state.line.pressure]).toEqual([...plain.pressure]);
    expect(failed.state.askedG).toBeGreaterThan(0);
    expect(failed.state.askedG).toBeLessThan(wire.state.askedG / 3);
    const spots = (p: ReturnType<typeof pressed>): ChainLabel[] => chainLabels({ ...p, footN: 100, radii: page.car.radii });
    expect(spots(wire).find((l) => l.spot === 'pump')!.lines[0]!.value).toBe('30 бар');
    expect(spots(failed).find((l) => l.spot === 'pump')!.lines[0]!.value).toBe('насос мовчить');
  });
});

describe('what the visitor sets', () => {
  it.each(CASES)('of $id comes back from the address, beside what another scene put there', (page) => {
    expect(pressQuery(page.factory, page.factory, undefined)).toEqual({ b: null });
    const balance = factorySetup(page.factory.brakes.car, brakePage(page.id)!.balance!);
    for (const change of changes(page)) {
      const setup = { ...page.factory, ...change };
      const theirs = { ...balance, brakes: setup.brakes, bootKg: 100 };
      const b = brakesB(setup.brakes, undefined) ?? undefined;
      const both = pressQuery(setup, page.factory, setupQuery(theirs, balance, b).b ?? undefined).b!;
      expect(pressFromQuery({ b: both }, page.factory)).toEqual(setup);
      expect(setupFromQuery({ b: both }, balance)).toEqual(theirs);
      // The other scene writes its own fields back and keeps these.
      expect(pressFromQuery({ b: setupQuery(balance, balance, both).b! }, page.factory)).toEqual(setup);
    }
  });

  it.each(CASES)('of $id takes nothing impossible from a link', ({ factory }) => {
    expect(pressFromQuery({ b: 'not-a-code' }, factory)).toEqual(factory);
    const wild = clampPress({ boosterFailed: 'yes', broken: 'all', airCm3: -3, brakes: { circuits: 7, boreMmF: Number.NaN } }, factory);
    expect(wild).toEqual(factory);
    expect(BREAKS).toContain(factory.broken);
    // What is not there cannot fail.
    expect(clampPress({ boosterFailed: true, brakes: { booster: 'none' } }, factory).boosterFailed).toBe(false);
  });
});

describe('the picture', () => {
  beforeAll(() => {
    const context = new Proxy({}, { get: () => () => undefined, set: () => true });
    vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });
  });
  afterAll(() => {
    vi.unstubAllGlobals();
  });

  it.each(CASES)('of $id has a place for every label, an arrow as long as its force, and keeps a phone’s draws', (page) => {
    for (const change of page.own.regen ? [{}, { brakes: wired(page) }] : [{}]) {
      const p = pressed(page, change, 180);
      const model = new PressModel(p.spec);
      const frame = { state: p.state, footN: N(180), faults: p.faults, time: S(0) };
      model.update(frame);
      for (const { spot } of chainLabels({ ...p, footN: 180, radii: page.car.radii })) expect(model.spots[spot], spot).toBeInstanceOf(THREE.Vector3);
      for (const view of ['solid', 'xray', 'mechanism'] as const) {
        model.setView(view);
        model.update(frame);
        expect(drawCalls(model.group) + PHONE_DRAWS.reserve, view).toBeLessThanOrEqual(PHONE_DRAWS.budget);
      }
      // The model's own instanced meshes are the arrows': the foot with the near wheels, then the far ones.
      const own = model.group.children.filter((o): o is THREE.InstancedMesh => o instanceof THREE.InstancedMesh);
      expect(own.map((mesh) => mesh.count)).toEqual([3, 3, 2, 2]);
      const m = new THREE.Matrix4();
      const from = new THREE.Vector3();
      const to = new THREE.Vector3();
      const long = ([shafts, heads]: THREE.InstancedMesh[], i: number): number => {
        shafts!.getMatrixAt(i, m);
        from.setFromMatrixPosition(m);
        heads!.getMatrixAt(i, m);
        return to.set(0, 1, 0).applyMatrix4(m).distanceTo(from);
      };
      expect(long(own.slice(0, 2), 0)).toBeCloseTo(180 * FOOT_SCALE, 5);
      [NEAR.front, NEAR.rear].forEach((w, i) => expect(long(own.slice(0, 2), 1 + i)).toBeCloseTo(p.state.roadN[w]! * ROAD_SCALE, 4));
      [FL, RL].forEach((w, i) => expect(long(own.slice(2), i)).toBeCloseTo(p.state.roadN[w]! * ROAD_SCALE, 4));
      model.dispose();
      expect(model.group.children).toEqual([]);
    }
  });

  it('leaves no force over a system pulled apart', () => {
    const p = pressed(of('floating'), {}, 180);
    const model = new PressModel(p.spec);
    expect(model.showsForces).toBe(true);
    model.setExplode(0.5);
    expect(model.showsForces).toBe(false);
    model.setExplode(0);
    model.setOverlays(false);
    expect(model.showsForces).toBe(false);
    model.dispose();
  });
});
