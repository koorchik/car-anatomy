// The twist-beam page (stage P6a): the beam visibly twists in 3D under a one-wheel bump and only turns when both
// wheels rise; the roll centre moves with the beam's place from the trailing arms' (on the road) to the beam's height;
// the page's corner is the beam's heave twin, which moves the wheel exactly as the beam does when both wheels rise; the
// page has its own scenes and its cars are designs; the roll scene draws the beam whole.

import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { pageCar, suspensionPage } from '../src/data/suspensions.ts';
import { axleFrame } from '../src/scene/suspension/axle-model.ts';
import { TwistBeamModel } from '../src/scene/suspension/twist-beam-model.ts';
import { G, Metres, MetresPerS2 } from '../src/shared/units.ts';
import { newBeamSample, TwistBeamAxle } from '../src/suspension/beam-kinematics.ts';
import { buildAxle, newCornerSample } from '../src/suspension/kinematics.ts';
import { steadyRoll } from '../src/suspension/roll.ts';
import { factorySetup, resolveCorner } from '../src/suspension/setup.ts';
import { TWIST_BEAM_TYPICAL, twistBeamAxle } from '../src/suspension/templates/twist-beam.ts';
import { beamAt, beamIntent, beamSpec, heaveTwin, rollCentreByBeamPos, withBeamPos } from '../src/suspension-designer/beam-page.ts';
import { axleOf } from '../src/suspension-designer/design.ts';
import { carName, designCorner, TYPICAL_FWD_TWIST } from '../src/suspension-designer/page-cars.ts';
import { ROLL_HOT_HATCH, rollChassis, rollSpec } from '../src/suspension-designer/roll-cars.ts';
import { beamChartSvg, beamRearSvg } from '../src/ui/suspensions/beam-svg.ts';
import { sceneOn, scenesOf } from '../src/ui/suspensions/scenes.ts';

const WHEEL = { rimRadiusM: 0.1905, rimWidthM: 0.17, tyreWidthM: 0.205 };

/** The beam model of the typical template at a place, posed at travels. */
function posed(beamPos: number, zL: number, zR: number): TwistBeamModel {
  const m = new TwistBeamModel({ which: 'rear', spec: twistBeamAxle({ ...TWIST_BEAM_TYPICAL, beamPos }), wheel: WHEEL, barMm: 24, construction: true });
  const f = axleFrame();
  f.travel[0] = zL;
  f.travel[1] = zR;
  m.update(f);
  return m;
}

/**
 * How far the beam's section has turned about the car's width at scene x (ISO y), rad: the chord from the back to the
 * front of its top, carried as the model carries the beam, against the same chord at design.
 */
function sectionTurn(m: TwistBeamModel, x: number): number {
  const S = m.spec.linkage.shearCentre;
  const front = m.beamPointAt(new THREE.Vector3(x, S[2] * 10 + 0.3, S[0] * 10 + 0.5));
  const back = m.beamPointAt(new THREE.Vector3(x, S[2] * 10 + 0.3, S[0] * 10 - 0.5));
  // Scene z is ISO x (forward), scene y is up: nose up is positive.
  return Math.atan2(front.y - back.y, front.z - back.z);
}

describe('the twist beam in 3D', () => {
  it('twists under a bump on one wheel: the ends of the beam turn apart by the solver’s twist, evenly along it', () => {
    const m = posed(0.35, 0.06, 0);
    const half = m.beamHalfM * 10;
    const left = sectionTurn(m, half);
    const right = sectionTurn(m, -half);
    const middle = sectionTurn(m, 0);
    // Several degrees at 60 mm: seen at a glance.
    expect(Math.abs(m.twist)).toBeGreaterThan((5 * Math.PI) / 180);
    // The two ends differ by the twist, and the middle is half way (the even twist drawn along the beam, to first order).
    expect(Math.abs(left - right)).toBeCloseTo(Math.abs(m.twist), 2);
    expect(middle).toBeCloseTo((left + right) / 2, 3);
    m.dispose();
  });

  it('only turns with the arms when both wheels rise together', () => {
    const m = posed(0.35, 0.06, 0.06);
    const half = m.beamHalfM * 10;
    expect(m.twist).toBeCloseTo(0, 12);
    expect(sectionTurn(m, half)).toBeCloseTo(sectionTurn(m, -half), 9);
    expect(Math.abs(sectionTurn(m, 0))).toBeGreaterThan(0.05);
    m.dispose();
  });

  it('puts both wheels where the solver does, the right one mirrored', () => {
    const m = posed(0.6, 0.05, -0.03);
    const a = m.anchors();
    const zW = m.spec.wheelCentre[2];
    expect(a['left.wheelCentre']!.y / 10).toBeCloseTo(zW + 0.05, 6);
    expect(a['right.wheelCentre']!.y / 10).toBeCloseTo(zW - 0.03, 6);
    expect(a['left.wheelCentre']!.x).toBeGreaterThan(0);
    expect(a['right.wheelCentre']!.x).toBeLessThan(0);
    m.dispose();
  });

  it('has a card for every part it tags, the bar inside the beam only when it has one', () => {
    for (const bar of [true, false]) {
      const m = new TwistBeamModel({ which: 'rear', spec: twistBeamAxle(TWIST_BEAM_TYPICAL), wheel: WHEEL, barMm: bar ? 24 : 0 });
      const keys = new Set<string>();
      m.group.traverse((o) => {
        if (typeof o.userData.part === 'string') keys.add(o.userData.part);
      });
      for (const k of keys) expect(m.parts[k], k).toBeDefined();
      expect(keys.has('susp.twist-beam-bar')).toBe(bar);
      expect(keys.has('susp.twist-beam')).toBe(true);
      m.dispose();
    }
  });
});

describe('the beam’s place along the arms', () => {
  const spec = beamSpec(TYPICAL_FWD_TWIST, 'R').axle;
  const steps = Array.from({ length: 21 }, (_, i) => i / 20);
  const rc = rollCentreByBeamPos(spec, steps);

  it('moves the roll centre from the trailing arms’ on the road to the beam’s height, rising all the way', () => {
    expect(Math.abs(rc[0]!)).toBeLessThan(0.005);
    expect(rc[20]!).toBeCloseTo(spec.wheelCentre[2], 2);
    for (let i = 1; i < rc.length; i++) expect(rc[i]!).toBeGreaterThan(rc[i - 1]!);
  });

  it('moves only the shear centre, and reads back the design it came from', () => {
    const i = beamIntent(spec);
    expect(i.beamPos).toBeCloseTo(axleOf(TYPICAL_FWD_TWIST, 'R').beamPos, 12);
    const moved = beamAt(spec, 0.8);
    expect(moved.linkage.bush).toEqual(spec.linkage.bush);
    expect(moved.wheelCentre).toEqual(spec.wheelCentre);
    expect(beamIntent(moved).beamPos).toBeCloseTo(0.8, 12);
    // The designer builds the same beam from the design with the beam moved there.
    const designed = beamSpec(withBeamPos(TYPICAL_FWD_TWIST, 'R', 0.8), 'R').axle;
    expect(designed.linkage.shearCentre[0]).toBeCloseTo(moved.linkage.shearCentre[0], 9);
    expect(designed.linkage.shearCentre[2]).toBeCloseTo(moved.linkage.shearCentre[2], 9);
  });
});

describe('the twist-beam page', () => {
  const page = suspensionPage('twist-beam')!;

  it('is a beam page with its own scenes, opening on the beam’s travel', () => {
    expect(page.beam).toBe(true);
    expect(scenesOf('beam')).toEqual(['travel', 'roll', 'pitch', 'steering']);
    expect(sceneOn('bump', 'beam')).toBe('travel');
    expect(sceneOn('steering', 'beam')).toBe('steering');
    expect(sceneOn('roll', 'beam')).toBe('roll');
    expect(sceneOn('bump', 'corner')).toBe('bump');
  });

  it('lends the corner scenes the beam’s heave twin, whose wheel moves as the beam’s does when both wheels rise', () => {
    for (const car of [null, ...page.cars]) {
      const design = car?.design ?? page.base.design!();
      const end = car?.link.end ?? page.base.end;
      const beam = new TwistBeamAxle(beamSpec(design, end).axle);
      const twin = buildAxle(designCorner(heaveTwin(design, end), end).axle);
      const b = newBeamSample();
      const c = newCornerSample();
      for (const q of [-0.06, 0.05]) {
        beam.measureAt(Metres(q), Metres(q), 'left', b);
        twin.measureAt(Metres(q), c);
        expect(c.wheelX, `${car?.link.car ?? 'page'} at ${q}`).toBeCloseTo(b.wheelX, 6);
        expect(c.camber).toBeCloseTo(b.camber, 9);
      }
    }
  });

  it('has the Tavria with its Ukrainian name and its engine, and two Golfs', () => {
    const tavria = pageCar(page, 'zaz-1102')!;
    expect(carName(tavria)).toBe('ЗАЗ-1102 «Таврія»');
    expect(tavria.link.engine).toBe('i4/zaz-1102-memz-245');
    expect(axleOf(tavria.design, 'R').trackMm).toBe(1306);
    expect(tavria.design.wheelbaseMm).toBe(2320);
    expect(axleOf(tavria.design, 'R').barMm).toBe(0);
    expect(page.cars.map((c) => c.link.car)).toEqual(['vw-golf-7-12-tsi', 'vw-golf-3', 'zaz-1102']);
  });

  it('draws the roll centre curve and the axle from behind', () => {
    const chart = beamChartSvg([0, 50, 100, 150, 200], 0.5, 300, 300, 130);
    expect(chart).toContain('<polyline');
    expect(chart).toContain('susp-fv-rc');
    const w = { y: 0.7, z: 0.3, camber: -0.02, cy: 0.7, cz: 0 };
    const rear = beamRearSvg({ left: w, right: { ...w, y: -0.7, cy: -0.7 }, beam: [[0.62, 0.3], [-0.62, 0.3]], rcM: 0.12, radiusM: 0.3, tyreWidthM: 0.2, trackM: 1.4 }, 160, 120);
    expect(rear.match(/<polygon/g)).toHaveLength(2);
    expect(rear).toContain('susp-fv-rc');
  });
});

describe('the roll scene with a twist beam', () => {
  const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });

  it('draws the hot hatch’s twist beam whole, with its roll centre above the road', async () => {
    const { RollModel } = await import('../src/scene/suspension/roll-model.ts');
    const design = ROLL_HOT_HATCH;
    expect(axleOf(design, 'R').layout).toBe('twist-beam');
    const chassis = rollChassis(rollSpec(design, null));
    const { axle: spec, barMm } = beamSpec(design, 'R');
    const a = axleOf(design, 'R');
    const model = new RollModel({
      view: 'rear',
      chassis,
      axles: [
        { which: 'front', corner: resolveCorner(designCorner(design, 'F'), factorySetup(designCorner(design, 'F'))), barMm: 22 },
        { which: 'rear', beam: { spec, barMm, body: false, wheel: WHEEL }, tyre: { freeRadiusM: (a.rimIn * 0.0254) / 2 + (a.tyreWidthMm * a.tyreAspect) / 1e5, widthM: a.tyreWidthMm / 1000 } },
      ],
    });
    const s = steadyRoll(chassis, MetresPerS2(0.6 * G))!;
    model.update(s);
    const parts = new Set<string>();
    model.group.traverse((o) => {
      if (typeof o.userData.part === 'string') parts.add(o.userData.part);
    });
    // In the axle's space, as an independent axle's parts are (a chassis has one dictionary for both axles).
    expect(parts.has('susp.rear.twist-beam')).toBe(true);
    // The roll centre of the rear axle stands above the road, near the beam's own at rest.
    const rc = model.rollCentres[0]!;
    expect(rc.z).toBeGreaterThan(0.05);
    expect(rc.z).toBeLessThan(0.2);
    model.dispose();
  });
});
