// The keys of the parts, from the cards themselves: a mesh tagged with a key no dictionary has (tag() in model-types.ts)
// does not compile. Types alone, so no model loads another section's cards for them. Which dictionary a scene must have
// registered, and that no two share a key, stays with tests/parts-registry.test.ts.

import type { ABS_PARTS } from './brakes/abs-parts.ts';
import type { CORNER_BRAKE_PARTS } from './brakes/corner-parts.ts';
import type { DRUM_BRAKE_PARTS } from './brakes/drum-parts.ts';
import type { HYDRAULIC_PARTS } from './brakes/hydraulic-parts.ts';
import type { BRAKE_PARTS } from './brakes/parts.ts';
import type { REGEN_PARTS } from './brakes/regen-parts.ts';
import type { BODY_PARTS } from './car/body-parts.ts';
import type { CAR_PARTS } from './car/parts.ts';
import type { CYLINDER_PARTS } from './cylinder/parts.ts';
import type { DRIVELINE_PARTS } from './driveline/parts.ts';
import type { AWD_PARTS } from './gearbox/awd-parts.ts';
import type { DIFF_AXLE_PARTS } from './gearbox/axle-parts.ts';
import type { CVT_PARTS } from './gearbox/cvt-parts.ts';
import type { DCT_PARTS } from './gearbox/dct-parts.ts';
import type { GEARBOX_PARTS } from './gearbox/parts.ts';
import type { PLANETARY_PARTS } from './gearbox/planetary-parts.ts';
import type { POWER_SPLIT_PARTS } from './gearbox/power-split-parts.ts';
import type { SEQUENTIAL_PARTS } from './gearbox/sequential-parts.ts';
import type { TOOTH_PARTS } from './gearbox/tooth-parts.ts';
import type { SUMP_PARTS } from './lubrication/parts.ts';
import type { PARTS } from './parts-info.ts';
import type { AXLE_PARTS, RELAY_PARTS, ROCKER_PARTS, SUSPENSION_PARTS } from './suspension/parts.ts';
import type { SOLID_AXLE_PARTS } from './suspension/solid-parts.ts';
import type { STEERING_PARTS } from './suspension/steering-parts.ts';
import type { TWIST_BEAM_PARTS } from './suspension/twist-beam-parts.ts';
import type { TYRE_PARTS } from './suspension/tyre-parts.ts';
import type { SYSTEM_PARTS } from './systems/parts.ts';
import type { ATTACK_PARTS } from './tyres/attack-parts.ts';
import type { PATCH_PARTS } from './tyres/patch-parts.ts';
import type { RUBBER_PARTS } from './tyres/rubber-parts.ts';
import type { WATER_PARTS } from './tyres/water-parts.ts';

type Cards =
  | typeof ABS_PARTS
  | typeof CORNER_BRAKE_PARTS
  | typeof DRUM_BRAKE_PARTS
  | typeof HYDRAULIC_PARTS
  | typeof BRAKE_PARTS
  | typeof REGEN_PARTS
  | typeof BODY_PARTS
  | typeof CAR_PARTS
  | typeof CYLINDER_PARTS
  | typeof DRIVELINE_PARTS
  | typeof AWD_PARTS
  | typeof DIFF_AXLE_PARTS
  | typeof CVT_PARTS
  | typeof DCT_PARTS
  | typeof GEARBOX_PARTS
  | typeof PLANETARY_PARTS
  | typeof POWER_SPLIT_PARTS
  | typeof SEQUENTIAL_PARTS
  | typeof TOOTH_PARTS
  | typeof SUMP_PARTS
  | typeof PARTS
  | typeof AXLE_PARTS
  | typeof RELAY_PARTS
  | typeof ROCKER_PARTS
  | typeof SUSPENSION_PARTS
  | typeof SOLID_AXLE_PARTS
  | typeof STEERING_PARTS
  | typeof TWIST_BEAM_PARTS
  | typeof TYRE_PARTS
  | typeof SYSTEM_PARTS
  | typeof ATTACK_PARTS
  | typeof PATCH_PARTS
  | typeof RUBBER_PARTS
  | typeof WATER_PARTS;

/** A key some dictionary of the site has a card for. */
export type CardKey = Cards extends infer C ? (C extends unknown ? keyof C & string : never) : never;

/** The axle whose name space a part's key is put into, where the cards of the two differ. */
export type AxleSpace = 'front' | 'rear';

/** A key of a part, or that key in the name space of the axle it is drawn on ('susp.front.spring'), whose cards the model brings. */
export type PartKey = CardKey | `susp.${AxleSpace}.${string}`;

/** The parts of a driveline by their own names: DrivelineTrain puts the prefix of its model before them. */
export type TrainPart = CardKey extends infer K ? (K extends `drv.${infer Part}` | `gbx-awd-${infer Part}` ? Part : never) : never;
