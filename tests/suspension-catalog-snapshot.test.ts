// What each suspension page shows of its corners, pinned: for the page's own corner and every car, the hardpoints the
// 3D draws, the masses and the tyre the scenes take, the four curves of the travel scene at a few points of the travel
// and the halfshaft's joints. If this fails, visitors get another suspension. Update a snapshot only for an intended
// change (vitest -u) and list it in the commit. Each page has its own file under __snapshots__/suspension-catalog/, so
// pages built in parallel do not touch one file (build order, shared files). A twist-beam page pins its beam (the bush,
// the shear centre, the torsion, its numbers at a few pairs of travels) beside the heave twin its corner scenes take. A
// solid-axle page pins its solid axle as the rig takes it (the rods, the lateral locator, the half-shafts, its numbers at
// a few rig states) beside the corner it compares with.

import { describe, expect, it } from 'vitest';
import { SUSPENSION_PAGES } from '../src/data/suspensions.ts';
import { Metres } from '../src/shared/units.ts';
import { choiceDesign, pageCorner, solidSpec, type PageCar, type SuspensionPage } from '../src/suspension-designer/page-cars.ts';
import { beamSpec } from '../src/suspension-designer/beam-page.ts';
import { newBeamSample, TwistBeamAxle } from '../src/suspension/beam-kinematics.ts';
import { SolidRig } from '../src/suspension/solid-rig.ts';
import type { AxleSpec, SolidAxleLinkage } from '../src/suspension/spec.ts';
import { buildAxle } from '../src/suspension/kinematics.ts';
import type { CornerSpec, Vec3 } from '../src/suspension/spec.ts';
import { camberReversal, CURVE_IDS, curveAt, jointRange, travelCurves } from '../src/suspension/travel-curves.ts';

const r = (v: number, digits = 4): number => Math.round(v * 10 ** digits) / 10 ** digits || 0;
const p = (v: Vec3): number[] => v.map((x) => r(x));
const TRAVELS = [-0.08, -0.04, 0, 0.04, 0.08];

function shown(corner: CornerSpec) {
  const spec = corner.axle;
  const link = spec.linkage;
  const axle = buildAxle(spec);
  const curves = travelCurves(axle);
  const joints = jointRange(axle, 0);
  return {
    layout: spec.layout,
    track: r(spec.track),
    travel: spec.travel,
    wishbones: link.wishbones.map((w) => ({ id: w.id, front: p(w.front), rear: p(w.rear), ball: p(w.ball) })),
    rods: link.rods.map((rod) => ({ id: rod.id, body: p(rod.body), knuckle: p(rod.knuckle), steer: !!rod.steer })),
    strut: link.strut ? { top: p(link.strut.top), lower: p(link.strut.lower), ...(link.strut.damper ? { damper: link.strut.damper } : {}) } : null,
    knuckle: link.knuckle?.kind ?? 'plain',
    wheelCentre: p(spec.wheelCentre),
    spring: { rate: r(spec.spring.rate, 0), body: p(spec.spring.body) },
    halfshaft: spec.halfshaft ? { diffOutput: p(spec.halfshaft.diffOutput), outerJoint: p(spec.halfshaft.outerJoint) } : null,
    sprungKg: r(corner.sprungKg, 2),
    unsprungKg: corner.unsprungKg,
    tyre: corner.tyre,
    tyreRadiusM: corner.tyreRadiusM === null ? null : r(corner.tyreRadiusM),
    curves: Object.fromEntries(CURVE_IDS.map((id) => [id, TRAVELS.map((q) => r(curveAt(curves, id, q), 3))])),
    camberReversal: camberReversal(curves),
    joints: joints && { plungeMm: joints.plunge.map((v) => r(v * 1000, 1)), innerDeg: r(joints.innerDeg, 1), outerDeg: r(joints.outerDeg, 1) },
  };
}

/** A twist beam as its page shows it: the points the 3D draws and its numbers at a few pairs of travels. */
function beamShown(page: SuspensionPage, car: PageCar | null) {
  const design = car?.design ?? page.base.design!();
  const { axle: spec, barMm } = beamSpec(design, car ? car.link.end : page.base.end);
  const axle = new TwistBeamAxle(spec);
  const s = newBeamSample();
  const states = [[0, 0], [0.04, 0], [0.04, 0.04], [0.08, -0.04]].map(([zL, zR]) => {
    axle.measureAt(Metres(zL!), Metres(zR!), 'left', s);
    return { travel: [zL, zR], twistDeg: r((s.beamTwist * 180) / Math.PI, 3), camberDeg: r((s.camber * 180) / Math.PI, 3), toeDeg: r((s.toe * 180) / Math.PI, 3), rcMm: r(s.rcHeight * 1000, 1) };
  });
  return {
    layout: spec.layout,
    track: r(spec.track),
    wheelCentre: p(spec.wheelCentre),
    bush: p(spec.linkage.bush),
    shearCentre: p(spec.linkage.shearCentre),
    torsionNmRad: spec.linkage.torsionNmPerRad,
    barMm,
    spring: { rate: r(spec.spring.rate, 0), body: p(spec.spring.body), wheel: p(spec.spring.wheel as Vec3) },
    states,
  };
}

/** A solid axle as its page shows it: the rods and the locator the 3D draws, and the rig's numbers. */
function solidShown(page: SuspensionPage, car: PageCar | null) {
  const end = car ? car.link.end : page.base.end;
  const spec: AxleSpec<SolidAxleLinkage> = solidSpec(choiceDesign(page, car)!, end);
  const link = spec.linkage;
  const lat = link.lateral;
  const rig = new SolidRig(spec);
  const states = [
    { rollRad: 0.05, heaveM: 0, bumpM: 0 },
    { rollRad: 0.05, heaveM: 0.03, bumpM: 0 },
    { rollRad: 0, heaveM: 0, bumpM: 0.05 },
  ].map((input) => {
    const out = rig.solve(input);
    return {
      travel: out.travel.map((v) => r(v)),
      camberRoad: out.camberRoad.map((v) => r(v, 5)),
      bindMm: r(out.bindM * 1000, 3),
      shiftMm: r(out.left.axleShiftY * 1000, 2),
      rcMm: r(out.left.rcHeight * 1000, 1),
    };
  });
  return {
    layout: spec.layout,
    track: r(spec.track),
    wheelCentre: p(spec.wheelCentre),
    rods: link.rods.map((rod) => ({ id: rod.id, body: p(rod.body), axle: p(rod.knuckle) })),
    lateral: lat.kind === 'panhard' ? { kind: lat.kind, body: p(lat.body), axle: p(lat.axle) } : lat.kind === 'watt' ? { kind: lat.kind, pivot: p(lat.spec.pivotOnAxle) } : lat.kind === 'leaf' ? { kind: lat.kind, seat: p(lat.spec.axleSeat), rateNmm: r(lat.spec.rateNmm, 2) } : { kind: lat.kind },
    spring: { rate: r(spec.spring.rate, 0) },
    halfshaft: spec.halfshaft ? { diffOutput: p(spec.halfshaft.diffOutput), outerJoint: p(spec.halfshaft.outerJoint) } : null,
    states,
  };
}

describe.each(SUSPENSION_PAGES.map((page) => [page.id, page] as const))('the suspension page %s', (id, page) => {
  it('shows its corners as pinned', async () => {
    const corners = Object.fromEntries(
      [null, ...page.cars].map((car) => [
        car?.link.car ?? 'page',
        page.beam
          ? { beam: beamShown(page, car), heaveTwin: shown(pageCorner(page, car)) }
          : page.solid
            ? { solid: solidShown(page, car), comparison: shown(pageCorner(page, car)) }
            : shown(pageCorner(page, car)),
      ]),
    );
    // Arrays of numbers on one line each, so a changed point reads as one line of the diff.
    const text = JSON.stringify(corners, null, 1).replace(/\[\s+([^[\]{}]*?)\s+\]/g, (_m, inner: string) => `[${inner.replace(/\s+/g, ' ')}]`);
    await expect(text).toMatchFileSnapshot(`./__snapshots__/suspension-catalog/${id}.json`);
  });
});
