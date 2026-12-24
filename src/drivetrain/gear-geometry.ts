// Involute gear geometry in the transverse plane (ISO 21771 form, docs/research/gearboxes.md §2.1–2.2): transverse
// module and pressure angle, the helix angle that a shared centre distance leaves, the working pressure angle with
// profile shift, contact ratios, the undercut limit, the tooth outline and the mesh phase.
//
// A helical pair meshes in every transverse section like a spur pair with the transverse module and pressure angle,
// so the outline, the phase and the interference check work in that section.
//
// Lengths are millimetres, angles inside are radians; the inputs that mirror GearDef are degrees.
// Angles around a gear follow kinematics.ts: clockwise from +Y, seen from the front. A gear angle θ is where the
// centre of tooth 0 points, and a member turning positive increases it.

import { Degrees, Millimetres, RAD_PER_DEG, Radians } from '../shared/units.ts';

const TAU = Math.PI * 2;

/** Addendum and dedendum of the basic rack, in modules (ISO 53 profile A). @source gearboxes/basic-rack */
export const ADDENDUM = 1;
/** @source gearboxes/basic-rack */
export const DEDENDUM = 1.25;
/**
 * Addendum of a ring gear, in modules: shorter than the rack's, as internal gears are commonly cut, so that the ring's
 * tips stay clear of a small planet's flank below its base circle (involute interference of internal pairs).
 * @source gearboxes/ring-addendum
 */
export const RING_ADDENDUM = 0.8;
/** Root fillet radius of the basic rack, in modules. @source gearboxes/basic-rack */
export const ROOT_FILLET = 0.38;
/** Undercut shallower than this, in modules, is below grinding tolerance and does not count. @source gearboxes/undercut */
export const UNDERCUT_TOLERANCE = 0.01;

/** inv α = tan α − α. @source gearboxes/involute-pair */
export const involute = (alpha: Radians): number => Math.tan(alpha) - alpha;

/** The angle whose involute is `value` (Newton from a cube-root start; converges in a few steps). @source gearboxes/involute-pair */
export function inverseInvolute(value: number): Radians {
  if (value <= 0) return Radians(0);
  let a = Math.cbrt(3 * value);
  for (let i = 0; i < 50; i++) {
    const t = Math.tan(a);
    const step = (t - a - value) / (t * t);
    a -= step;
    if (Math.abs(step) < 1e-15) break;
  }
  return Radians(a);
}

/** Transverse module and pressure angle of a helical gear. @source gearboxes/involute-pair */
export function transverse(module: Millimetres, helixDeg: Degrees, pressureAngleDeg: Degrees): { mt: Millimetres; alphaT: Radians } {
  const beta = helixDeg * RAD_PER_DEG;
  return { mt: Millimetres(module / Math.cos(beta)), alphaT: Radians(Math.atan(Math.tan(pressureAngleDeg * RAD_PER_DEG) / Math.cos(beta))) };
}

/**
 * Working centre distance of a pair, mm; for an internal pair `teeth2` is the ring. With a profile shift sum the pair
 * runs at the working pressure angle α_wt: inv α_wt = inv α_t + 2 tan α_n·Σx/Σz.
 * @source gearboxes/involute-pair
 */
export function centreDistance(
  module: Millimetres, teeth1: number, teeth2: number, helixDeg: Degrees, pressureAngleDeg: Degrees, shiftSum = 0, internal = false,
): Millimetres {
  const { mt, alphaT } = transverse(module, helixDeg, pressureAngleDeg);
  const zSum = internal ? teeth2 - teeth1 : teeth1 + teeth2;
  const reference = (mt * zSum) / 2;
  if (shiftSum === 0) return Millimetres(reference);
  if (internal) throw new Error('profile shift of internal pairs comes with the planetary stage');
  const alphaWt = inverseInvolute(involute(alphaT) + (2 * Math.tan(pressureAngleDeg * RAD_PER_DEG) * shiftSum) / zSum);
  return Millimetres((reference * Math.cos(alphaT)) / Math.cos(alphaWt));
}

/**
 * The helix angle at which a pair with this module, these teeth and this shift sum runs at the centre distance `a`,
 * degrees. The working centre distance grows monotonically with the helix, so bisection finds it to rounding.
 * Returns NaN when no angle up to 60° fits (the teeth are too many for the centre distance, or too few).
 * @source gearboxes/involute-pair
 */
export function helixForCentre(a: Millimetres, module: Millimetres, teeth1: number, teeth2: number, pressureAngleDeg: Degrees, shiftSum = 0): Degrees {
  if (shiftSum === 0) {
    const c = (module * (teeth1 + teeth2)) / (2 * a);
    return c > 1 || c < Math.cos(60 * RAD_PER_DEG) ? Degrees(NaN) : Degrees(Math.acos(c) / RAD_PER_DEG);
  }
  const at = (deg: number) => centreDistance(module, teeth1, teeth2, Degrees(deg), pressureAngleDeg, shiftSum);
  let lo = 0;
  let hi = 60;
  // A spur pair whose shift sum was solved for this centre (shiftSumForCentre) spans it at 0° to a rounding hair, on
  // either side: it is spur, not NaN or a helix of a millionth of a degree.
  if (Math.abs(at(lo) - a) <= 1e-9 * a) return Degrees(0);
  if (at(lo) > a || at(hi) < a) return Degrees(NaN);
  for (let i = 0; i < 200 && hi - lo > 1e-13; i++) {
    const mid = (lo + hi) / 2;
    if (at(mid) < a) lo = mid;
    else hi = mid;
  }
  return Degrees((lo + hi) / 2);
}

/** The profile shift sum that makes a pair run at the working centre distance `a`. @source gearboxes/involute-pair */
export function shiftSumForCentre(a: Millimetres, module: Millimetres, teeth1: number, teeth2: number, helixDeg: Degrees, pressureAngleDeg: Degrees): number {
  const { mt, alphaT } = transverse(module, helixDeg, pressureAngleDeg);
  const zSum = teeth1 + teeth2;
  const reference = (mt * zSum) / 2;
  const alphaWt = Math.acos((reference * Math.cos(alphaT)) / a);
  return ((involute(Radians(alphaWt)) - involute(alphaT)) * zSum) / (2 * Math.tan(pressureAngleDeg * RAD_PER_DEG));
}

/**
 * Undercut by the generating rack: it cuts into the flank root when (h_a − x)·m_n > r·sin²α_t, i.e. when
 * x < x_min = 1 − z·sin²α_t/(2 cos β). For a spur gear at 20° that is z < 2/sin²20° ≈ 17.1. `depth` is in modules.
 * @source gearboxes/undercut
 */
export function undercut(teeth: number, shift: number, helixDeg: Degrees, pressureAngleDeg: Degrees): { minShift: number; depth: number; undercut: boolean } {
  const { alphaT } = transverse(Millimetres(1), helixDeg, pressureAngleDeg);
  const minShift = ADDENDUM - (teeth * Math.sin(alphaT) ** 2) / (2 * Math.cos(helixDeg * RAD_PER_DEG));
  const depth = Math.max(0, minShift - shift);
  return { minShift, depth, undercut: depth > UNDERCUT_TOLERANCE };
}

/** The shape of one gear, everything in the transverse plane. */
export interface GearGeometry {
  teeth: number;
  /**
   * A ring gear with its teeth inside: the tip circle `ra` is then the inner one and the root circle `rf` the outer
   * one, and the tooth widens toward the root (halfToothAngle).
   */
  internal?: boolean;
  /** Normal module, mm. */
  module: Millimetres;
  /** Helix angle, rad (signed: positive is a right hand). */
  beta: Radians;
  alphaN: Radians;
  alphaT: Radians;
  /** Transverse module, mm. */
  mt: Millimetres;
  shift: number;
  /** Reference, base, tip and root radii, mm. */
  r: Millimetres;
  rb: Millimetres;
  ra: Millimetres;
  rf: Millimetres;
  /** Half the tooth angle on the reference circle, rad, after the backlash allowance. */
  halfAngle: Radians;
  /** Half the tooth angle on the tip circle, rad; zero or less means a pointed tooth. */
  tipHalfAngle: Radians;
  faceWidth: Millimetres;
}

export interface GearShape {
  teeth: number;
  module: Millimetres;
  helix: Degrees;
  pressureAngle: Degrees;
  shift: number;
  faceWidth: Millimetres;
  /** A ring gear with internal teeth (GearDef.internal). */
  internal?: boolean;
}

/**
 * Geometry of one external gear. `thinning` is the transverse tooth thickness taken off on the reference circle for
 * backlash, mm; `tipShortening` (in modules) keeps the tip clearance when a pair's shift sum spreads the centres less
 * than it raises the tips.
 * @source gearboxes/involute-pair
 */
export function gearGeometry(gear: GearShape, thinning = 0, tipShortening = 0): GearGeometry {
  if (gear.internal) return ringGeometry(gear, thinning);
  const beta = gear.helix * RAD_PER_DEG;
  const alphaN = gear.pressureAngle * RAD_PER_DEG;
  const { mt, alphaT } = transverse(gear.module, Degrees(Math.abs(gear.helix)), gear.pressureAngle);
  const r = (mt * gear.teeth) / 2;
  const rb = r * Math.cos(alphaT);
  const ra = r + gear.module * (ADDENDUM + gear.shift - tipShortening);
  const rf = r - gear.module * (DEDENDUM - gear.shift);
  const halfAngle = (Math.PI / 2 + 2 * gear.shift * Math.tan(alphaN)) / gear.teeth - thinning / (2 * r);
  const geometry: GearGeometry = {
    teeth: gear.teeth, module: gear.module, beta: Radians(beta), alphaN: Radians(alphaN), alphaT, mt, shift: gear.shift,
    r: Millimetres(r), rb: Millimetres(rb), ra: Millimetres(ra), rf: Millimetres(rf), halfAngle: Radians(halfAngle), tipHalfAngle: Radians(0), faceWidth: gear.faceWidth,
  };
  geometry.tipHalfAngle = halfToothAngle(geometry, Millimetres(ra));
  return geometry;
}

/**
 * Half the tooth angle at radius ρ: ψ(ρ) = ψ_ref + inv α_t − inv α_ρ with cos α_ρ = r_b/ρ. Below the base circle
 * the flank is taken as radial, which is what the root fillet leaves of it.
 */
export function halfToothAngle(gear: GearGeometry, rho: Millimetres): Radians {
  const alphaRho = rho > gear.rb ? Math.acos(gear.rb / rho) : 0;
  // A ring's tooth space is an external tooth of the same base circle, so its tooth runs the other way.
  if (gear.internal) return Radians(gear.halfAngle - involute(gear.alphaT) + involute(Radians(alphaRho)));
  return Radians(gear.halfAngle + involute(gear.alphaT) - involute(Radians(alphaRho)));
}

/**
 * Geometry of a ring gear with internal teeth, without profile shift (no planetary set in the catalogue needs one):
 * the tip circle lies inside the reference circle by RING_ADDENDUM, the root circle outside it by the dedendum, and
 * the tooth on the reference circle is half a pitch less the backlash allowance, like an external gear's.
 * @source gearboxes/ring-addendum
 */
function ringGeometry(gear: GearShape, thinning: number): GearGeometry {
  if (gear.shift !== 0) throw new Error(`ring gear ${gear.teeth}: profile shift of internal teeth is not modelled`);
  const { mt, alphaT } = transverse(gear.module, Degrees(Math.abs(gear.helix)), gear.pressureAngle);
  const r = (mt * gear.teeth) / 2;
  const rb = r * Math.cos(alphaT);
  const ra = r - gear.module * RING_ADDENDUM;
  if (ra <= rb) throw new Error(`ring gear ${gear.teeth}: its tips reach inside the base circle, too few teeth for the module`);
  const geometry: GearGeometry = {
    teeth: gear.teeth, internal: true, module: gear.module, beta: Radians(gear.helix * RAD_PER_DEG), alphaN: Radians(gear.pressureAngle * RAD_PER_DEG), alphaT, mt, shift: 0,
    r: Millimetres(r), rb: Millimetres(rb), ra: Millimetres(ra), rf: Millimetres(r + gear.module * DEDENDUM), halfAngle: Radians(Math.PI / 2 / gear.teeth - thinning / (2 * r)), tipHalfAngle: Radians(0), faceWidth: gear.faceWidth,
  };
  geometry.tipHalfAngle = halfToothAngle(geometry, Millimetres(ra));
  return geometry;
}

/** A pair at its working centre distance. */
export interface PairGeometry {
  a: GearGeometry;
  b: GearGeometry;
  /** Reference centre distance m_t(z_a + z_b)/2 and the working one, mm. */
  reference: Millimetres;
  centre: Millimetres;
  /** Working transverse pressure angle, rad. */
  alphaWt: Radians;
  /** Transverse and overlap contact ratios. */
  epsAlpha: number;
  epsBeta: number;
  /** Tip shortening applied to both gears, in modules. */
  tipShortening: number;
}

/**
 * Two meshing external gears. Their modules, pressure angles and helix magnitudes must agree (a helical pair has
 * opposite hands), otherwise they cannot mesh and this throws.
 * @source gearboxes/involute-pair
 */
export function pairGeometry(a: GearShape, b: GearShape, thinning = 0): PairGeometry {
  if (Math.abs(a.module - b.module) > 1e-9 || Math.abs(Math.abs(a.helix) - Math.abs(b.helix)) > 1e-9 || a.pressureAngle !== b.pressureAngle) {
    throw new Error(`gears ${a.teeth} and ${b.teeth} cannot mesh: module, helix or pressure angle differ`);
  }
  if (a.internal || b.internal) return internalPairGeometry(a, b, thinning);
  if (a.helix !== 0 && Math.sign(a.helix) === Math.sign(b.helix)) {
    throw new Error(`external helical gears ${a.teeth} and ${b.teeth} need opposite hands`);
  }
  const helix = Math.abs(a.helix);
  const shiftSum = a.shift + b.shift;
  const centre = centreDistance(a.module, a.teeth, b.teeth, Degrees(helix), a.pressureAngle, shiftSum);
  const { mt, alphaT } = transverse(a.module, Degrees(helix), a.pressureAngle);
  const reference = (mt * (a.teeth + b.teeth)) / 2;
  const alphaWt = Math.acos((reference * Math.cos(alphaT)) / centre);
  const tipShortening = Math.max(0, shiftSum - (centre - reference) / a.module);
  const ga = gearGeometry(a, thinning, tipShortening);
  const gb = gearGeometry(b, thinning, tipShortening);
  const pbt = Math.PI * mt * Math.cos(alphaT);
  const epsAlpha = (Math.sqrt(ga.ra ** 2 - ga.rb ** 2) + Math.sqrt(gb.ra ** 2 - gb.rb ** 2) - centre * Math.sin(alphaWt)) / pbt;
  const epsBeta = (Math.min(a.faceWidth, b.faceWidth) * Math.sin(helix * RAD_PER_DEG)) / (Math.PI * a.module);
  return { a: ga, b: gb, reference: Millimetres(reference), centre, alphaWt: Radians(alphaWt), epsAlpha, epsBeta, tipShortening };
}

/**
 * A pinion inside a ring gear (a planet in its ring). A helical pair of this kind has one hand on both. The working
 * centre distance is m_t(z_r − z_p)/2 and the transverse contact ratio
 * ε_α = (√(r_a1² − r_b1²) − √(r_a2² − r_b2²) + a·sin α_wt)/p_bt, with 2 the ring.
 * @source gearboxes/involute-pair
 */
function internalPairGeometry(a: GearShape, b: GearShape, thinning: number): PairGeometry {
  if (a.internal && b.internal) throw new Error(`ring gears ${a.teeth} and ${b.teeth} cannot mesh with each other`);
  if (a.helix !== 0 && Math.sign(a.helix) !== Math.sign(b.helix)) throw new Error(`a pinion ${a.teeth} and its ring ${b.teeth} need the same hand`);
  if (a.shift + b.shift !== 0 || a.shift !== 0) throw new Error(`internal pair ${a.teeth}/${b.teeth}: profile shift is not modelled`);
  const ring = a.internal ? a : b;
  const pinion = a.internal ? b : a;
  if (ring.teeth - pinion.teeth < 10) throw new Error(`internal pair ${pinion.teeth}/${ring.teeth}: too few teeth between them, the tips would foul`);
  const helix = Math.abs(a.helix);
  const centre = centreDistance(a.module, pinion.teeth, ring.teeth, Degrees(helix), a.pressureAngle, 0, true);
  const { mt, alphaT } = transverse(a.module, Degrees(helix), a.pressureAngle);
  const gp = gearGeometry(pinion, thinning);
  const gr = gearGeometry(ring, thinning);
  const pbt = Math.PI * mt * Math.cos(alphaT);
  const epsAlpha = (Math.sqrt(gp.ra ** 2 - gp.rb ** 2) - Math.sqrt(gr.ra ** 2 - gr.rb ** 2) + centre * Math.sin(alphaT)) / pbt;
  const epsBeta = (Math.min(a.faceWidth, b.faceWidth) * Math.sin(helix * RAD_PER_DEG)) / (Math.PI * a.module);
  return { a: a.internal ? gr : gp, b: a.internal ? gp : gr, reference: centre, centre, alphaWt: alphaT, epsAlpha, epsBeta, tipShortening: 0 };
}

/**
 * Starting angle of the driven gear B so that its teeth fall into A's gaps (research §2.2): with B's centre in the
 * direction φ from A's, θ_B = φ + π + π/z_B − (z_A/z_B)(θ_A − φ). Checked numerically on 19/43, 20/20, 17/31, 29/38.
 * @source gearboxes/tooth-phase
 */
export function meshPhase(thetaA: Radians, teethA: number, teethB: number, phi: Radians): Radians {
  return wrap(Radians(phi + Math.PI + Math.PI / teethB - (teethA / teethB) * (thetaA - phi)));
}

/**
 * Internal pair: starting angle of gear B (either the ring or the pinion inside it) so that teeth fall into gaps.
 * The contact lies on the line of centres beyond the pinion, at direction ψ = φ_pr + π from both centres (φ_pr the
 * direction from the pinion's centre to the ring's); the pinion's tooth centre there meets the ring's gap centre, and
 * the two turn the same way, the ring by z_p/z_r of the pinion's turn. `phi` is the direction from A's centre to B's.
 * @source gearboxes/tooth-phase
 */
export function internalMeshPhase(thetaA: Radians, teethA: number, teethB: number, phi: Radians, aIsRing: boolean): Radians {
  if (!aIsRing) {
    // A is the pinion, B the ring: φ points from the pinion to the ring centre.
    const psi = phi + Math.PI;
    return wrap(Radians(psi + Math.PI / teethB + (teethA / teethB) * (thetaA - psi)));
  }
  // A is the ring, B the pinion: φ points from the ring centre to the pinion, which is ψ itself.
  return wrap(Radians(phi + (teethA / teethB) * (thetaA - phi - Math.PI / teethA)));
}

/** Direction from one axis to another in the gear angle convention (clockwise from +Y, seen from the front). */
export const direction = (from: { x: number; y: number }, to: { x: number; y: number }): Radians => Radians(Math.atan2(to.x - from.x, to.y - from.y));

/** Angle in [0, 2π). */
export const wrap = (angle: Radians): Radians => Radians(((angle % TAU) + TAU) % TAU);

/**
 * Outline of the whole gear in its own frame, as x, y pairs in mm: tooth k is centred at 2πk/z clockwise from +Y.
 * Each tooth runs root arc, fillet arc, involute flank, tip arc, involute flank, fillet arc. `steps` sets the points
 * per flank; the 3D extrudes this outline along a helix.
 */
export function toothOutline(gear: GearGeometry, steps = 10): Float32Array {
  const tooth = gear.internal ? ringTooth(gear, steps) : singleTooth(gear, steps);
  const out = new Float32Array(tooth.length * gear.teeth);
  for (let k = 0; k < gear.teeth; k++) {
    const turn = (TAU * k) / gear.teeth;
    for (let i = 0; i < tooth.length; i += 2) {
      const rho = tooth[i]!;
      const angle = tooth[i + 1]! + turn;
      out[k * tooth.length + i] = rho * Math.sin(angle);
      out[k * tooth.length + i + 1] = rho * Math.cos(angle);
    }
  }
  return out;
}

/**
 * One tooth from the middle of the gap before it to the middle of the gap after it, as (ρ, angle) pairs. A bevel gear
 * draws it on its back cone, from the equivalent spur gear (gear-mesh's bevel builder); the teeth need not be whole.
 * @source gearboxes/basic-rack
 */
export function singleTooth(gear: GearGeometry, steps: number): number[] {
  const halfPitch = Math.PI / gear.teeth;
  const start = Math.max(gear.rb, gear.rf);
  const flankRoot = halfToothAngle(gear, Millimetres(start));
  const tip = Math.max(gear.tipHalfAngle, 0);
  // Fillet: an arc tangent to the root circle and to the radial line through the flank's start. It stays inside the
  // gap and inside the root clearance, below the deepest point the mate's tip reaches, as the generated fillet does.
  const clearance = (DEDENDUM - ADDENDUM) * gear.module;
  const gapLimit = (gear.rf * Math.sin(halfPitch - flankRoot)) / (1 - Math.sin(halfPitch - flankRoot));
  const rho = Math.min(ROOT_FILLET * gear.module, 0.8 * clearance, gapLimit);
  const rc = gear.rf + rho;
  const centreAngle = flankRoot + Math.asin(Math.min(1, rho / rc));
  const left: number[] = [];
  left.push(gear.rf, -halfPitch);
  // Fillet from the root circle (point under the arc centre) to the radial flank line.
  for (let i = 0; i <= steps / 2; i++) {
    const u = i / (steps / 2);
    // Sweep the arc from its root contact (pointing at the gear centre) to its flank contact (pointing at the flank).
    const a0 = Math.PI;
    const a1 = Math.PI / 2 + (centreAngle - flankRoot);
    const ang = a0 + (a1 - a0) * u;
    // Arc centre in a local frame: radial distance rc, angle −centreAngle. Offsets along radial and tangential axes.
    const radial = rc + rho * Math.cos(ang);
    const tangential = rho * Math.sin(ang);
    left.push(Math.hypot(radial, tangential), -centreAngle + Math.atan2(tangential, radial));
  }
  // The involute starts where the fillet ends, or at the base circle if the radial flank runs above the fillet.
  const contact = Math.sqrt(rc * rc - rho * rho);
  const from = Math.max(start, contact);
  if (start > contact) left.push(start, -flankRoot);
  for (let i = 1; i <= steps; i++) {
    const r = from + ((gear.ra - from) * i) / steps;
    left.push(r, -Math.max(halfToothAngle(gear, Millimetres(r)), 0));
  }
  const points = [...left];
  for (let i = 1; i < 4; i++) points.push(gear.ra, -tip + (2 * tip * i) / 4);
  for (let i = left.length - 2; i >= 0; i -= 2) points.push(left[i]!, -left[i + 1]!);
  return points;
}

/**
 * One tooth of a ring gear from the middle of the gap before it to the middle of the gap after it, as (ρ, angle)
 * pairs: the root arc on the outer root circle, the flank inward to the tip circle, the tip arc, the other flank out.
 * The root has no fillet: a planet's tip stays a quarter module short of it.
 */
export function ringTooth(gear: GearGeometry, steps: number): number[] {
  const halfPitch = Math.PI / gear.teeth;
  const rootHalf = Math.min(halfToothAngle(gear, gear.rf), halfPitch);
  const tip = Math.max(gear.tipHalfAngle, 0);
  const left: number[] = [gear.rf, -halfPitch];
  for (let i = 0; i <= steps; i++) {
    const r = gear.rf - ((gear.rf - gear.ra) * i) / steps;
    left.push(r, -Math.min(halfToothAngle(gear, Millimetres(r)), i === 0 ? rootHalf : halfPitch));
  }
  const points = [...left];
  for (let i = 1; i < 4; i++) points.push(gear.ra, -tip + (2 * tip * i) / 4);
  for (let i = left.length - 2; i >= 0; i -= 2) points.push(left[i]!, -left[i + 1]!);
  return points;
}

/**
 * How far a point lies inside gear material, mm along the circle (zero or less: outside). The gear sits at
 * `centre` with tooth 0 at angle `theta`. Used by the interference check; the radial flank below the base circle
 * makes it conservative there.
 * @source gearboxes/tooth-interference
 */
export function penetration(gear: GearGeometry, centre: { x: number; y: number }, theta: Radians, px: Millimetres, py: Millimetres): Millimetres {
  const dx = px - centre.x;
  const dy = py - centre.y;
  const rho = Math.hypot(dx, dy);
  if (gear.internal) {
    // A ring: open inside its tip circle, solid outside its root circle.
    if (rho <= gear.ra) return Millimetres(rho - gear.ra);
    if (rho >= gear.rf) return Millimetres(rho - gear.rf + 1);
  } else {
    if (rho >= gear.ra) return Millimetres(gear.ra - rho);
    if (rho <= gear.rf) return Millimetres(gear.rf - rho + 1);
  }
  const pitch = TAU / gear.teeth;
  const local = wrap(Radians(Math.atan2(dx, dy) - theta));
  const fromCentre = Math.abs(local - Math.round(local / pitch) * pitch);
  return Millimetres((halfToothAngle(gear, Millimetres(rho)) - fromCentre) * rho);
}

/**
 * Points of either outline that lie deeper than `tolerance` mm inside the other gear: zero for a correct mesh. Gear
 * A sits at `centreA` with tooth 0 at `thetaA`, B likewise.
 * @source gearboxes/tooth-interference
 */
export function interference(
  a: GearGeometry, centreA: { x: number; y: number }, thetaA: Radians,
  b: GearGeometry, centreB: { x: number; y: number }, thetaB: Radians,
  tolerance = 1e-4, steps = 24,
): Millimetres {
  let count = 0;
  const check = (g: GearGeometry, c: { x: number; y: number }, th: number, other: GearGeometry, oc: { x: number; y: number }, oth: number) => {
    const outline = toothOutline(g, steps);
    const cos = Math.cos(th);
    const sin = Math.sin(th);
    for (let i = 0; i < outline.length; i += 2) {
      // Rotate clockwise by th: in this convention a point at angle α moves to α + th.
      const x = outline[i]! * cos + outline[i + 1]! * sin;
      const y = -outline[i]! * sin + outline[i + 1]! * cos;
      if (penetration(other, oc, Radians(oth), Millimetres(c.x + x), Millimetres(c.y + y)) > tolerance) count++;
    }
  };
  check(a, centreA, thetaA, b, centreB, thetaB);
  check(b, centreB, thetaB, a, centreA, thetaA);
  return Millimetres(count);
}
