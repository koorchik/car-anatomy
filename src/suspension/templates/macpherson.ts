// MacPherson strut corner on the measured hardpoints of a compact front-wheel-drive car.
//
// Source: Iwatsuki, «Kinematic Analysis and Design of Suspension-steering Mechanisms for Vehicles», JTEKT Engineering
// Journal 1019E (2023), Table 1, https://www.jtekt.co.jp/e/engineering-journal/assets/1019/1019e_02.pdf. «The values
// shown are actual measurement values for a mechanism in a given compact FF vehicle»; the car is not named. Right
// front wheel, mm, +x to the right, +y forward, z up, origin midway between the front wheel centres at straight-line
// travel. Camber and toe are zero at straight-line travel (same page). P_SA is the revolute pair at the base of the
// arm and K_SA its axis; L_S = |P_KP − P_SA| = 387.86 is the arm length, L_T = 414.38 the tie-rod length.
//
// Not in the paper, so typical geometry here, marked as such where the page shows it: the wheel centre height, the
// second bush of the arm (any point on the published axis gives the same motion), the spring seats, the bump stop,
// the end stops, and the halfshaft.
//
// Knuckle variants on the same strut, arm and rack. A split steering axis (Honda dual-axis, Ford RevoKnuckle) leaves
// the strut, the arm and the lower joint where JTEKT has them, now on a strut carrier, and hangs the wheel on a second
// knuckle that turns in the carrier about its own axis, nearer the wheel: Ford's RevoKnuckle slides (Ford Research &
// Advanced Engineering, Aachen, 2004, slides 5, 11, 13) put the plain Focus or Mondeo knuckle's kingpin offset at
// 50–75 mm and the RevoKnuckle's at 20–30 mm, carried in the carrier on a ball joint above and a roller bearing below,
// the carrier on the lower arm by a sleeve joint. Honda publishes no figure for the Civic Type R (its page says only
// that rigid parts separate the steering axis from the damper axis); half the plain offset is an estimate. It sits
// inside the 30–40 mm (KPI 4–14°) of Honda's patent US8205900B1 for a strut with its own steering axis, primary, but
// that patent is not confirmed to be the FK8's design. The rest is typical: the axis's KPI, its bearings' heights,
// and the carrier's hold, the sleeve joint taken as turning about the arm's axis.
//
// A rear strut (Porsche 718 Boxster and Cayman, stage C8c) is the same corner unsteered and mirrored fore and aft about
// the wheel centre: the tie rod becomes a toe link whose inner end is fixed to the body, behind the axle. Mirroring the
// whole corner, not the rod alone, keeps JTEKT's measured kinematics with the sign of toe turned: where the front toes
// out as the wheel rises, the rear toes in by as much, the roll understeer a rear axle is laid out for (the outer rear
// wheel steers into the turn). The side view turns too: the front's anti-dive becomes anti-lift and anti-squat at the
// rear, where the front strut left in place would give pro-lift and pro-squat. Moving the rod alone behind an unmirrored
// corner gives the toe-in, but out of line with the knuckle's arc: three times the toe curve's bend. Porsche publishes
// no hardpoints for its rear axle, so this is typical geometry, as the front is for any car but JTEKT's.

import { Degrees, G, Hertz, Kilograms, Metres, MetresPerS, NewtonSecondsPerMetre, NewtonsPerMetre } from '../../shared/units.ts';
import type { AxleSpec, CornerSpec, KnuckleKind, SplitKnuckle, StrutDamper, Vec3 } from '../spec.ts';
import { add, cross, dist, dot, scale, sub, unit } from '../vec.ts';
import { TYRE_VERTICAL, TYRE_FILES } from '../../vehicle/tyre-data.ts';
import { dampingFromZeta } from '../forces.ts';
import { CornerSolver } from '../solve.ts';

type Mm = readonly [number, number, number];

/** Table 1 as printed. @source suspension/jtekt-corner */
export const JTEKT_TABLE1 = {
  wheelCentre: [730.0, 0.0, 0.0] as Mm,
  armPivot: [350.0, 220.0, -68.0] as Mm,
  armAxis: [0.0324, 0.9947, -0.0972] as Mm,
  strutUpper: [560.0, -57.0, 470.0] as Mm,
  strutBottom: [590.0, -5.0, 54.0] as Mm,
  kingpinLower: [680.0, 17.0, -86.0] as Mm,
  rackCentre: [0.0, 77.0, 48.0] as Mm,
  tieRodInner: [280.0, 77.0, 48.0] as Mm,
  tieRodOuter: [690.0, 120.0, 6.0] as Mm,
  trackMm: 1460.0,
  wheelbaseMm: 2500.0,
  tieRodMm: 414.38,
  armMm: 387.86,
} as const;

/** The paper's right-front point (mm) as an ISO 8855 left-corner point (m), the wheel centre `h` above the road. */
export const fromJtekt = (p: Mm, h: Metres): Vec3 => [p[1] / 1000, p[0] / 1000, p[2] / 1000 + h];

/** A point or direction as it is on a steered strut, or mirrored fore and aft (x = 0 is the wheel centre's) for a rear
 *  one. */
const aft = (p: Vec3, steered: boolean): Vec3 => (steered ? p : [-p[0], p[1], p[2]]);

export interface MacphersonIntent {
  /** Wheel centre height above the road at design ride height, m: the loaded radius of the tyre. */
  wheelCentreZM: Metres;
  /** The knuckle: 'plain' as measured (the default), or a split steering axis. */
  knuckle?: KnuckleKind;
  /** Split axis only: kingpin offset at the hub (m, inboard) and KPI (degrees); defaults per variant. */
  kingpinOffsetM?: Metres;
  kpiDeg?: Degrees;
  /** False for a rear strut: the tie rod is a toe link fixed to the body, behind the axle (plain knuckle only). Default
   *  true. */
  steered?: boolean;
  /** The damper in the strut: conventional (the default) or inverted. Drawing and cards only. */
  damper?: StrutDamper;
}

/**
 * Kingpin offset at the hub of the plain JTEKT knuckle, m: where its steering axis (lower ball joint to strut top)
 * passes at wheel-centre height, inboard of the wheel centre. 68.6 mm, inside Ford's 50–75 mm for a plain strut.
 */
export function jtektKingpinOffsetM(): Metres {
  const J = JTEKT_TABLE1;
  const t = (J.wheelCentre[2] - J.kingpinLower[2]) / (J.strutUpper[2] - J.kingpinLower[2]);
  const x = J.kingpinLower[0] + t * (J.strutUpper[0] - J.kingpinLower[0]);
  return Metres((J.wheelCentre[0] - x) / 1000);
}

/** Defaults of the split axes: kingpin offset at the hub, KPI, and how far the axis's bearings sit below and above the
 *  wheel centre (inside the rim), m. @source suspension/split-knuckle */
export const SPLIT_KNUCKLE_DEFAULTS: Record<Exclude<KnuckleKind, 'plain'>, { kingpinOffsetM: Metres; kpiDeg: Degrees; belowM: Metres; aboveM: Metres }> = {
  // Ford: 20–30 mm (primary, the slides); KPI and bearing heights typical.
  revoknuckle: { kingpinOffsetM: Metres(0.025), kpiDeg: Degrees(8), belowM: Metres(0.09), aboveM: Metres(0.12) },
  // Half the plain strut's offset: not published by Honda for the car, unverified (within its patent's 30–40 mm).
  // KPI and bearing heights typical.
  'dual-axis': { kingpinOffsetM: Metres(jtektKingpinOffsetM() / 2), kpiDeg: Degrees(8), belowM: Metres(0.09), aboveM: Metres(0.12) },
};

/** Wheel travel from design to the bump stop, m: the plan's figure for the bump scene, typical.
 *  @source suspension/travel-range */
export const BUMP_STOP_TRAVEL_M = 0.08;

/** The JTEKT corner as an axle of the site. Coefficients of the spring and damper are filled by the corner below.
 *  @source suspension/jtekt-corner */
export function macphersonJtekt(intent: MacphersonIntent): AxleSpec {
  const h = intent.wheelCentreZM;
  const J = JTEKT_TABLE1;
  const kind = intent.knuckle ?? 'plain';
  const steered = intent.steered ?? true;
  if (!steered && kind !== 'plain') throw new Error('A split steering axis belongs to a steered strut');
  const at = (p: Mm): Vec3 => aft(fromJtekt(p, h), steered);
  const wc = at(J.wheelCentre);
  const pivot = at(J.armPivot);
  const axis = aft(unit([J.armAxis[1], J.armAxis[0], J.armAxis[2]]), steered);
  const top = at(J.strutUpper);
  const lower = at(J.strutBottom);
  const ball = at(J.kingpinLower);
  // The second bush: 0.35 m back along the published axis (ahead of the pivot on the mirrored rear corner). Drawing
  // only; the motion is the same for any point on it.
  const secondBush = add(pivot, scale(axis, -0.35));
  // `front` is the bush further forward.
  const [frontBush, rearBush] = steered ? [pivot, secondBush] : [secondBush, pivot];
  const split = kind === 'plain' ? null : splitAxis(kind, intent, wc, ball, top, axis);
  // Outer CV joint: the point of the hub axis nearest the steering axis, where designers put it to keep the plunge
  // small while steering. The inner joint 0.25 m from the car's centre line, level with it: an estimate.
  const outer = split
    ? nearestOnLine(wc, [0, 1, 0], split.knuckle.axisLower, unit(sub(split.knuckle.axisUpper, split.knuckle.axisLower)))
    : nearestOnLine(wc, [0, 1, 0], ball, unit(sub(top, ball)));
  const diffOutput: Vec3 = [outer[0], 0.25, outer[2]];
  const spec: AxleSpec = {
    layout: 'macpherson',
    track: Metres(J.trackMm / 1000),
    linkage: {
      kind: 'links',
      wishbones: [{ id: 'lower-arm', front: frontBush, rear: rearBush, ball, part: 'susp.lower-arm' }],
      rods: [
        {
          // Where JTEKT measured it on every knuckle. Moved outboard with a split axis, the steering arm's joint would
          // sit 4 mm outboard of the wheel's centre plane, 120 mm from the hub axis: inside the brake disc.
          id: steered ? 'tie-rod' : 'toe-link',
          body: at(J.tieRodInner),
          knuckle: at(J.tieRodOuter),
          part: steered ? 'susp.tie-rod' : 'susp.toe-link',
          steer: steered,
        },
      ],
      strut: { top, lower, ...(intent.damper === 'inverted' ? { damper: 'inverted' as const } : {}) },
      ...(split ? { knuckle: split.knuckle } : {}),
    },
    wheelCentre: wc,
    spinAxis: [0, 1, 0],
    spring: {
      kind: 'coil',
      rate: NewtonsPerMetre(25000),
      progressive: null,
      body: top,
      wheel: 'strut',
      // Upper seat under the top mount bearing, lower seat on the strut tube: typical, for the drawing and the perch.
      strutSeats: { upperM: Metres(0.03), lowerM: Metres(0.15) },
    },
    damper: {
      kind: 'passive',
      body: top,
      wheel: 'strut',
      compression: NewtonSecondsPerMetre(0),
      rebound: NewtonSecondsPerMetre(0),
      // Knee at 0.1 m/s: between the body-control and the bump bands of rod speed (NT Tyres guide), an estimate.
      kneeMs: MetresPerS(0.1),
      highRatio: 0.5,
      strokeM: Metres(0.2),
    },
    bumpStop: {
      // Set below: the strut's shortening over the first BUMP_STOP_TRAVEL_M of wheel travel.
      gapM: Metres(0),
      lengthM: Metres(0.06),
      // Ten times the 25 N/mm spring in stiffness after 20 mm of squeeze: k·(1 + 3·(20/24)²) = 250 N/mm. Illustrative,
      // as the plan has it (Chalmers: bump stops sized for 3.5–4 g).
      rate: NewtonsPerMetre(81000),
    },
    driven: true,
    diff: 'body',
    halfshaft: {
      diffOutput,
      outerJoint: outer,
      inner: 'tripod',
      outer: 'fixed-ball',
      // GKN, by a search excerpt of the «Spidan» brochure: tripod GI up to 23° and 50 mm of plunge, fixed AC 47°.
      innerMaxDeg: Degrees(23),
      outerMaxDeg: Degrees(47),
      plungeM: [Metres(-0.025), Metres(0.025)],
      diameterM: Metres(0.024),
    },
    travel: { bumpM: Metres(0.14), droopM: Metres(0.1) },
  };
  spec.bumpStop.gapM = Metres(dist(top, lower) - strutLengthAt(spec, Metres(BUMP_STOP_TRAVEL_M)));
  return spec;
}

/**
 * The split steering axis of a dual-axis or RevoKnuckle strut on the JTEKT corner: KPI and kingpin offset at the hub
 * from the intent, the plain axis's caster, through the plain axis's x at hub height; its bearings below and above the
 * wheel centre. The carrier's hold turns about the lower arm's axis.
 */
function splitAxis(
  kind: Exclude<KnuckleKind, 'plain'>,
  intent: MacphersonIntent,
  wc: Vec3,
  ball: Vec3,
  top: Vec3,
  armAxis: Vec3,
): { knuckle: SplitKnuckle } {
  const d = SPLIT_KNUCKLE_DEFAULTS[kind];
  const offset = intent.kingpinOffsetM ?? d.kingpinOffsetM;
  const kpi = ((intent.kpiDeg ?? d.kpiDeg) * Math.PI) / 180;
  const plain = unit(sub(top, ball));
  const h = wc[2];
  const plainAt = (z: number): Vec3 => add(ball, scale(plain, (z - ball[2]) / plain[2]));
  const caster = Math.atan2(-plain[0], plain[2]);
  const dir = unit([-Math.tan(caster), -Math.tan(kpi), 1]);
  const hub: Vec3 = [plainAt(h)[0], wc[1] - offset, h];
  const at = (z: number): Vec3 => add(hub, scale(dir, (z - h) / dir[2]));
  const strutAxis = unit(sub(top, fromJtekt(JTEKT_TABLE1.strutBottom, Metres(h))));
  return {
    knuckle: {
      kind,
      axisLower: at(h - d.belowM),
      axisUpper: at(h + d.aboveM),
      hold: { body: armAxis, carrier: unit(cross(strutAxis, armAxis)) },
      carrierPart: 'susp.strut-carrier',
      knucklePart: 'susp.steering-knuckle',
    },
  };
}

/** Length of the strut (top mount to the strut's lower point) at `travel`, by a direct solve.
 *  @source suspension/jtekt-corner */
export function strutLengthAt(spec: AxleSpec, travel: Metres): Metres {
  const strut = spec.linkage.strut!;
  const solver = new CornerSolver(spec);
  const pose = CornerSolver.identity();
  const res = solver.solve(pose, travel, 0, 40);
  if (!res.ok) throw new Error(`The strut does not reach ${travel} m of travel: ${res.worst}`);
  const p = [0, 0, 0];
  solver.carrierPoint(pose, strut.lower, p);
  const shift = strut.topShift ?? [0, 0, 0];
  return Metres(dist(add(strut.top, shift), [p[0]!, p[1]!, p[2]!]));
}

/** The point on line (p, d) nearest to line (q, e). */
function nearestOnLine(p: Vec3, d: Vec3, q: Vec3, e: Vec3): Vec3 {
  const w = sub(p, q);
  const a = dot(d, d);
  const b = dot(d, e);
  const c = dot(e, e);
  const den = a * c - b * b;
  const s = (b * dot(e, w) - c * dot(d, w)) / den;
  return add(p, scale(d, s));
}

/**
 * The corner of the macpherson page: the JTEKT linkage on the street tyre with a typical compact car over it. The
 * masses and the spring are the reference quarter car of the research (400 and 40 kg, about 22 kN/m at the wheel,
 * docs/research/suspensions.md), not the JTEKT car's, which the paper does not give. The damper is the «comfort»
 * preset, ζ = 0.25 (OptimumG).
 * @source suspension/jtekt-corner
 */
export function jtektCorner(): CornerSpec {
  const sprungKg = 400;
  const unsprungKg = 40;
  const tyre = TYRE_FILES[TYRE_VERTICAL.street];
  const loadedRadius = tyre.freeRadiusM - ((sprungKg + unsprungKg) * G) / tyre.ktNm;
  const axle = macphersonJtekt({ wheelCentreZM: Metres(loadedRadius) });
  // The «comfort» preset at the corner's ride frequency. The wheel rate counts the preload through the rising motion
  // ratio (F·dmr/dq), as resolveCorner does.
  const h = 0.001;
  const [up, mid, down] = [strutLengthAt(axle, Metres(h)), strutLengthAt(axle, Metres(0)), strutLengthAt(axle, Metres(-h))];
  const mr = (down - up) / (2 * h);
  const dmr = -(up - 2 * mid + down) / (h * h);
  const wheelRate = axle.spring.rate * mr * mr + ((sprungKg * G) / mr) * dmr;
  const rideRate = (wheelRate * tyre.ktNm) / (wheelRate + tyre.ktNm);
  const c = dampingFromZeta(0.25, Hertz(Math.sqrt(rideRate / sprungKg) / (2 * Math.PI)), Kilograms(sprungKg), mr);
  axle.damper = { ...axle.damper, compression: c.compression, rebound: c.rebound, highRatio: c.highRatio };
  return { axle, sprungKg: Kilograms(sprungKg), unsprungKg: Kilograms(unsprungKg), tyre: 'street', tyreRadiusM: null };
}
