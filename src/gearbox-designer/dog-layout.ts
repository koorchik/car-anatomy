// The designer's sequential dog box (stage K10b): a design as a description of layouts/sequential.ts, and what its
// dogs do. The box is the motorcycle's (two shafts, spur pairs at one module, loose gears on the countershaft, dog
// rings moved by a drum) in a car: its countershaft drives the rear axle through a propshaft, as a layshaft box's
// output does, and it has no reverse.
//
// Layout rules [estimates, after the CG125 record]: the rings pair the speeds off from first up (1-2, 3-4, 5-6), the
// drum reads 1, N, 2, 3, …, the ring as wide as a layshaft box's sleeve, each dog's back-cut 3°.
//
// The dogs' figures (gearbox plan, the designer's parameters: dogs and their free angle):
// - torque on each dog: the loose gear's torque T·u shared by the dogs of one face, at the engine's peak torque in
//   first gear;
// - the knock in the free angle on a stab of the throttle in first: the engine's peak torque turns the input side
//   through the free angle φ before the dogs meet the window's face, so the impact takes E = T·u·φ (the same energy as
//   ½·J·Δω² of the input side it speeds up, research §18.3), an upper bound with the engine's torque there at once.
// Plain maths: no DOM, no text.

import { MANUAL_SPIN_LOSS } from '../drivetrain/elements.ts';
import { pairShifts, type DogRingDesc, type SequentialDesc } from '../drivetrain/layouts/sequential.ts';
import { Degrees, Millimetres, RAD_PER_DEG } from '../shared/units.ts';
import type { GearboxDesign } from './design.ts';
import type { PickedPair } from './teeth.ts';

/** The narrowest dog, degrees of the ring [estimate]: the free angle takes what the dogs leave of the pitch. @source gearboxes/dog-shape */
export const MIN_DOG_DEG = 8;
export const DOG_COUNT = { min: 3, max: 8 };
/** @source gearboxes/dog-shape */
export const DOG_BACKLASH_MIN = 5;
/** The back-cut that holds a dog in under load, degrees (research §5: a few degrees). @source gearboxes/dog-shape */
const BACK_CUT_DEG = 3;
/**
 * Time with no drive on a flat upshift: the ignition cut while the drum turns and the dogs go in, s (gearbox plan: 0.06
 * s with the cut; research §5: Hewland's illustrative 58 ms).
 * @source gearboxes/dog-shape
 */
export const DOG_SHIFT_S = 0.06;

/** Widest free angle the dogs leave: the pitch less two of the narrowest dogs, degrees. */
export const maxDogBacklash = (dogs: number): number => 360 / dogs - 2 * MIN_DOG_DEG;

/** The rings, front to back: the speeds paired off from first up. */
export function dogRings(n: number): DogRingDesc[] {
  const rings: DogRingDesc[] = [];
  for (let k = 1; k <= n; k += 2) rings.push({ id: k + 1 <= n ? `ring-${k}${k + 1}` : `ring-${k}`, front: k, back: k + 1 <= n ? k + 1 : null });
  return rings;
}

/** The drum's detents: first, neutral half a step above it, then the rest, as on a road bike. */
export const dogDrum = (n: number): string[] => ['1', 'N', ...Array.from({ length: n - 1 }, (_, i) => String(i + 2))];

/** The design as a sequential description, from its picked pairs. */
export function dogDesc(d: GearboxDesign, speeds: PickedPair[], ringWidth: number, meshEfficiency: number): SequentialDesc {
  return {
    id: 'designer',
    centreMm: Millimetres(d.centreMm),
    module: Millimetres(d.module),
    pressureAngle: Degrees(d.pressureAngle),
    speeds: speeds.map((p) => ({ teeth: [p.teeth[0], p.teeth[1]], faceWidth: Millimetres(p.faceWidth) })),
    rings: dogRings(speeds.length),
    ringWidth: Millimetres(ringWidth),
    dogs: { teeth: d.dogs, backlashDeg: Degrees(d.dogBacklashDeg), backCutDeg: Degrees(BACK_CUT_DEG) },
    drum: dogDrum(speeds.length),
    // A car has no primary drive: the crank turns the clutch directly (the 3D leaves it out).
    primary: { teeth: [30, 30], module: Millimetres(d.module), faceWidth: Millimetres(ringWidth) },
    spinLoss: MANUAL_SPIN_LOSS,
    meshEfficiency,
  };
}

/** The profile shifts layouts/sequential.ts gives a pair at this centre distance and module. */
export const dogShifts = (d: Pick<GearboxDesign, 'centreMm' | 'module' | 'pressureAngle'>, teeth: [number, number]): [number, number] => pairShifts({ centreMm: Millimetres(d.centreMm), module: Millimetres(d.module), pressureAngle: Degrees(d.pressureAngle) }, teeth);

export interface DogFigures {
  dogs: number;
  backlashDeg: number;
  /** Torque on each dog of first gear at the engine's peak torque, N·m. */
  torquePerDogNm: number;
  /** Energy of the knock in the free angle on a stab of the throttle in first, J. */
  lashJ: number;
  /** Time without drive on each upshift, s. */
  shiftS: number;
}

/** The dogs' figures; `firstOwn` is first gear's own ratio (mainshaft over countershaft). */
export function dogFigures(d: Pick<GearboxDesign, 'dogs' | 'dogBacklashDeg'>, peakNm: number, firstOwn: number): DogFigures {
  const gearNm = peakNm * firstOwn;
  return {
    dogs: d.dogs,
    backlashDeg: d.dogBacklashDeg,
    torquePerDogNm: gearNm / d.dogs,
    lashJ: gearNm * d.dogBacklashDeg * RAD_PER_DEG,
    shiftS: DOG_SHIFT_S,
  };
}
