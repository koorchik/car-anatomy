// The voice of the drivetrains section's pages as WAV files in .tmp/audio (stage V10b), from the same rigs and laws the
// page feeds it from, at 60 frames a second. For a spectrogram: ffmpeg -i <file> -lavfi showspectrumpic out.png
//
//   node scripts/page-voice.ts [car]      the power flow scene: 911 by default, on dry road, one wheel on ice, snow
//   and always: the Tesla's motors through their speed range at full torque and on recovery, and the backlash closing

import { mkdirSync, writeFileSync } from 'node:fs';
import { PageVoice, type PageSoundFrame } from '../src/audio/page-voice.ts';
import { buildCarDrive } from '../src/data/car-drive.ts';
import { cgHeightOf } from '../src/data/drive-layouts.ts';
import { drivelineRecords } from '../src/data/driveline-drive.ts';
import { drivelineById } from '../src/data/drivelines.ts';
import { ELECTRIC_CARS } from '../src/data/electric-cars.ts';
import { stockOf, OneAxleFlow } from '../src/drive-layout/flow-rig.ts';
import { editDriveline, type DrivelineSetup } from '../src/drive-layout/edit-driveline.ts';
import type { MotorAxleDef } from '../src/drivetrain/driveline-record.ts';
import { DiffRig } from '../src/drivetrain/diff-rig.ts';
import { motorLimitNm } from '../src/drivetrain/control/motors.ts';
import { motorSoundSpec, motorTones, newMotorTones, type MotorSoundSpec } from '../src/drivetrain/motor-sound.ts';
import { planElectric } from '../src/scene/driveline/electric-plan.ts';
import { newTyreSlip, tyreSlip } from '../src/vehicle/tyre-slip.ts';
import { floatToWav } from './render-audio.ts';
import type { BodyCarId } from '../src/data/ids.ts';
import { Hertz, Joules, Metres, NewtonMetres, RadPerS, Seconds, Watts } from '../src/shared/units.ts';
import { askedCar } from './asked-car.ts';

export const FS = 48_000;
const FRAME = 1 / 60;
export const silent = (): PageSoundFrame => ({ tyres: null, motors: [], lashJ: Joules(0), pace: 1, dt: Seconds(FRAME) });

/** Plays `seconds` of the voice, a frame of `at(time)` every 1/60 s. */
export function renderPageVoice(seconds: number, at: (t: number, dt: number) => PageSoundFrame, voice = new PageVoice(Hertz(FS))): { l: Float32Array; r: Float32Array } {
  const every = Math.round(FS * FRAME);
  const n = Math.round(seconds / FRAME);
  const l = new Float32Array(n * every);
  const r = new Float32Array(n * every);
  for (let k = 0; k < n; k++) {
    voice.set(at((k + 1) * FRAME, FRAME));
    voice.process(l.subarray(k * every, (k + 1) * every), r.subarray(k * every, (k + 1) * every));
  }
  return { l, r };
}

/** The motors of an electric car of the site with the gears its 3D draws. */
export function motorSoundsOf(id: BodyCarId): Array<{ motor: MotorAxleDef; spec: MotorSoundSpec }> {
  const car = ELECTRIC_CARS.find((c) => c.id === id)!;
  const driveline = drivelineById(id)!;
  return planElectric({ car, driveline }).motors.flatMap((m) => {
    if (!m || !('motors' in driveline.power)) return [];
    const motor = driveline.power.motors[m.which]!;
    return [{ motor, spec: motorSoundSpec(motor, m.first, m.second) }];
  });
}

/** The power flow scene of a car, heard at the real pace. */
export function flowSound(id: BodyCarId, change: Partial<DrivelineSetup>, seconds: number): ReturnType<typeof renderPageVoice> {
  const records = drivelineRecords(id);
  const cgHeightM = cgHeightOf(records.car).m;
  const stock = stockOf(records, Metres(cgHeightM));
  const flow = new OneAxleFlow(records, { cgHeightM: Metres(cgHeightM) });
  flow.apply(editDriveline(stock, change, stock));
  flow.go(true);
  const slip = newTyreSlip();
  return renderPageVoice(seconds, (_t, dt) => {
    flow.advance(Seconds(dt));
    return { ...silent(), tyres: tyreSlip(flow.rig.veh.bus, slip) };
  });
}

/** The backlash of a car's axle closing as the clutch lets the torque in, `lashScale` times the usual one. */
export function lashSound(id: BodyCarId, lashScale: number, seconds: number): ReturnType<typeof renderPageVoice> & { joules: number } {
  const rig = new DiffRig({ build: (differential) => buildCarDrive(id, { differential, lashScale }), factory: { kind: 'open' }, start: { kind: 'open' } });
  rig.go(true);
  let joules = 0;
  const sound = renderPageVoice(seconds, (_t, dt) => {
    rig.advance(Seconds(dt));
    const { solver } = rig.veh;
    const lashJ = solver.lashEnergy;
    solver.lashEnergy = Joules(0);
    joules += lashJ;
    return { ...silent(), lashJ };
  });
  return { ...sound, joules };
}

if (process.argv[1]?.endsWith('page-voice.ts')) {
  const OUT = '.tmp/audio';
  mkdirSync(OUT, { recursive: true });
  const write = (name: string, { l, r }: { l: Float32Array; r: Float32Array }): void => {
    let sum = 0;
    let top = 0;
    for (let i = 0; i < l.length; i++) {
      sum += l[i]! ** 2 + r[i]! ** 2;
      top = Math.max(top, Math.abs(l[i]!), Math.abs(r[i]!));
    }
    writeFileSync(`${OUT}/${name}.wav`, floatToWav(l, r, FS));
    console.log(`${OUT}/${name}.wav`.padEnd(48), `${(l.length / FS).toFixed(1)} s, RMS ${Math.sqrt(sum / 2 / l.length).toFixed(4)}, peak ${top.toFixed(2)}`);
  };
  const id = askedCar(process.argv[2] ?? 'porsche-911-carrera-t-992');
  const driven = drivelineRecords(id).driveline.driven === 'front' ? 0 : 2;
  const ice = ['dry', 'dry', 'dry', 'dry'].map((g, k) => (k === driven ? 'ice' : g)) as unknown as DrivelineSetup['grounds'];
  write(`page-${id}-dry`, flowSound(id, { input: 1 }, 6));
  write(`page-${id}-ice`, flowSound(id, { input: 1, grounds: ice }, 6));
  write(`page-${id}-snow`, flowSound(id, { input: 1, grounds: ['snow', 'snow', 'snow', 'snow'] }, 6));
  const motors = motorSoundsOf('tesla-model-3-lr-awd');
  const tones = motors.map(newMotorTones);
  // Up to 12 000 rpm in 8 s at all the motors have, then down in 4 s recovering a third of it.
  write('page-motors', renderPageVoice(12, (t) => {
    const omega = ((t < 8 ? t / 8 : (12 - t) / 4) * 12_000 * Math.PI) / 30;
    motors.forEach(({ motor, spec }, k) => {
      const limits = { maxNm: motor.maxNm, maxW: Watts(1000 * motor.maxKw), maxOmega: RadPerS((motor.maxRpm * Math.PI) / 30) };
      motorTones(spec, RadPerS(omega), NewtonMetres(t < 8 ? motorLimitNm(limits, RadPerS(omega), 1) : -motorLimitNm(limits, RadPerS(omega), -1) / 3), tones[k]!);
    });
    return { ...silent(), motors: tones };
  }));
  const lash = lashSound(id, 1, 3);
  write('page-lash', lash);
  console.log(`  the backlash gave ${lash.joules.toFixed(2)} J`);
}
