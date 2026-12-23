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
// Every number below is an estimate of ours, the same step for the same word in every car, and `unverified` lists them:
//   - the throttle: half a pedal asks for 59 % in Sport and 66 % in Sport Plus;
//   - the upshift line moves 30 and 60 % of the way to the full-pedal shift, the downshift line sits 13 and 10 % of speed
//     under it in place of 15;
//   - the gear is held through a corner from 0.3 and 0.2 g;
//   - the swap takes 0.9 and 0.8 of its time;
//   - the clutch to the second axle closes 1.25 and 1.5 times as far for the throttle, wakes at 0.6 of the pedal and slip, and in
//     Sport Plus keeps 60 N·m for good;
//   - idle is 150 rpm up.
// An upshift with the floor pedal stays where the car pulls best, in every mode.

import { NEUTRAL_MODE, type DriveModeDef } from '../drivetrain/control/drive-mode.ts';
import { carById } from './cars.ts';
import { drivelineById } from './drivelines.ts';

export interface DriveMode extends DriveModeDef {
  /** The name on the car's switch: a proper name, the same in every language. */
  name: string;
}

export interface DriveModeSet {
  /** The car's own mode first. */
  modes: readonly DriveMode[];
  sources: readonly string[];
  /** The figures that are ours, as paths of DriveModeDef; a mode's launch where the maker only names the function. */
  unverified: readonly string[];
}

const G = 9.81;
const SPORT = { pedalPower: 0.75, shift: { later: 0.3, hysteresis: 0.13, topGear: null, cornerMs2: 0.3 * G, time: 0.9 }, coupling: { preloadNm: 0, gain: 1.25, wake: 0.6 } };
const SPORT_PLUS = { pedalPower: 0.6, shift: { later: 0.6, hysteresis: 0.1, topGear: null, cornerMs2: 0.2 * G, time: 0.8 }, coupling: { preloadNm: 60, gain: 1.5, wake: 0.4 } };
const IDLE_RPM = 150;

const PDK_RELEASE = 'https://newsroom.porsche.com/pdf/cee4a944-8383-4aad-91ae-292679f36277';
const PDK_RELEASE_US = 'https://newsroom.porsche.com/pdf/ff58c04d-0f94-4c82-a778-be44a0d82653';

const PORSCHE: readonly DriveMode[] = [
  { ...NEUTRAL_MODE, id: 'normal', name: 'Normal', launch: 'pedal' },
  { id: 'sport', name: 'Sport', ...SPORT, idleRaiseRpm: IDLE_RPM, launch: 'pedal' },
  { id: 'sport-plus', name: 'Sport Plus', ...SPORT_PLUS, idleRaiseRpm: IDLE_RPM, launch: 'control' },
];
const SHIFT_FIGURES = ['shift.later', 'shift.hysteresis', 'shift.cornerMs2', 'shift.time'];

const SETS: Readonly<Record<string, DriveModeSet>> = {
  'porsche-macan-pdk': {
    modes: PORSCHE,
    sources: ['https://newsroom.porsche.com/dam/jcr:b47ff7c0-5982-4f32-8831-b3eda1ad486e/PAG_Macan_TD_EN.pdf', PDK_RELEASE],
    unverified: ['pedalPower', ...SHIFT_FIGURES, 'coupling', 'idleRaiseRpm'],
  },
  // The 911's eight-speed PDK, whose Sport Plus swaps faster (Porsche's press kit of the 992, 2019). Its idle is not described.
  // Without the Launch Control its start stays the site's protocol, so that the drive of a build with this box has the 0-100
  // the car builder shows.
  dct: {
    modes: PORSCHE.map((m) => ({ ...m, coupling: NEUTRAL_MODE.coupling, idleRaiseRpm: 0, launch: m.launch === 'control' ? m.launch : null })),
    sources: ['https://newsroom.porsche.com/dam/jcr:6b08630c-aa53-442c-911c-d4c2f384c031/Presskit_2020_Porsche_911_Carrera_S_and_Carrera_4S.pdf.PDF', PDK_RELEASE],
    unverified: ['pedalPower', ...SHIFT_FIGURES],
  },
  // The 718 GT4 has a PDK Sport button in place of the modes (its owner's manual of model year 2021, p. 165): up and down at higher
  // revs, and no upshift to seventh by itself. Its Launch Control asks for no mode, so its start is the same in both.
  'dct/porsche-718-cayman-gt4': {
    modes: [
      { ...NEUTRAL_MODE, id: 'normal', name: 'Normal' },
      { ...NEUTRAL_MODE, id: 'pdk-sport', name: 'PDK Sport', shift: { ...SPORT_PLUS.shift, topGear: 6 } },
    ],
    sources: ['https://www.porsche.co.jp/owner_service/manual/pdf/718_GT4_Spyder_2021.pdf', PDK_RELEASE_US],
    unverified: SHIFT_FIGURES,
  },
  // Audi drive select has more settings than these two; only of them does Audi say what they do to the axles and the box.
  'audi-0cj': {
    modes: [
      { ...NEUTRAL_MODE, id: 'auto', name: 'auto' },
      { ...NEUTRAL_MODE, id: 'dynamic', name: 'dynamic', ...SPORT },
    ],
    sources: ['https://www.audi-technology-portal.de/en/download?file=1602', 'https://static.nhtsa.gov/odi/tsbs/2015/MC-10118336-9999.pdf'],
    unverified: ['pedalPower', ...SHIFT_FIGURES, 'coupling'],
  },
};

/** The modes of a gearbox record's control unit; null for a box without any, or whose modes no source describes. */
export const driveModesOfBox = (gearboxId: string | null | undefined): DriveModeSet | null => (gearboxId && SETS[gearboxId]) || null;

/** The gearboxes with modes. */
export const MODE_BOXES: readonly string[] = Object.keys(SETS);

/** The modes of a car as it is made. */
export function driveModesOfCar(carId: string): DriveModeSet | null {
  const power = drivelineById(carId)?.power;
  return driveModesOfBox(power && 'gearbox' in power ? power.gearbox : carById(carId)?.gearbox);
}
