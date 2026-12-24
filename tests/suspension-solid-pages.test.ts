// The solid-axle pages (stage P6b): the acceptance of the suspensions plan, «Етап 6b», on the pages' own axles and
// cars. Four parallel links with a Panhard rod bind by number once the upper links are not parallel (the page's
// demonstration) and with heave, and the bushes redden by that number; on a solid axle the camber to the road does not
// change with body roll while the same car on an independent axle leans; the de Dion half-shafts plunge; the roll scene
// draws the solid axles and puts their roll centre where the rig does.

import { describe, expect, it, vi } from 'vitest';
import { SUSPENSION_PAGES } from '../src/data/suspensions.ts';
import { Degrees, Metres, MetresPerS2, RAD_PER_DEG } from '../src/shared/units.ts';
import { axleOf, withAxle } from '../src/suspension-designer/design.ts';
import { brakeInboardAt, choiceDesign, designCorner, independentTwin, solidSpec } from '../src/suspension-designer/page-cars.ts';
import { rollChassis, rollDesignOf, rollSpec } from '../src/suspension-designer/roll-cars.ts';
import { Axle } from '../src/suspension/kinematics.ts';
import { factorySetup, resolveCorner } from '../src/suspension/setup.ts';
import { axleRollCentre, steadyRoll } from '../src/suspension/roll.ts';
import { cornerCamberRoad, SolidRig } from '../src/suspension/solid-rig.ts';
import { defaultSceneOf, sceneOn, scenesOf } from '../src/ui/suspensions/scenes.ts';
import { solidFrontViewSvg } from '../src/ui/suspensions/solid-front-view.ts';

const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });
vi.stubGlobal('window', { devicePixelRatio: 1 });
const { BIND_SHOWN_M, bindDemoLocator, camberSweep, locatorOf, redundant, shaftState } = await import('../src/ui/suspensions/solid-scene.ts');
const { BIND_FULL_M } = await import('../src/scene/suspension/solid-axle-model.ts');
const { SolidRigModel, solidWheel } = await import('../src/scene/suspension/solid-rig-model.ts');
const { RollModel } = await import('../src/scene/suspension/roll-model.ts');

const SOLID = SUSPENSION_PAGES.filter((p) => p.solid);
const choices = SOLID.flatMap((page) => [null, ...page.cars].map((car) => ({ name: `${page.id}/${car?.link.car ?? 'page'}`, page, car })));

describe('the solid-axle pages', () => {
  it('are the live axle and the de Dion, between the twist beam and the pushrod', () => {
    const ids = SUSPENSION_PAGES.map((p) => p.id);
    expect(SOLID.map((p) => p.id)).toEqual(['live-axle', 'de-dion']);
    expect(ids.indexOf('live-axle')).toBe(ids.indexOf('twist-beam') + 1);
    expect(ids.indexOf('de-dion')).toBe(ids.indexOf('pushrod') - 1);
  });

  it('open on the rig and offer the whole car’s scenes and the steering beside it; the corner pages do not offer the rig', () => {
    expect(defaultSceneOf('solid')).toBe('axle');
    expect(scenesOf('solid')).toEqual(['axle', 'roll', 'pitch', 'steering']);
    expect(scenesOf('corner')).not.toContain('axle');
    expect(sceneOn('bump', 'solid')).toBe('axle');
    expect(sceneOn('roll', 'solid')).toBe('roll');
    expect(sceneOn('axle', 'corner')).toBe('bump');
  });

  it.each(choices.map((c) => [c.name, c] as const))('%s: body roll leaves the camber to the road alone, the independent twin leans', (_name, { page, car }) => {
    const end = car ? car.link.end : page.base.end;
    const design = choiceDesign(page, car)!;
    expect(axleOf(design, end).layout).toBe(page.id);
    const rig = new SolidRig(solidSpec(design, end));
    const indep = new Axle(designCorner(independentTwin(design, end), end).axle);
    const sweep = camberSweep(rig, indep, 0);
    expect(sweep.roll.length).toBeGreaterThan(20);
    for (const c of sweep.solid) expect(Math.abs(c)).toBeLessThan(1e-5);
    // At 5° of roll the independent axle's outer wheel leans out by degrees.
    const at = sweep.roll.findIndex((r) => r > 4.9 * RAD_PER_DEG);
    expect(sweep.indep[at]!).toBeGreaterThan(0.5 * RAD_PER_DEG);
  });

  it('puts the independent twin’s left wheel on the bump too, as the axle’s', () => {
    const page = SOLID[0]!;
    const design = page.base.design!();
    const axle = new Axle(designCorner(independentTwin(design, 'R'), 'R').axle);
    const [l0, r0] = cornerCamberRoad(axle, 0, 0);
    const [l1, r1] = cornerCamberRoad(axle, 0, 0, 0.05);
    // The bump lifts only the left wheel of an independent axle: its camber follows its own curve, the right one stays.
    expect(r1).toBeCloseTo(r0, 12);
    expect(l1 - l0).toBeCloseTo(axle.value('camber', Metres(0.05)) - axle.value('camber', Metres(0)), 12);
    expect(Math.abs(l1 - l0)).toBeGreaterThan(0.1 * RAD_PER_DEG);
    // The solid axle tilts both wheels by the bump over the track.
    const rig = new SolidRig(solidSpec(design, 'R'));
    const out = rig.solve({ rollRad: 0, heaveM: 0, bumpM: 0.05 });
    const tilt = Math.atan(0.05 / (2 * solidSpec(design, 'R').wheelCentre[1]));
    expect(Math.abs(out.camberRoad[0] + tilt)).toBeLessThan(0.05 * RAD_PER_DEG);
    expect(Math.abs(out.camberRoad[1] - tilt)).toBeLessThan(0.05 * RAD_PER_DEG);
  });

  it('binds four parallel links and a Panhard rod by the page’s demonstration and by heave, and the bushes show it', () => {
    const page = SOLID.find((p) => p.id === 'live-axle')!;
    const base = page.base.design!();
    expect(locatorOf(axleOf(base, 'R'))).toBe('panhard4');
    expect(redundant('panhard4')).toBe(true);
    const a = axleOf(base, 'R');
    expect(a.upperLinkAngleDeg).toBe(a.linkAngleDeg);
    // Pure roll on the parallel set: next to nothing.
    const parallel = new SolidRig(solidSpec(base, 'R'));
    expect(parallel.solve({ rollRad: 3 * RAD_PER_DEG, heaveM: 0, bumpM: 0 }).bindM).toBeLessThan(BIND_SHOWN_M);
    // Heave with the roll: the unequal links bind past what the page calls binding.
    expect(parallel.solve({ rollRad: 3 * RAD_PER_DEG, heaveM: 0.03, bumpM: 0 }).bindM).toBeGreaterThan(BIND_SHOWN_M);
    // The demonstration: the upper links level, the lower ones at their slope, 3° of roll.
    const demo = withAxle(base, 'R', { upperLinkAngleDeg: Degrees(0) });
    const spec = solidSpec(demo, 'R');
    const rig = new SolidRig(spec);
    const out = rig.solve({ rollRad: 3 * RAD_PER_DEG, heaveM: 0, bumpM: 0 });
    expect(out.bindM).toBeGreaterThan(BIND_FULL_M);
    expect(out.worst).toMatch(/^(upper|lower)-(left|right)$|^panhard$/);
    // The 3D colours the worst rod's bushes fully: it draws the rig's state as solved.
    const model = new SolidRigModel({ which: 'rear', spec, wheel: solidWheel(axleOf(demo, 'R')) });
    model.show(rig.state, { rollRad: 3 * RAD_PER_DEG, heaveM: 0, bumpM: 0 });
    const row = rig.axle.solver.rows.indexOf(out.worst);
    expect(Math.abs(model.axle.residuals[row]!)).toBeCloseTo(out.bindM, 9);
    model.dispose();
  });

  it('binds every page and car by the demonstration, keeping a de Dion’s Watt’s linkage', () => {
    const patch = { panhard4: { solidLateral: 'panhard', solidLinks: 'four' }, watt4: { solidLateral: 'watt', solidLinks: 'four' } } as const;
    for (const { name, page, car } of choices) {
      const end = car ? car.link.end : page.base.end;
      const design = choiceDesign(page, car)!;
      const own = locatorOf(axleOf(design, end));
      const demo = bindDemoLocator(own);
      expect(redundant(demo), name).toBe(true);
      if (redundant(own)) expect(demo, name).toBe(own);
      const rig = new SolidRig(solidSpec(withAxle(design, end, { ...patch[demo as keyof typeof patch], upperLinkAngleDeg: Degrees(0) }), end));
      expect(rig.solve({ rollRad: 3 * RAD_PER_DEG, heaveM: 0, bumpM: 0 }).bindM, name).toBeGreaterThan(BIND_FULL_M);
    }
  });

  it('leaves the cars with exactly located axles free of binding', () => {
    for (const { page, car } of choices.filter((c) => c.car && locatorOf(axleOf(c.car.design, c.car.link.end)) !== 'watt4' && locatorOf(axleOf(c.car.design, c.car.link.end)) !== 'panhard4')) {
      const design = choiceDesign(page, car)!;
      const rig = new SolidRig(solidSpec(design, 'R'));
      expect(rig.solve({ rollRad: 4 * RAD_PER_DEG, heaveM: 0.03, bumpM: 0.02 }).bindM, car!.link.car).toBeLessThan(1e-6);
    }
  });

  it('plunges the de Dion half-shafts in heave and bends their joints, within the joints’ limits', () => {
    for (const { page, car } of choices.filter((c) => c.page.id === 'de-dion')) {
      const spec = solidSpec(choiceDesign(page, car)!, 'R');
      const rig = new SolidRig(spec);
      rig.solve({ rollRad: 0, heaveM: 0, bumpM: 0 });
      expect(Math.abs(shaftState(rig, spec)!.plungeM)).toBeLessThan(1e-9);
      rig.solve({ rollRad: 0, heaveM: 0.05, bumpM: 0 });
      const s = shaftState(rig, spec)!;
      expect(Math.abs(s.plungeM)).toBeGreaterThan(0.001);
      expect(Math.abs(s.plungeM)).toBeLessThan(spec.halfshaft!.plungeM[1]);
      expect(s.innerRad / RAD_PER_DEG).toBeGreaterThan(1);
      expect(s.innerRad / RAD_PER_DEG).toBeLessThan(spec.halfshaft!.innerMaxDeg);
    }
    // A live axle has no half-shafts of its own.
    expect(shaftState(new SolidRig(solidSpec(SOLID[0]!.base.design!(), 'R')), solidSpec(SOLID[0]!.base.design!(), 'R'))).toBeNull();
  });

  it('turns in the roll scene with the solid axle drawn and its roll centre where the rig puts it', () => {
    for (const { page, car } of choices) {
      const design = rollDesignOf(page, car);
      const chassis = rollChassis(rollSpec(design, car?.link.car ?? null));
      const s = steadyRoll(chassis, MetresPerS2(0.4 * 9.81));
      expect(s, page.id).not.toBeNull();
      const end = car ? car.link.end : page.base.end;
      const spec = solidSpec(design, end);
      const axle = (e: 'F' | 'R', which: 'front' | 'rear') => {
        const a = axleOf(design, e);
        if (a.layout === 'live-axle' || a.layout === 'de-dion') {
          return { which, solid: { spec: solidSpec(design, e), wheel: solidWheel(a) }, tyre: { freeRadiusM: 0.3, widthM: a.tyreWidthMm / 1000 } };
        }
        const c = designCorner(design, e);
        return { which, corner: resolveCorner(c, factorySetup(c)), barMm: 0 };
      };
      const model = new RollModel({ view: 'rear', chassis, axles: [axle('F', 'front'), axle('R', 'rear')] });
      model.update(s!);
      const rc = model.rollCentres[0]!;
      const rig = new SolidRig(spec).solve({ rollRad: 0, heaveM: 0, bumpM: 0 });
      // The scene's roll centre (from the chassis' tables at the rolled state) within 3 cm of the rig's at design.
      expect(Math.abs(rc.z - rig.left.rcHeight), page.id).toBeLessThan(0.03);
      // The core's roll centre of the chassis at design takes the other wheel's slope too: on the centre line, at the rig's.
      const own = axleRollCentre(chassis, 1, Metres(0), Metres(0), { y: Metres(0), z: Metres(0) })!;
      expect(Math.abs(own.y), page.id).toBeLessThan(1e-6);
      expect(Math.abs(own.z - rig.left.rcHeight), page.id).toBeLessThan(0.01);
      model.dispose();
    }
  });

  it('draws the Alfa 75’s brakes by the differential, not in the wheels', () => {
    const page = SOLID.find((p) => p.id === 'de-dion')!;
    const keysOf = (car: (typeof page.cars)[number] | null): Set<string> => {
      const design = choiceDesign(page, car)!;
      const model = new SolidRigModel({ which: 'rear', spec: solidSpec(design, 'R'), wheel: solidWheel(axleOf(design, 'R')), brakeInboard: brakeInboardAt(design, 'R') });
      const keys = new Set<string>();
      model.group.traverse((o) => {
        if (typeof o.userData.part === 'string') keys.add(o.userData.part);
      });
      for (const k of keys) expect(model.parts[k], k).toBeDefined();
      model.dispose();
      return keys;
    };
    const alfa = page.cars.find((c) => c.link.car === 'alfa-romeo-75')!;
    expect(brakeInboardAt(alfa.design, 'R')).toBe(true);
    const inboard = keysOf(alfa);
    expect(inboard.has('susp.inboard-brake')).toBe(true);
    expect(inboard.has('susp.brake-disc')).toBe(false);
    expect(inboard.has('susp.caliper')).toBe(false);
    const outboard = keysOf(null);
    expect(outboard.has('susp.brake-disc')).toBe(true);
    expect(outboard.has('susp.inboard-brake')).toBe(false);
  });

  it('draws each page’s axle from behind for the table of all suspensions', () => {
    for (const page of SOLID) {
      const spec = solidSpec(page.base.design!(), 'R');
      const svg = solidFrontViewSvg({ spec, rcHeightM: 0.4, radiusM: spec.wheelCentre[2], tyreWidthM: 0.2 }, { width: 150, height: 130, label: page.id });
      expect(svg).toContain('susp-fv-rc');
      expect(svg).toContain('susp-fv-rod');
    }
  });
});
