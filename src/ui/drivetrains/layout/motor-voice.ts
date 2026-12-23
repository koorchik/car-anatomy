// What the motors on a car's axles sound like on the drivetrains' pages (stage V8d): the tones of motor-sound.ts for the
// motors of an ElectricRig, with the gears the 3D draws, so that what is heard is what is seen. A scene builds one with
// its car and says every frame how fast its picture goes; the page's voice (voice.ts) plays the tones at the real pace
// alone, for a slowed motor would hum a tone it never has.

import type { ElectricRig } from '../../../drive-layout/electric-rig.ts';
import type { Driveline } from '../../../drivetrain/driveline-record.ts';
import { motorSoundSpec, motorTones, newMotorTones, type MotorSoundSpec, type MotorTones } from '../../../drivetrain/motor-sound.ts';
import type { CarPlan } from '../../../scene/driveline/plan.ts';
import type { ElectricPlan } from '../../../scene/driveline/electric-plan.ts';
import type { SceneVoice } from './voice.ts';

export class MotorVoice {
  private readonly specs: ReadonlyArray<MotorSoundSpec | null>;
  readonly tones: readonly MotorTones[] = [newMotorTones(), newMotorTones()];

  constructor({ power }: Driveline, plan: CarPlan) {
    if (!('motors' in power) || !('motors' in plan)) throw new Error('only a car with motors has their voice');
    const { motors } = plan as ElectricPlan;
    this.specs = ([power.motors.front, power.motors.rear] as const).map((def, a) => (def && motors[a] ? motorSoundSpec(def, motors[a].first, motors[a].second) : null));
  }

  /** Says what the car sounds like now: its motors with their gears, and its tyres. */
  say(voice: SceneVoice, rig: ElectricRig, pace: number): void {
    voice.rig(rig.veh, pace);
    this.specs.forEach((spec, a) => {
      const motor = rig.motor(a as 0 | 1);
      if (spec && motor) motorTones(spec, motor.omega, motor.nm, this.tones[a]!);
    });
    voice.motors(this.tones, pace);
  }
}
