// The tooth lab (gearbox plan, stage 8, demonstration 7): one pair of gears with the teeth the generating rack really
// cuts, so that an undercut shows, and the figures of its mesh. No DOM, no text: the lab's card, its 3D pair and the
// tests take everything from here.
//
// - Generation. A gear is cut by rolling the basic rack (ISO 53 profile A: straight flanks at α, a tip rounded with
//   ROOT_FILLET·m) along its reference circle, the rack's datum line moved out by x·m. The tooth space is everything
//   the rack's tooth sweeps, so the tooth's half angle at radius ρ is π/z less the widest angle the rack reaches there
//   (generateTooth). Above the form circle that is the involute of gear-geometry.ts; below it the trochoid of the
//   rack's rounded tip: the root fillet, or, with too few teeth, an undercut that eats into the involute itself. The
//   profile is the exact involute above the form circle and the generated one below it (profileHalfAngle), so a mesh
//   of two lab gears is conjugate to rounding.
// - Contact. In the transverse section every pair of teeth meets on the line of action, the common tangent of the two
//   base circles. A pair touches while its point on that line lies where both flanks are involute: from the larger of
//   the mate's tip and this gear's form circle to this gear's tip (activePath). Its length over the base pitch is the
//   transverse contact ratio ε_α, the average number of pairs in the section. A helical tooth crosses the face along a
//   slanting line, so across the face a pair touches somewhere for ε_β base pitches longer: the average number of pairs
//   touching anywhere on the face is ε_γ = ε_α + ε_β (contactCount).
// - Phase. Turned off its phase by a share of a pitch, the wheel's teeth stand on the pinion's: phaseInterference
//   counts the outline points of either gear inside the other.
//
// The pair is the lab's own (LAB_PAIR): a module and face that show on the stage, the wheel fixed, the pinion's teeth,
// its profile shift and the helix from the controls. The wheel takes the opposite shift, so the centre distance stays
// the reference one and only the teeth change.
//
// Lengths in mm, angles in radians; GearShape inputs in degrees. Angles round a gear as in gear-geometry.ts.

import { Degrees, Hertz, Millimetres, NewtonMetres, Radians, Rpm } from '../shared/units.ts';
import {
  DEDENDUM, gearGeometry, halfToothAngle, meshPhase, pairGeometry, ROOT_FILLET, wrap, type GearGeometry, type GearShape, type PairGeometry,
} from './gear-geometry.ts';
import { ERROR_UM, MESH_STIFFNESS, STIFFNESS_RIPPLE, whineFactor } from './gear-whine.ts';

const TAU = Math.PI * 2;

/** What the lab's controls set. */
export interface ToothLabSettings {
  /** Pinion teeth. */
  teeth: number;
  /** Pinion profile shift, in modules; the wheel takes its negative. */
  shift: number;
  /** Helix angle, degrees. */
  helix: Degrees;
  /** The wheel turned off its phase, in pitches of the wheel (0…0.5). */
  phaseError: number;
}

/** The lab's pair where the controls leave it [lab choices: sizes that read on the stage]. @source gearboxes/tooth-lab-choices */
export const LAB_PAIR = { module: Millimetres(4), wheelTeeth: 30, faceWidth: Millimetres(24), pressureAngle: Degrees(20) } as const;
/** @source gearboxes/tooth-lab-choices */
export const LAB_DEFAULTS: ToothLabSettings = { teeth: 19, shift: 0, helix: Degrees(0), phaseError: 0 };
/** Ranges of the controls. The wheel's −x stays clear of its own undercut over the whole shift range. @source gearboxes/tooth-lab-choices */
export const LAB_RANGES = { teeth: [8, 40], shift: [-0.5, 0.75], helix: [0, 35], phaseError: [0, 0.5] } as const;
/**
 * Tooth thickness each lab gear gives up on its reference circle for backlash, in modules: as much as the 3D draws
 * (gear-mesh.ts VISIBLE_CLEARANCE), so the picture and the check agree and a phase error inside it does not bind.
 * @source gearboxes/tooth-lab-choices
 */
export const LAB_BACKLASH = 0.03;
/**
 * A tooth whose tip is thinner than this, in modules, is called pointed [rule of thumb of gear design, ≥ 0.2–0.4·m;
 * to check against Niemann or ISO 21771]: positive shift thickens the root and thins the tip.
 * @source gearboxes/tooth-lab-choices
 */
export const POINTED_TIP = 0.2;
/**
 * An undercut shallower than this, in modules, is not shown or named [lab choice]: 8 µm at module 4. The ISO rack
 * leaves a few micrometres on 15 and 16 teeth, which no drawing or contact would notice; 14 teeth already lose 15 µm.
 * @source gearboxes/tooth-lab-choices
 */
export const UNDERCUT_SHOWN = 0.002;
/**
 * The cut teeth's ε_α under the formula's by more than this share is shown as lost contact [lab choice]: a form circle
 * a few micrometres above the base circle already costs a fraction of a millimetre of the line next to T1.
 * @source gearboxes/tooth-lab-choices
 */
export const LOST_SHARE = 0.02;
/** Points deeper than this inside the mate, mm, count as interference: well above the outline's rounding. @source gearboxes/tooth-lab-choices */
export const INTERFERENCE_MM = Millimetres(0.01);

/** The generated profile of one gear: half tooth angle against radius, root to tip. */
export interface GeneratedTooth {
  /** Radii, mm, evenly from the root circle to the tip circle of the blank. */
  radii: Float64Array;
  /** Half tooth angle at each radius, rad, the backlash already taken off. */
  half: Float64Array;
  /** Where the involute begins, mm: above it the flank is the involute, below it the fillet or the undercut. */
  formRadius: Millimetres;
  /**
   * How deep the undercut is, mm: the most the flank below the form circle lies inside the involute or, under the
   * base circle, inside the involute's radial continuation. 0 for a tooth whose fillet stands outside both.
   */
  undercutMm: Millimetres;
}

/** Radii the generated profile is tabulated on. @source gearboxes/tooth-lab-choices */
const PROFILE_SAMPLES = 240;

/**
 * The rack tooth that cuts one tooth space, right half, in the rack's frame: X along the datum line from the middle
 * of the space, Y outward from the gear (the tooth points toward the gear, down to −h_f). Transverse section of a
 * helical gear: module m_t and angle α_t across, heights in m_n.
 * @source gearboxes/tooth-generation
 */
function rackHalf(g: GearGeometry): Array<[number, number]> {
  const m = g.module;
  const t = Math.tan(g.alphaT);
  const c = (Math.PI * g.mt) / 4;
  const h = DEDENDUM * m;
  const rho = ROOT_FILLET * m;
  // Centre of the tip rounding: on the line h − ρ below the datum, ρ inside the flank.
  const yc = -h + rho;
  const xc = c + yc * t - rho / Math.cos(g.alphaT);
  const pts: Array<[number, number]> = [];
  // Down the flank from above the gear's tip (the rack's root region cuts the gear's addendum).
  const top = 1.6 * m;
  const flankEnd: [number, number] = [xc + rho * Math.cos(g.alphaT), yc - rho * Math.sin(g.alphaT)];
  for (let i = 0; i <= 16; i++) {
    const y = top + ((flankEnd[1] - top) * i) / 16;
    pts.push([c + y * t, y]);
  }
  // Round the tip: from the flank (direction −α) to the tip line (−90°).
  for (let i = 1; i <= 12; i++) {
    const a = -g.alphaT + ((-Math.PI / 2 + g.alphaT) * i) / 12;
    pts.push([xc + rho * Math.cos(a), yc + rho * Math.sin(a)]);
  }
  pts.push([0, -h]);
  return pts;
}

/**
 * The profile the rack cuts on this gear. `thinning` is the backlash allowance on the reference circle, mm, as
 * gearGeometry() takes it. The rack rolls on the reference circle: at rack travel u the gear has turned u/r.
 * @source gearboxes/tooth-generation
 */
export function generateTooth(g: GearGeometry, thinning = 0): GeneratedTooth {
  if (g.internal) throw new Error('the tooth lab cuts external gears only');
  const n = PROFILE_SAMPLES;
  const radii = new Float64Array(n);
  for (let i = 0; i < n; i++) radii[i] = g.rf + ((g.ra - g.rf) * i) / (n - 1);
  const gap = new Float64Array(n).fill(-Infinity);
  const rack = rackHalf(g);
  const datum = g.r + g.shift * g.module;
  const reach = g.ra + 2 * g.module;
  const du = g.module / 250;
  const xs = new Float64Array(rack.length);
  const ys = new Float64Array(rack.length);
  const rs = new Float64Array(rack.length);
  const step = (g.ra - g.rf) / (n - 1);
  // Only rack points inside the tip circle cut, and none of them lies nearer the axis than the root circle, so they
  // stand within ±√(r_a² − r_f²) of the centre line (a module more for the length of a rack segment); the rack half
  // reaches xMax right of its own middle. Outside that stretch of travel the rack cuts nothing.
  const across = Math.sqrt(Math.max(0, g.ra * g.ra - g.rf * g.rf)) + g.module;
  let xMax = 0;
  for (const [x] of rack) xMax = Math.max(xMax, x);
  const kFrom = Math.max(0, Math.floor((reach - across - xMax) / du));
  const kTo = Math.ceil((reach + across) / du);
  for (let k0 = kFrom; k0 <= kTo; k0++) {
    const u = -reach + k0 * du;
    if (u > reach) break;
    const turn = u / g.r;
    for (let k = 0; k < rack.length; k++) {
      const x = rack[k]![0] + u;
      const y = datum + rack[k]![1];
      xs[k] = x;
      ys[k] = y;
      rs[k] = Math.hypot(x, y);
    }
    for (let k = 0; k + 1 < rack.length; k++) {
      const r0 = rs[k]!;
      const r1 = rs[k + 1]!;
      const lo = Math.min(r0, r1);
      const hi = Math.max(r0, r1);
      if (hi < g.rf || lo > g.ra) continue;
      const i0 = Math.max(0, Math.ceil((lo - g.rf) / step - 1e-12));
      const i1 = Math.min(n - 1, Math.floor((hi - g.rf) / step + 1e-12));
      for (let i = i0; i <= i1; i++) {
        const rho = radii[i]!;
        // Where the segment crosses the circle ρ: solve |p0 + s(p1 − p0)| = ρ for s in [0, 1].
        const dx = xs[k + 1]! - xs[k]!;
        const dy = ys[k + 1]! - ys[k]!;
        const A = dx * dx + dy * dy;
        const B = 2 * (xs[k]! * dx + ys[k]! * dy);
        const C = xs[k]! * xs[k]! + ys[k]! * ys[k]! - rho * rho;
        const disc = B * B - 4 * A * C;
        if (A === 0 || disc < 0) continue;
        const root = Math.sqrt(disc);
        // Both crossings, without an array per crossing: this loop runs millions of times per gear.
        for (let side = -1; side <= 1; side += 2) {
          const s = (-B + side * root) / (2 * A);
          if (s < -1e-9 || s > 1 + 1e-9) continue;
          // Clockwise from +Y in the world, less the gear's own turn: the angle in the gear's frame.
          const a = Math.atan2(xs[k]! + s * dx, ys[k]! + s * dy) - turn;
          if (a > gap[i]!) gap[i] = a;
        }
      }
    }
  }
  const half = new Float64Array(n);
  const pitchHalf = Math.PI / g.teeth;
  for (let i = 0; i < n; i++) {
    const cut = Number.isFinite(gap[i]!) ? Math.min(gap[i]!, pitchHalf) : 0;
    half[i] = pitchHalf - cut - thinning / (2 * g.r);
  }
  // The involute's start: the lowest radius from which up the generated flank is the involute (to a micrometre).
  const involuteAt = (rho: number) => halfToothAngle(g, Millimetres(rho)) - thinning / (2 * g.r);
  let form = g.ra;
  for (let i = n - 1; i >= 0; i--) {
    const rho = radii[i]!;
    // Above the point of a pointed tooth there is nothing to compare.
    if (involuteAt(rho) <= 0) continue;
    if (rho < g.rb || Math.abs(half[i]! - involuteAt(rho)) * rho > 1e-3) break;
    form = Millimetres(rho);
  }
  // Undercut: the flank below the form circle cut in under the involute, or under its radial continuation below the
  // base circle, which is all a mate's tip needs: a tooth with a waist. The fillet of a sound tooth stands outside it.
  let undercutMm = 0;
  for (let i = 0; i < n; i++) {
    const rho = radii[i]!;
    if (rho >= form) continue;
    undercutMm = Math.max(undercutMm, (involuteAt(Math.max(rho, g.rb)) - half[i]!) * rho);
  }
  return { radii, half, formRadius: form, undercutMm: Millimetres(undercutMm) };
}

/** Half tooth angle at ρ: the involute above the form circle, the generated profile below it. */
export function profileHalfAngle(g: GearGeometry, tooth: GeneratedTooth, rho: Millimetres, thinning = 0): Radians {
  if (rho >= tooth.formRadius) return Radians(halfToothAngle(g, rho) - thinning / (2 * g.r));
  const n = tooth.radii.length;
  const from = tooth.radii[0]!;
  const step = (tooth.radii[n - 1]! - from) / (n - 1);
  const f = Math.max(0, Math.min(n - 1, (rho - from) / step));
  const i = Math.min(n - 2, Math.floor(f));
  const w = f - i;
  return Radians(tooth.half[i]! * (1 - w) + tooth.half[i + 1]! * w);
}

/**
 * The whole outline as x, y pairs in mm, tooth k centred at 2πk/z clockwise from +Y (as toothOutline()): the root
 * arc, one flank from root to tip, the tip arc, the other flank down. `steps` points per flank.
 * @source gearboxes/tooth-generation
 */
export function generatedOutline(g: GearGeometry, tooth: GeneratedTooth, steps = 40, thinning = 0): Float32Array {
  const pitchHalf = Math.PI / g.teeth;
  const one: number[] = [];
  const at = (rho: number) => Math.max(0, Math.min(pitchHalf, profileHalfAngle(g, tooth, Millimetres(rho), thinning)));
  // Radii crowd toward the root and the form circle, where the profile turns fastest.
  const rho = (i: number) => g.rf + (g.ra - g.rf) * (i / steps) ** 1.6;
  one.push(g.rf, -pitchHalf);
  for (let i = 0; i <= steps; i++) one.push(rho(i), -at(rho(i)));
  const tip = at(g.ra);
  for (let i = 1; i < 4; i++) one.push(g.ra, -tip + (2 * tip * i) / 4);
  for (let i = steps; i >= 0; i--) one.push(rho(i), at(rho(i)));
  const out = new Float32Array(one.length * g.teeth);
  for (let k = 0; k < g.teeth; k++) {
    const turn = (TAU * k) / g.teeth;
    for (let i = 0; i < one.length; i += 2) {
      const r = one[i]!;
      const a = one[i + 1]! + turn;
      out[k * one.length + i] = r * Math.sin(a);
      out[k * one.length + i + 1] = r * Math.cos(a);
    }
  }
  return out;
}

/** How far a point lies inside a lab gear's material, mm along the circle (zero or less: outside). */
export function labPenetration(g: GearGeometry, tooth: GeneratedTooth, thinning: Millimetres, centre: { x: number; y: number }, theta: Radians, px: Millimetres, py: Millimetres): Millimetres {
  const dx = px - centre.x;
  const dy = py - centre.y;
  const rho = Math.hypot(dx, dy);
  if (rho >= g.ra) return Millimetres(g.ra - rho);
  if (rho <= g.rf) return Millimetres(g.rf - rho + 1);
  const pitch = TAU / g.teeth;
  const local = wrap(Radians(Math.atan2(dx, dy) - theta));
  const fromCentre = Math.abs(local - Math.round(local / pitch) * pitch);
  return Millimetres((profileHalfAngle(g, tooth, Millimetres(rho), thinning) - fromCentre) * rho);
}

/** One lab gear: its shape, geometry and generated profile. */
export interface LabGear {
  shape: GearShape;
  geometry: GearGeometry;
  tooth: GeneratedTooth;
  /** Tip thickness, in modules. */
  tipThickness: number;
}

/** The lab's pair for a set of controls, with everything the card and the 3D show. */
export interface LabPair {
  settings: ToothLabSettings;
  pinion: LabGear;
  wheel: LabGear;
  pair: PairGeometry;
  /** Backlash allowance per gear, mm. */
  thinning: Millimetres;
  /** Base pitch in the transverse section, mm. */
  pbt: Millimetres;
  /** Line of action from the pinion's tangent point T1, mm: T1T2, and the active stretch on it. */
  lineLength: Millimetres;
  pathStart: Millimetres;
  pathEnd: Millimetres;
  /** Transverse contact ratio as the generated teeth have it, axial, total. */
  epsAlpha: number;
  epsBeta: number;
  epsGamma: number;
  /** The wheel's phase error, rad of the wheel. */
  errorAngle: Radians;
}

const generated = new Map<string, GeneratedTooth>();

/** The generated profile of a gear, cached by its shape: a slider dragged back and forth cuts each gear once. @source gearboxes/tooth-generation */
export function cutGear(shape: GearShape, thinning: Millimetres, tipShortening = 0): LabGear {
  const blank = gearGeometry(shape, 0, tipShortening);
  const key = [shape.teeth, shape.module, shape.helix, shape.shift, shape.pressureAngle, tipShortening, thinning].join(':');
  let tooth = generated.get(key);
  if (!tooth) {
    tooth = generateTooth(blank, thinning);
    if (generated.size > 200) generated.clear();
    generated.set(key, tooth);
  }
  const tipHalf = profileHalfAngle(blank, tooth, blank.ra, thinning);
  if (tipHalf > 0) return { shape, geometry: blank, tooth, tipThickness: (2 * tipHalf * blank.ra) / shape.module };
  // A pointed tooth: its flanks meet below the blank's tip circle, and the tooth ends there.
  let lo = blank.r;
  let hi = blank.ra;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (profileHalfAngle(blank, tooth, Millimetres(mid), thinning) > 0) lo = Millimetres(mid);
    else hi = Millimetres(mid);
  }
  return { shape, geometry: { ...blank, ra: lo, tipHalfAngle: Radians(0) }, tooth, tipThickness: 0 };
}

/** The stretch of the line of action where both flanks are involute, from the pinion's tangent point, mm. */
export function activePath(a: GearGeometry, formA: Millimetres, b: GearGeometry, formB: Millimetres, centre: Millimetres, alphaWt: Radians): { start: Millimetres; end: Millimetres; length: Millimetres } {
  const lineLength = centre * Math.sin(alphaWt);
  const along = (g: GearGeometry, rho: number) => Math.sqrt(Math.max(0, rho * rho - g.rb * g.rb));
  const start = Math.max(along(a, formA), lineLength - along(b, b.ra));
  const end = Math.min(along(a, a.ra), lineLength - along(b, formB));
  return { start: Millimetres(start), end: Millimetres(end), length: Millimetres(lineLength) };
}

/**
 * The contact research §2.1's formula assumes, from the pinion's tangent point, mm: from the wheel's tip to the
 * pinion's, as if both flanks were involute right down to the base circle and beyond. Its length over p_bt is the
 * formula's ε_α (pair.epsAlpha). With too few teeth it starts before T1, where no involute can touch.
 */
export function formulaPath(lab: LabPair): { start: Millimetres; end: Millimetres } {
  const a = lab.pinion.geometry;
  const b = lab.wheel.geometry;
  return { start: Millimetres(lab.lineLength - Math.sqrt(b.ra * b.ra - b.rb * b.rb)), end: Millimetres(Math.sqrt(a.ra * a.ra - a.rb * a.rb)) };
}

/** The stretch of the line of action the cut teeth lose against the formula, mm: at the start and at the end. */
export function lostContact(lab: LabPair): Millimetres {
  const f = formulaPath(lab);
  return Millimetres(Math.max(0, lab.pathStart - f.start) + Math.max(0, f.end - lab.pathEnd));
}

/** Whether the lab shows the contact the cut teeth lose against the formula (LOST_SHARE). */
export const losesContact = (lab: LabPair): boolean => lab.epsAlpha < (1 - LOST_SHARE) * lab.pair.epsAlpha;

/** The lab's pair for these controls. */
export function labPair(s: ToothLabSettings): LabPair {
  const { module, wheelTeeth, faceWidth, pressureAngle } = LAB_PAIR;
  const thinning = LAB_BACKLASH * module;
  const base = { module, pressureAngle, faceWidth };
  const pinionShape: GearShape = { ...base, teeth: s.teeth, helix: s.helix, shift: s.shift };
  const wheelShape: GearShape = { ...base, teeth: wheelTeeth, helix: Degrees(-s.helix), shift: -s.shift };
  const pair = pairGeometry(pinionShape, wheelShape);
  const pinion = cutGear(pinionShape, Millimetres(thinning), pair.tipShortening);
  const wheel = cutGear(wheelShape, Millimetres(thinning), pair.tipShortening);
  const pbt = Math.PI * pair.a.mt * Math.cos(pair.a.alphaT);
  const path = activePath(pinion.geometry, pinion.tooth.formRadius, wheel.geometry, wheel.tooth.formRadius, pair.centre, pair.alphaWt);
  const epsAlpha = Math.max(0, path.end - path.start) / pbt;
  return {
    settings: s, pinion, wheel, pair, thinning: Millimetres(thinning), pbt: Millimetres(pbt),
    lineLength: path.length, pathStart: path.start, pathEnd: path.end,
    epsAlpha, epsBeta: pair.epsBeta, epsGamma: epsAlpha + pair.epsBeta,
    errorAngle: Radians((s.phaseError * TAU) / wheelTeeth),
  };
}

/** Where the lab places its gears: the pinion at the origin, the wheel straight above it (+Y). */
export const wheelCentre = (lab: LabPair): { x: number; y: number } => ({ x: 0, y: lab.pair.centre });

/** The wheel's angle for the pinion's angle θ, its phase error included. */
export const wheelAngle = (lab: LabPair, theta: Radians): Radians =>
  Radians(meshPhase(theta, lab.settings.teeth, LAB_PAIR.wheelTeeth, Radians(0)) + lab.errorAngle);

/**
 * Pairs of teeth in contact with the pinion turned by θ (driving it turns positive, clockwise seen from the front):
 * in the transverse section through the middle of the face, and anywhere across the face. `points` gets the contact
 * points of the middle section, as distances along the line of action from T1, mm.
 */
export function contactCount(lab: LabPair, theta: Radians, points?: number[]): { section: number; face: number } {
  const g = lab.pinion.geometry;
  const p = lab.pbt;
  // The line touches the pinion's base circle at T1, at −α_wt (it passes through the pitch point C on the line of
  // centres). Tooth k's driving flank (its clockwise side) starts on the base circle at θ + 2πk/z + ψ_b, and the string
  // unwound from there to T1 is the distance of its contact from T1: s_k = r_b·(θ + 2πk/z + ψ_b + α_wt), with
  // ψ_b = ψ(r_w) + inv α_wt.
  const alpha = lab.pair.alphaWt;
  const rw = g.rb / Math.cos(alpha);
  const s0 = g.rb * (theta + profileHalfAngle(g, lab.pinion.tooth, Millimetres(rw), lab.thinning) + Math.tan(alpha));
  // Across the face a helical tooth's contact moves along the line by ε_β base pitches; the middle section sits half way.
  const spread = lab.epsBeta * p;
  let section = 0;
  let face = 0;
  const lo = lab.pathStart;
  const hi = lab.pathEnd;
  if (points) points.length = 0;
  const first = Math.floor((lo - spread / 2 - s0) / p) - 1;
  const last = Math.ceil((hi + spread / 2 - s0) / p) + 1;
  for (let k = first; k <= last; k++) {
    const s = s0 + k * p;
    if (s >= lo && s <= hi) {
      section++;
      points?.push(s);
    }
    if (s + spread / 2 >= lo && s - spread / 2 <= hi) face++;
  }
  return { section, face };
}

/** The average of contactCount over one pitch of the pinion: ε_α in the section and ε_γ across the face. @source gearboxes/tooth-contact */
export function meanContact(lab: LabPair, positions = 720): { section: number; face: number } {
  let section = 0;
  let face = 0;
  const pitch = TAU / lab.settings.teeth;
  for (let i = 0; i < positions; i++) {
    const c = contactCount(lab, Radians(((i + 0.5) / positions) * pitch));
    section += c.section;
    face += c.face;
  }
  return { section: section / positions, face: face / positions };
}

/** Outline points of either lab gear inside the other with the pinion at θ, deeper than INTERFERENCE_MM. @source gearboxes/tooth-contact */
export function phaseInterference(lab: LabPair, theta: Radians, steps = 24, into?: Array<[number, number]>): number {
  const a = lab.pinion;
  const b = lab.wheel;
  const ca = { x: 0, y: 0 };
  const cb = wheelCentre(lab);
  const thetaB = wheelAngle(lab, theta);
  let count = 0;
  const check = (g: LabGear, c: { x: number; y: number }, th: number, other: LabGear, oc: { x: number; y: number }, oth: number) => {
    const outline = generatedOutline(g.geometry, g.tooth, steps, lab.thinning);
    const cos = Math.cos(th);
    const sin = Math.sin(th);
    for (let i = 0; i < outline.length; i += 2) {
      const x = c.x + outline[i]! * cos + outline[i + 1]! * sin;
      const y = c.y - outline[i]! * sin + outline[i + 1]! * cos;
      if (labPenetration(other.geometry, other.tooth, lab.thinning, oc, Radians(oth), Millimetres(x), Millimetres(y)) > INTERFERENCE_MM) {
        count++;
        into?.push([x, y]);
      }
    }
  };
  check(a, ca, theta, b, cb, thetaB);
  check(b, cb, thetaB, a, ca, theta);
  return count;
}

/** Whether the pair binds: some position of a pitch where the teeth stand in each other. @source gearboxes/tooth-contact */
export function binds(lab: LabPair, positions = 6): boolean {
  const pitch = TAU / lab.settings.teeth;
  for (let i = 0; i < positions; i++) if (phaseInterference(lab, Radians((i / positions) * pitch), 12) > 0) return true;
  return false;
}

/**
 * How far a point lies from a lab gear without backlash, mm: along the circle between the root and tip circles (as
 * labPenetration, negated), and over the tip circle the true distance to the tip land or its corner.
 */
function clearanceTo(gear: LabGear, centre: { x: number; y: number }, theta: number, px: number, py: number): number {
  const g = gear.geometry;
  const dx = px - centre.x;
  const dy = py - centre.y;
  const rho = Math.hypot(dx, dy);
  if (rho < g.ra) return -labPenetration(g, gear.tooth, Millimetres(0), centre, Radians(theta), Millimetres(px), Millimetres(py));
  const pitch = TAU / g.teeth;
  const local = wrap(Radians(Math.atan2(dx, dy) - theta));
  const fromCentre = Math.abs(local - Math.round(local / pitch) * pitch);
  const tip = Math.max(0, profileHalfAngle(g, gear.tooth, g.ra));
  return fromCentre <= tip ? rho - g.ra : Math.hypot(rho - g.ra, (fromCentre - tip) * g.ra);
}

/**
 * The transverse contact ratio measured on the outlines, for the tests: in each of `positions` positions over a
 * pitch, the pinion teeth whose driving flank touches the wheel are counted. Without backlash the involute flanks in
 * mesh touch exactly, so for each tooth the flank's least clearance to the wheel is found (sampled, then refined) and
 * a clearance under a micrometre's thousandth counts as contact. Only the measure of the outlines is used: the
 * generated profile of both gears and the wheel's material, not the line of action.
 * @source gearboxes/tooth-contact
 */
export function measuredContactRatio(pinion: GearShape, wheel: GearShape, positions = 240): number {
  const pair = pairGeometry(pinion, wheel);
  const a = cutGear(pinion, Millimetres(0), pair.tipShortening);
  const b = cutGear(wheel, Millimetres(0), pair.tipShortening);
  const ga = a.geometry;
  const cb = { x: 0, y: pair.centre };
  const pitch = TAU / pinion.teeth;
  const touch = 1e-6;
  let total = 0;
  for (let i = 0; i < positions; i++) {
    const thetaA = ((i + 0.5) / positions) * pitch;
    const thetaB = meshPhase(Radians(thetaA), pinion.teeth, wheel.teeth, Radians(0));
    let count = 0;
    for (let k = -4; k <= 4; k++) {
      const centreAngle = thetaA + k * pitch;
      // The tooth's driving flank, its clockwise side: the point at radius ρ, and its clearance to the wheel.
      const clearance = (rho: number): number => {
        const angle = centreAngle + Math.max(0, profileHalfAngle(ga, a.tooth, Millimetres(rho)));
        return clearanceTo(b, cb, thetaB, rho * Math.sin(angle), rho * Math.cos(angle));
      };
      const n = 300;
      let best = 0;
      let bestValue = Infinity;
      for (let j = 0; j <= n; j++) {
        const v = clearance(ga.rf + ((ga.ra - ga.rf) * j) / n);
        if (v < bestValue) {
          bestValue = v;
          best = j;
        }
      }
      let lo = ga.rf + ((ga.ra - ga.rf) * Math.max(0, best - 1)) / n;
      let hi = ga.rf + ((ga.ra - ga.rf) * Math.min(n, best + 1)) / n;
      for (let it = 0; it < 80; it++) {
        const m1 = lo + (hi - lo) / 3;
        const m2 = hi - (hi - lo) / 3;
        if (clearance(m1) < clearance(m2)) hi = m2;
        else lo = m1;
      }
      if (Math.min(bestValue, clearance((lo + hi) / 2)) < touch) count++;
    }
    total += count;
  }
  return total / positions;
}

/**
 * A point of the string unwound from a base circle of radius r_b by the angle t, and the string's tangent point:
 * the involute (r_b(cos t + t sin t), r_b(sin t − t cos t)) of research §2.1, in x, y with the string starting at +X.
 */
export function involuteString(rb: Millimetres, t: Radians): { point: [number, number]; tangent: [number, number] } {
  return {
    point: [rb * (Math.cos(t) + t * Math.sin(t)), rb * (Math.sin(t) - t * Math.cos(t))],
    tangent: [rb * Math.cos(t), rb * Math.sin(t)],
  };
}


/**
 * The pinion's speed and torque the lab's pair runs at, for its sound [lab choices: a tone in the middle of hearing].
 * @source gearboxes/tooth-lab-choices
 */
export const LAB_RPM = Rpm(1500);
export const LAB_TORQUE_NM = NewtonMetres(100);

/**
 * The pair's whine at LAB_RPM and LAB_TORQUE_NM by gear-whine.ts's law: the tooth frequency z·n/60 and the
 * transmission error TE = TE₀ + F_t/(c_γ·b)·r·c(ε_α, ε_β), µm, with the ε_α the cut teeth really have (an undercut
 * pinion overlaps less and whines louder). A pair that binds does not turn.
 */
export function labWhine(lab: LabPair): { hz: Hertz; shaftHz: Hertz; teUm: number } {
  const shaftHz = LAB_RPM / 60;
  const rw = lab.pinion.geometry.rb / Math.cos(lab.pair.alphaWt);
  const force = (LAB_TORQUE_NM * 1000) / rw;
  const c = whineFactor(lab.epsAlpha, lab.epsBeta);
  const teUm = ERROR_UM + (force * STIFFNESS_RIPPLE * c) / (MESH_STIFFNESS * LAB_PAIR.faceWidth);
  return { hz: Hertz(lab.settings.teeth * shaftHz), shaftHz: Hertz(shaftHz), teUm };
}
