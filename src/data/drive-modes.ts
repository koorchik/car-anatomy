// The drive modes of the site's gearboxes (stage W10): what Normal, Sport and Sport Plus change in the car's controls
// (drivetrain/control/drive-mode.ts), and what of it is published. The set belongs to the gearbox's control unit, so it is
// found by the gearbox record: a car has the modes of the box it is made with, and a build of the car builder those of
// the box put into it.
//
// The makers name what a mode does and publish next to no figure. Porsche says of the PDK (its release on the 718 of 2020)
// that Sport shifts faster, up later and down earlier with a blip, and that Sport Plus is set for the most performance and
// has the Launch Control; of the Macan (manual of 03/2022 and data sheet of 08/2021, docs/research/awd-layouts.md §3.3) that Sport and
// Sport Plus idle higher, that only the Sport Chrono package brings Sport Plus and its Launch Control, that the all-wheel
// drive has a sport setting in Sport Plus, and two times for 0-100 km/h: 6.4 s, and 6.2 s with Sport Plus. Those times are
// a check of the model and no input. Audi says of the Q5 of 2016 that its dynamic mode sends torque to the rear axle earlier
// and at higher levels, and of the box's sister in the A4 that it takes the sport program with sportier points and shorter shifts.
//
// Every number below is an estimate of ours, the same step for the same word in every car (sources/facts/drive-modes):
//   - the throttle: half a pedal asks for 59 % in Sport and 66 % in Sport Plus;
//   - the upshift line moves 30 and 60 % of the way to the full-pedal shift, the downshift line sits 13 and 10 % of speed
//     under it in place of 15;
//   - the gear is held through a corner from 0.3 and 0.2 g, up to the full-pedal shift;
//   - the swap takes 0.9 and 0.8 of its time;
//   - the clutch to the second axle closes 1.25 and 1.5 times as far for the throttle, wakes at 0.6 and 0.4 of the pedal
//     and slip, and in Sport Plus keeps 60 N·m for good;
//   - idle is 150 rpm up;
//   - the stability control lets the car off its turn 1.25 and 1.5 times as far. Porsche says of the 718 of 2016 that the sport
//     setting of its PSM has a higher threshold and gives no figure. There it has a button of its own; here the mode brings it.
// An upshift with the floor pedal stays where the car pulls best, in every mode.

import { NEUTRAL_MODE, type DriveModeDef } from '../drivetrain/control/drive-mode.ts';
import { CrankRpm, G, MetresPerS2, NewtonMetres, Seconds } from '../shared/units.ts';
import { carById } from './cars.ts';
import { drivelineById } from './drivelines.ts';
import { allSources, statedOf, type Source } from '../shared/stated.ts';
import { STATED } from './stated/drive-modes.ts';
import type { BodyCarId, GearboxId } from './ids.ts';
import { keysOf } from '../shared/keys.ts';

export interface DriveMode extends DriveModeDef {
  /** The name on the car's switch: a proper name, the same in every language. */
  name: string;
}

export interface DriveModeSet {
  /** The car's own mode first. */
  modes: readonly DriveMode[];
  sources: readonly Source[];
  /** The figures that are ours, by their path: «modes[1].pedalPower». */
  unverified: readonly string[];
}

/** @source gearboxes/drive-modes */
const SPORT: Pick<DriveModeDef, 'pedalPower' | 'shift' | 'coupling' | 'espBands'> = { pedalPower: 0.75, shift: { later: 0.3, hysteresis: 0.13, topGear: null, cornerMs2: MetresPerS2(0.3 * G), time: Seconds(0.9) }, coupling: { preloadNm: NewtonMetres(0), gain: 1.25, wake: 0.6 }, espBands: 1.25 };
/** @source gearboxes/drive-modes */
const SPORT_PLUS: Pick<DriveModeDef, 'pedalPower' | 'shift' | 'coupling' | 'espBands'> = { pedalPower: 0.6, shift: { later: 0.6, hysteresis: 0.1, topGear: null, cornerMs2: MetresPerS2(0.2 * G), time: Seconds(0.8) }, coupling: { preloadNm: NewtonMetres(60), gain: 1.5, wake: 0.4 }, espBands: 1.5 };
/** @source gearboxes/drive-modes */
const IDLE_RPM = 150;

/** @source gearboxes/drive-modes */
const PORSCHE: readonly DriveMode[] = [
  { ...NEUTRAL_MODE, id: 'normal', name: 'Normal', launch: 'pedal' },
  { id: 'sport', name: 'Sport', ...SPORT, idleRaiseRpm: CrankRpm(IDLE_RPM), launch: 'pedal' },
  { id: 'sport-plus', name: 'Sport Plus', ...SPORT_PLUS, idleRaiseRpm: CrankRpm(IDLE_RPM), launch: 'control' },
];

/** @source gearboxes/drive-modes */
const MODES: Readonly<Partial<Record<BodyCarId | GearboxId, readonly DriveMode[]>>> = {
  'porsche-macan-pdk': PORSCHE,
  // The 718 GT4 has a PDK Sport button in place of the modes (its owner's manual of model year 2021, p. 165): up and down at higher
  // revs, and no upshift to seventh by itself. Its Launch Control asks for no mode, so its start is the same in both.
  'dct/porsche-718-cayman-gt4': [
    { ...NEUTRAL_MODE, id: 'normal', name: 'Normal' },
    { ...NEUTRAL_MODE, id: 'pdk-sport', name: 'PDK Sport', shift: { ...SPORT_PLUS.shift, topGear: 6 } },
  ],
  // Audi drive select has more settings than these two; only of them does Audi say what they do to the axles and the box.
  'audi-0cj': [
    { ...NEUTRAL_MODE, id: 'auto', name: 'auto' },
    { ...NEUTRAL_MODE, id: 'dynamic', name: 'dynamic', ...SPORT },
  ],
};

/** What the site has of a box; the register finds its rows by the same name. */
export const DRIVE_MODES: ReadonlyArray<readonly [string, DriveModeSet]> = keysOf(MODES).map((box) => {
  const stated = statedOf(STATED, box);
  return [box, { modes: MODES[box]!, sources: allSources(stated), unverified: stated.unverified }];
});
const SETS: ReadonlyMap<string, DriveModeSet> = new Map(DRIVE_MODES);

/** The modes of a gearbox record's control unit; null for a box without any, or whose modes no source describes. */
export const driveModesOfBox = (gearboxId: string | null | undefined): DriveModeSet | null => (gearboxId && SETS.get(gearboxId)) || null;

/** The gearboxes with modes. */
export const MODE_BOXES: readonly string[] = Object.keys(MODES);

/** The modes of a car as it is made. */
export function driveModesOfCar(carId: BodyCarId): DriveModeSet | null {
  const power = drivelineById(carId)?.power;
  return driveModesOfBox(power && 'gearbox' in power ? power.gearbox : carById(carId)?.gearbox);
}
