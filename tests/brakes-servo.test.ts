// The self-servo scene of the drum page (stage B5c): its chart and figures are friction.ts, its slope is statics, no
// control of it is dead, and a shoe that locks itself is said to, never drawn or written as a number.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type * as THREE from 'three';
import { paramRange } from '../src/brake-designer/constraints.ts';
import { axleLoads } from '../src/brakes/balance.ts';
import { C_STAR_MAX, discCStar, drumCStar, lockMu, parkingTorque, shoeTerms } from '../src/brakes/friction.ts';
import { SERVO_KINDS, ServoBrakes, type ServoKind } from '../src/brakes/servo.ts';
import { slopeHold } from '../src/brakes/slope.ts';
import { M, N, PA_PER_BAR, type Nm } from '../src/brakes/units.ts';
import { tyreGrip } from '../src/brakes/grip.ts';
import { brakeCarOf } from '../src/data/brake-cars.ts';
import { brakesOf } from '../src/data/brake-records.ts';
import { brakePage } from '../src/data/brakes.ts';
import { BRAKE_PAGE_IDS } from '../src/data/brake-links.ts';
import { carBodyById } from '../src/data/car-bodies.ts';
import { drawCalls } from '../src/scene/car/detail.ts';
import { ServoModel, type ServoFrame } from '../src/scene/brakes/servo-model.ts';
import { DAMAGE, SHOE_FORCE } from '../src/scene/palette.ts';
import { ServoChart, servoChartHtml, servoLines, SERVO_CHART } from '../src/ui/brakes/servo-chart.ts';
import { growthText, pullOf, servoFiguresHtml, servoStory } from '../src/ui/brakes/servo-notes.ts';
import {
  arrowForce, clampServo, discPressure, GRAB, GRAB_PCT, muOf, pushOf, SERVO_RANGES, servoFactory, servoFromQuery, servoQuery, servoResult, servoRig, servoTorque, shoesOf, SHOWN_BAR,
  type ServoNumber, type ServoResult, type ServoSetup,
} from '../src/ui/brakes/servo-setup.ts';
import { brakesB, editOnPage, pageBase } from '../src/ui/brakes/page-brakes.ts';
import { readChanges, writeChanges } from '../src/ui/brakes/changes.ts';
import { factorySetup, setupFromQuery, setupQuery } from '../src/ui/brakes/setup.ts';
import { scenesHere } from '../src/ui/brakes/section.ts';
import { G } from '../src/vehicle/constants.ts';
import { tyreRadiiM } from '../src/vehicle/car.ts';

const page = brakePage('drum')!;
const body = carBodyById(page.car)!;
const OWN = brakesOf(page.car)!.spec;
const made = pageBase(page.car);
/** The ends of the panel's slider for the shoes' pivot. */
const PIVOT = paramRange(made, 'pivotMmR');
const rig = servoRig(made, brakesOf('bmw-m3-e30')!.spec);
const factory = servoFactory(page.car, rig);
const car = brakeCarOf(body);
const radius = M(tyreRadiiM(body).rear);
const tyreMu = tyreGrip(body, page.balance?.tyre ?? body.tyre.id, 'dry').mu;
const resultOf = (setup: ServoSetup): ServoResult => servoResult(rig, setup, car, tyreMu, radius);
const brakes = new ServoBrakes(rig.drum);
const core = (kind: ServoKind, mu: number, forward: boolean): number => (kind === 'disc' ? discCStar(mu) : drumCStar(shoeTerms({ ...rig.drum, layout: kind }), mu, forward));
const WAYS = [true, false];

describe('the chart of the self-servo scene', () => {
  it('is friction.ts at every point, both ways', () => {
    for (const forward of WAYS) {
      const lines = servoLines(brakes, forward);
      for (const kind of SERVO_KINDS) {
        expect(lines[kind].length).toBeGreaterThan(20);
        for (const [mu, c] of lines[kind]) expect(c, `${kind} ${mu}`).toBeCloseTo(core(kind, mu, forward), 12);
      }
    }
  });

  it('has the figures of the research’s table', () => {
    // docs/research/brakes.md, 3: μ, simplex, duplex forwards and backwards, disc.
    for (const [mu, simplex, on, off, disc] of [
      [0.3, 1.67, 2.33, 1.01, 0.6],
      [0.35, 2.08, 3.04, 1.12, 0.7],
      [0.4, 2.6, 3.96, 1.23, 0.8],
    ] as const) {
      const near = (kind: ServoKind, forward: boolean, value: number): void => expect(Math.abs(brakes.at(kind, mu, forward).cStar / value - 1), `${kind} ${mu}`).toBeLessThan(0.01);
      near('simplex', true, simplex);
      near('simplex', false, simplex);
      near('duplex', true, on);
      near('duplex', false, off);
      near('disc', true, disc);
      near('disc', false, disc);
    }
  });

  it('stops where a shoe locks itself, and draws nothing past it', () => {
    const near = new ServoBrakes(shoesOf(rig.drum, PIVOT.min));
    for (const forward of WAYS) {
      const lines = servoLines(near, forward);
      for (const kind of SERVO_KINDS) {
        const lock = near.lockMu(kind, forward);
        for (const [mu, c] of lines[kind]) {
          expect(mu).toBeLessThan(lock);
          expect(Number.isFinite(c)).toBe(true);
        }
      }
      expect(near.lockMu('disc', forward)).toBe(Infinity);
    }
    expect(near.lockMu('duplex', false)).toBe(Infinity);
    expect(near.lockMu('simplex', true)).toBeLessThan(SERVO_CHART.to);
  });

  it('moves its point with every control, the pivot of a shoe that never locks included', () => {
    const drawn: Record<string, { innerHTML: string }> = {};
    const svg = { addEventListener: () => undefined, setAttribute: () => undefined };
    const chart = new ServoChart({ querySelector: (id: string) => (id === '#brk-servo-chart' ? svg : (drawn[id] ??= { innerHTML: '' })) } as unknown as ParentNode, () => undefined);
    for (const kind of ['simplex', 'duplex', 'duo-servo'] as const) for (const forward of WAYS) {
      const at = [95, 60].map((pivotMm) => {
        const own = new ServoBrakes(shoesOf(rig.drum, pivotMm));
        chart.draw(own, forward, kind);
        chart.move(own, forward, kind, 0.3, false);
        return drawn['#brk-servo-points']!.innerHTML;
      });
      expect(at[0], `${kind} ${forward}`).not.toBe(at[1]);
    }
  });

  it('jumps with the better grip by more than the friction does, but for the disc and for shoes thrown off', () => {
    const grown = (kind: ServoKind, forward: boolean): number => brakes.growth(kind, 0.35, forward, GRAB) - 1;
    expect(grown('disc', true)).toBeCloseTo(GRAB, 12);
    expect(grown('duplex', true)).toBeCloseTo(0.3, 2);
    expect(grown('simplex', true)).toBeGreaterThan(GRAB * 1.5);
    expect(grown('duo-servo', true)).toBeGreaterThan(grown('duplex', true));
    expect(grown('duplex', false)).toBeLessThan(GRAB);
  });
});

describe('a point of the scene', () => {
  it('has no number once a shoe holds itself, and says which one', () => {
    const locking = { ...factory, mu: SERVO_RANGES.mu.max, pivotMm: PIVOT.min };
    for (const back of [false, true]) {
      const { now, lockMu: lock } = resultOf({ ...locking, back });
      expect(now.locks).toBe(true);
      expect(now.cStar).toBe(Infinity);
      // The leading shoe locks, the trailing one never does.
      expect(now.shoes.map(Number.isFinite)).toEqual(back ? [true, false] : [false, true]);
      expect(lock).toBeCloseTo(lockMu(shoeTerms(shoesOf(rig.drum, locking.pivotMm)).pivot), 12);
    }
    expect(resultOf({ ...locking, kind: 'duplex', back: true }).now.locks).toBe(false);
    expect(resultOf({ ...locking, kind: 'disc' }).now.locks).toBe(false);
  });

  it('never gives the model’s bound for a force', () => {
    for (const kind of SERVO_KINDS) for (const forward of WAYS) for (let mu = 0.2; mu <= 0.7; mu += 0.01) {
      const { cStar, shoes } = brakes.at(kind, mu, forward);
      if (Number.isFinite(cStar)) for (const c of shoes) expect(c).toBeLessThan(C_STAR_MAX);
    }
  });

  it('works out the parking brake as the core does', () => {
    for (const back of [false, true]) {
      const setup: ServoSetup = { ...factory, by: 'hand', back };
      expect(servoTorque(rig, setup, pushOf(rig, setup))).toBeCloseTo(parkingTorque(OWN.parking, OWN.rear, setup.mu, !back, N(setup.handN)), 9);
    }
  });

  it('presses the disc’s pads as hard as the shoes', () => {
    const force = pushOf(rig, factory);
    const torque = servoTorque(rig, { ...factory, kind: 'disc' }, force);
    expect(discPressure(rig.disc, force)).toBeLessThan(factory.bar * PA_PER_BAR);
    expect(torque).toBeCloseTo(2 * factory.mu * force * rig.disc.effectiveRadiusM, 9);
  });
});

describe('the car on its slope', () => {
  const weight = car.massKg * G;

  it('stands up to the steepest slope and no further, whatever gives way', () => {
    for (const noseDown of WAYS) {
      for (const wheelNm of [60, 200, 5000] as Nm[]) {
        const { steepest, outcome } = slopeHold(car, tyreMu, radius, wheelNm, 0.05, noseDown);
        expect(Number.isFinite(steepest)).toBe(true);
        const at = (k: number): string => slopeHold(car, tyreMu, radius, wheelNm, steepest * k, noseDown).outcome;
        expect(at(0.999)).toBe('holds');
        expect(at(1.001)).toBe(wheelNm < 1000 ? 'rolls' : 'slides');
        expect(['holds', 'rolls']).toContain(outcome);
      }
    }
  });

  it('balances the moments about the front wheels: the rear axle carries what the statics leave it', () => {
    // Nose down on a slope of 0.25: gravity's part along the road at the height of the mass lifts the tail.
    const grade = 0.25;
    const angle = Math.atan(grade);
    const { frontShare, wheelbaseM: base, cgHeightM: high } = car;
    const rear = (weight * Math.cos(angle) * (1 - frontShare) * base - weight * Math.sin(angle) * high) / base;
    expect(slopeHold(car, tyreMu, radius, 1000 as Nm, grade, true).tyreNm).toBeCloseTo((tyreMu * rear * radius) / 2, 6);
    expect(axleLoads(car, grade).rear * Math.cos(angle)).toBeCloseTo(rear, 6);
    expect(slopeHold(car, tyreMu, radius, 1000 as Nm, grade, true).needNm).toBeCloseTo((weight * Math.sin(angle) * radius) / 2, 6);
  });

  it('holds a duplex worse with the nose up, and slides sooner with the nose down', () => {
    const steepest = (more: Partial<ServoSetup>): number => resultOf({ ...factory, by: 'hand', ...more }).hold.steepest;
    expect(steepest({ kind: 'duplex', back: true })).toBeLessThan(steepest({ kind: 'duplex' }));
    expect(steepest({ handN: 400 })).toBeLessThan(steepest({ handN: 400, back: true }));
    // FMVSS 135, S7.12: 20 % by no more than 400 N.
    for (const back of [false, true]) expect(resultOf({ ...factory, by: 'hand', handN: 400, gradePct: 20, back }).hold.outcome).toBe('holds');
  });
});

/** What the page shows of a setup: the forces, the figures and the picture. */
const shown = (setup: ServoSetup): string => {
  const r = resultOf(setup);
  const words: Record<string, string> = {};
  servoStory({ put: (id, text) => (words[id] = text), el: () => ({ classList: { toggle: () => true } }) as never }, rig, setup, r);
  return JSON.stringify([r.now.cStar, r.now.shoes, r.pushN, r.hold, setup.kind, words]);
};

describe('the controls of the scene', () => {
  const step = (setup: ServoSetup, key: ServoNumber): ServoSetup => {
    const { min, max, step: by } = SERVO_RANGES[key];
    return { ...setup, [key]: setup[key] + by <= max ? setup[key] + by : Math.max(min, setup[key] - by) };
  };

  it('are none of them dead where they stand', () => {
    const pedal = { ...factory };
    const hand: ServoSetup = { ...factory, by: 'hand' };
    for (const key of ['mu', 'bar'] as const) expect(shown(step(pedal, key)), key).not.toBe(shown(pedal));
    for (const key of ['mu', 'handN', 'gradePct'] as const) expect(shown(step(hand, key)), key).not.toBe(shown(hand));
    for (const setup of [pedal, hand]) {
      for (const kind of SERVO_KINDS) if (kind !== setup.kind) expect(shown({ ...setup, kind })).not.toBe(shown(setup));
      expect(shown({ ...setup, back: true })).not.toBe(shown(setup));
      expect(shown({ ...setup, grab: true })).not.toBe(shown(setup));
    }
    expect(shown(hand)).not.toBe(shown(pedal));
  });

  it('draw a disc in the drum’s place whatever the drum has, and the drum’s own shoes without it', () => {
    const duplex = clampServo({ brakes: { shoesR: 'duplex' } }, factory);
    expect([duplex.kind, clampServo({ ...duplex, disc: true }, factory).kind]).toEqual(['duplex', 'disc']);
    expect(servoRig(duplex.brakes, brakesOf('bmw-m3-e30')!.spec).drum.layout).toBe('duplex');
    // The cylinder stays where it is when the pivot moves.
    const near = editOnPage(made, 'pivotMmR', PIVOT.min);
    expect(near.armMmR - near.pivotMmR).toBeCloseTo(made.armMmR - made.pivotMmR, 6);
    expect(servoRig(near, brakesOf('bmw-m3-e30')!.spec).drum).toEqual(shoesOf(rig.drum, PIVOT.min));
  });

  it('open on the car’s own layout, the cold lining and the force the arrows are sized by', () => {
    expect(factory).toMatchObject({ kind: rig.drum.layout, back: false, by: 'pedal', bar: SHOWN_BAR, pivotMm: rig.drum.pivotM * 1000 });
    expect(shoesOf(rig.drum, factory.pivotMm)).toEqual({ ...rig.drum });
    for (const key of Object.keys(SERVO_RANGES) as ServoNumber[]) {
      expect(factory[key]).toBeGreaterThanOrEqual(SERVO_RANGES[key].min);
      expect(factory[key]).toBeLessThanOrEqual(SERVO_RANGES[key].max);
    }
  });

  it('come back from the address, beside those of the page’s other scenes', () => {
    const brakes = editOnPage(made, 'shoesR', 'duo-servo');
    const changed: ServoSetup = { ...factory, brakes, kind: 'duo-servo', back: true, by: 'hand', mu: 0.42, grab: true, gradePct: 31 };
    const balance = factorySetup(page.car, page.balance!);
    const other = setupQuery({ ...balance, bootKg: 100 }, balance, brakesB(brakes, undefined)!).b!;
    const b = servoQuery(other, changed, factory)!;
    expect(servoFromQuery({ b }, factory)).toEqual(changed);
    expect(setupFromQuery({ b }, balance).bootKg).toBe(100);
    // The other scene writes its own again, and this one's stay.
    expect(servoFromQuery({ b: setupQuery({ ...balance, bootKg: 50 }, balance, b).b! }, factory)).toEqual(changed);
    expect(servoQuery(b, factory, factory)).toBe(writeChanges(other, {}, {}, []));
    expect(servoQuery(undefined, factory, factory)).toBeNull();
    expect(readChanges(servoQuery(undefined, { ...factory, mu: 0.3 }, factory)!)).toEqual({ servo: { mu: 0.3 } });
  });

  it('take nothing impossible from a link', () => {
    const asked = { kind: 'magnetic', brakes: { shoesR: 'magnetic' }, back: 'yes', by: 7, mu: 40, grab: null, bar: -3, handN: NaN, gradePct: '20', pivotMm: 1 };
    const got = clampServo(asked, factory);
    expect(got).toEqual({ ...factory, mu: SERVO_RANGES.mu.max, bar: SERVO_RANGES.bar.min });
    expect(clampServo({ ...got }, factory)).toEqual(got);
    for (const b of ['', '%%%', 'bnVsbA', 'WzFd']) expect(servoFromQuery({ b }, factory)).toEqual(factory);
  });
});

describe('the words of the scene', () => {
  it('never write a number that is none', () => {
    for (const kind of SERVO_KINDS) for (const back of [false, true]) for (const by of ['pedal', 'hand'] as const) for (const grab of [false, true]) {
      for (let mu = 0.2; mu <= 0.501; mu += 0.05) for (const pivotMm of [60, 75, 95]) {
        const text = shown({ ...factory, kind, back, by, grab, mu, pivotMm }).split('"brk-s-story"')[1]!;
        expect(text).not.toMatch(/NaN|∞|Infinity|undefined/);
      }
    }
  });

  it('tell how much a brake gains in percent, and at least how much past the bound', () => {
    const gain = (kind: ServoKind, mu: number, pivotMm = 95): string => {
      const setup = { ...factory, mu, pivotMm };
      return growthText(resultOf(setup), setup, kind);
    };
    expect(gain('disc', 0.35)).toBe(`+${GRAB_PCT} %`);
    expect(gain('duo-servo', 0.5)).toBe(`понад ${Math.floor(100 * (C_STAR_MAX / core('duo-servo', 0.5, true) - 1))} %`);
    expect(gain('simplex', 0.45, 60)).toBe('клин');
    expect(gain('duplex', 0.45, 60)).toBe('клин');
  });

  it('give the drum and the disc the sizes of their records and call the linings an estimate', () => {
    const drum = brakesOf('luaz-969m')!.spec.front;
    const disc = brakesOf('bmw-m3-e30')!.spec.front;
    if (drum.kind !== 'drum' || disc.kind !== 'disc') throw new Error('the page sets a drum against a disc');
    expect(servoFiguresHtml()).toContain(`Барабан ${Math.round(drum.radiusM * 2000)} мм і колісні циліндри ${Math.round(drum.cylinderM * 1000)} мм`);
    expect(servoFiguresHtml()).toContain(`${Math.round(disc.outerM * 1000)} × ${Math.round(disc.thicknessM * 1000)} мм`);
    expect(servoFiguresHtml()).toContain('розміри накладок — оцінка');
  });

  it('stand on the drum page alone, and it opens on them', () => {
    expect(scenesHere('drum')[0]).toBe('servo');
    for (const id of BRAKE_PAGE_IDS) if (id !== 'drum') expect(scenesHere(id)).not.toContain('servo');
    expect(servoChartHtml()).toContain('id="brk-servo-lines"');
  });
});

describe('the model of the scene', () => {
  beforeAll(() => {
    const context = new Proxy({}, { get: () => () => undefined, set: () => true });
    vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });
  });
  afterAll(() => {
    vi.unstubAllGlobals();
  });

  const modelOf = (kind: ServoKind): ServoModel => {
    const layout = kind === 'disc' ? rig.drum.layout : kind;
    return new ServoModel(kind === 'disc' ? 'disc' : 'drum', { shoes: { ...rig.drum, layout }, cylinderM: rig.drum.cylinderM, lever: true, disc: null, fullForceN: pushOf(rig, factory) }, rig.disc, true);
  };
  const frame = (setup: ServoSetup, more: Partial<ServoFrame> = {}): ServoFrame => {
    const forceN = pushOf(rig, setup);
    return { angle: 0, forward: !setup.back, travel: 1, forceN, by: 'cylinder', mu: muOf(setup), discPa: discPressure(rig.disc, forceN), locked: [false, false], tilt: 0, ...more };
  };
  /** How brightly the lining of each shoe is lit, and in which colour. */
  const marks = (model: ServoModel): Array<{ strength: number; color: string }> => {
    const out: Array<{ strength: number; color: string }> = [];
    model.group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || mesh.userData.part !== 'brk.lining') return;
      const m = mesh.material as THREE.MeshStandardMaterial;
      out.push({ strength: m.emissiveIntensity, color: `#${m.emissive.getHexString()}` });
    });
    return out;
  };

  it('lights the shoe that works harder, and the other one when the wheel turns back', () => {
    const model = modelOf('simplex');
    model.update(frame(factory));
    const [front, rear] = marks(model);
    expect(front!.color).toBe(SHOE_FORCE.dragOn);
    expect(rear!.color).toBe(SHOE_FORCE.dragOff);
    expect(front!.strength).toBeGreaterThan(2 * rear!.strength);
    model.update(frame({ ...factory, back: true }));
    const [front2, rear2] = marks(model);
    expect(rear2).toEqual(front);
    expect(front2).toEqual(rear);
    model.dispose();
  });

  it('lights the shoe of a duo-servo that does most of the work brighter, though the drum pulls on both', () => {
    const model = modelOf('duo-servo');
    for (const back of [false, true]) {
      model.update(frame({ ...factory, kind: 'duo-servo', back }));
      const [front, rear] = marks(model);
      const [first, second] = back ? [rear!, front!] : [front!, rear!];
      expect(first.color).toBe(SHOE_FORCE.dragOn);
      expect(second.strength).toBeGreaterThan(2 * first.strength);
      expect(first.strength).toBeGreaterThan(0);
    }
    model.dispose();
  });

  it('keeps the length of a newton as the pivot moves, so that a stronger shoe has longer arrows', () => {
    const at = (pivotMm: number, by: ServoSetup['by']): { scale: number; pressure: number; drag: number } => {
      const setup: ServoSetup = { ...factory, by, pivotMm };
      const shoes = shoesOf(rig.drum, pivotMm);
      const model = new ServoModel('drum', { shoes, cylinderM: rig.drum.cylinderM, lever: true, disc: null, fullForceN: arrowForce(rig, setup, factory) }, rig.disc, true);
      model.update(frame(setup));
      const drum = model.drum!;
      const out = { scale: drum.forceScale, pressure: drum.pressureScale, drag: drum.drags[0].forceN * drum.forceScale };
      model.dispose();
      return out;
    };
    for (const by of ['pedal', 'hand'] as const) {
      const [far, near] = [at(95, by), at(60, by)];
      expect(near.scale / far.scale).toBeCloseTo(1, 9);
      expect(near.pressure / far.pressure).toBeCloseTo(1, 9);
      expect(near.drag).toBeGreaterThan(2 * far.drag);
    }
    expect(arrowForce(rig, factory, factory)).toBeCloseTo(pushOf(rig, factory), 9);
  });

  it('names a shoe pulled on where the model draws it so', () => {
    for (const kind of ['simplex', 'duplex', 'duo-servo'] as const) {
      const model = modelOf(kind);
      for (const forward of WAYS) for (const shoe of [0, 1] as const) expect(pullOf(kind, forward, shoe) === 'on', `${kind} ${forward} ${shoe}`).toBe(model.drum!.layout.drawnIn(shoe, forward));
      model.dispose();
    }
  });

  it('draws no force for a shoe that holds itself, and lights it instead', () => {
    const model = modelOf('simplex');
    model.update(frame(factory, { locked: [true, false] }));
    expect(model.drum!.drags.map((d) => d.forceN)).toEqual([0, 0]);
    const [front, rear] = marks(model);
    expect(front!.color).toBe(DAMAGE);
    expect(front!.strength).toBeGreaterThan(1);
    expect(rear!.strength).toBe(0);
    model.dispose();
  });

  it('keeps to a phone’s share of draw calls', () => {
    for (const kind of SERVO_KINDS) {
      const model = modelOf(kind);
      model.update(frame({ ...factory, kind }));
      expect(drawCalls(model.group), kind).toBeLessThanOrEqual(45);
      model.dispose();
    }
  });
});
