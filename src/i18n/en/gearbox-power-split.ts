import type { GearboxArticle } from '../../drivetrain/catalogue.ts';
import type { GearboxTextEn } from './apply-gearbox.ts';
import type { GearboxId } from '../../data/ids.ts';

/** English for the power-split page's record, by record id. */
export const GEARBOX_POWER_SPLIT_EN: Readonly<Partial<Record<GearboxId, GearboxTextEn>>> = {
  'power-split': {
    verifyNote:
      'Every tooth count of both planetary gearsets, the counter gears and the final drive, and the planet counts, come from the teardown in the ORNL/TM-2010/253 report (Table 2.6). They give a ring-to-differential ratio of 3.268; Toyota states 3.267. ' +
      'MG2’s power, torque and speed (60 kW, 207 N·m, 13,900 rpm) are Toyota’s, from its engineers’ paper on this transaxle (EVS24, 2009); ORNL prints 13,500 rpm. MG1’s power (42 kW) comes from ORNL and Toyota. MG1’s torque (48 N·m) and speed limit (10,000 rpm) are not published for this generation: we took the torque that holds the engine at its peak torque with a margin of one fifth, and the speed with a margin. ' +
      'The module, helix angle and face width, the sun gear’s profile shift (30 + 2·23 = 76, not 78, so without a shift the sun, planets and ring would not fit one carrier), the exact places of the sets and motors along the axis are our estimates; their order (MG1 between the bell housing and the gears, MG2 beyond them) and both motors’ laminations come from the same ORNL teardown. Toyota does not publish the ' +
      'control logic (when to start the engine, what speed to hold it at, how much to take from the battery). We wrote our own from what Toyota says: pulling away and driving up to 70 km/h on electricity, the engine when the pedal is pressed hard, a 180 km/h limit.',
  },
};

/** English for the power-split page's article. */
export const GEARBOX_POWER_SPLIT_ARTICLE_EN: GearboxArticle = {
  lead:
    'A power-split hybrid has no gears to shift, no clutch and no torque converter. One planetary gearset joins the engine, the generator MG1 and the wheels, and the engine speed is not tied to the car’s speed: MG1 sets ' +
    'it. The traction motor MG2 drives the wheels alone or together with the engine, and under braking it returns energy to the battery.',
  how:
    'The engine turns the planet carrier, MG1 sits on the sun gear, and the ring gear drives the wheels. One equation ties the three speeds: 30·ω_MG1 + 78·ω_ring = 108·ω_eng. On the lever diagram these are three axes, and the three points always lie on one straight line: when the ' +
    'ring gear stands still with the car and the engine turns, MG1 spins forward 3.6 times as fast as the engine; when the engine is stopped and the car moves, MG1 spins backward. The engine’s torque splits in the same proportion: 72% goes to the ring gear, 28% to the sun gear, and ' +
    'MG1 has to hold that 28%, or the engine would simply spin it up. While holding it, MG1 generates current that goes to MG2 or to the battery. The harder MG1 brakes, the lower the engine speed, so MG1 together with MG2 works as a continuously variable transmission. When the car ' +
    'goes faster than the engine speed allows, MG1 passes through zero and turns backward: now it draws current itself and works as a motor. There is no reverse gear: to back up, MG2 simply turns in the opposite direction. There is no starter either: MG1 spins the engine up.',
  sound:
    'When pulling away and at low speed you hear only the quiet whine of the motors and the inverter; the engine is off. When it starts, its speed does not follow the car’s: with the pedal pressed hard the engine goes straight to high revs and holds them while the car gathers speed, as ' +
    'with a CVT. ' +
    'This page plays the 2ZR-FXE engine; the motors and gears are silent for now.',
  pros: [
    'The engine runs at efficient revs at any road speed, and at low speed it stops altogether',
    'Mechanically simple: two planetary gearsets with no clutches or brakes, no shifting at all',
    'MG2 returns braking energy to the battery',
  ],
  cons: [
    'Part of the engine’s power passes through MG1 and MG2 as electricity and is lost in the motors and the inverter',
    'When MG1 turns backward at high speed, power circulates in a loop and the losses grow',
    'Top speed is limited by the speeds of MG2 and MG1',
  ],
  cars: [
    'Toyota Prius, third generation (XW30, 2009–2015): Toyota P410',
    'Toyota Prius, second generation (2004): MG2 directly on the ring, no reduction gearset, final drive 4.113',
    'Toyota Camry Hybrid 2007: MG2 reduction gearset 2.478, final drive 3.542',
    'Toyota Prius, fourth generation: the P610 transaxle with parallel shafts instead of the reduction gearset',
  ],
};
