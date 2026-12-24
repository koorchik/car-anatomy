// The voice of the drivetrains section's pages (stage V10b) as the worklet plays it, measured: the motors' tones at the
// frequencies their poles and teeth pass at, the tyres from the page's own rig, the knock of the backlash.

import { describe, expect, it } from 'vitest';
import { FS, flowSound, lashSound, motorSoundsOf, renderPageVoice, silent } from '../scripts/page-voice.ts';
import { goertzel } from '../scripts/analysis.ts';
import { ELECTRIC_TONES, knocksBetween, MOTORS, PageVoice, type PageSoundFrame } from '../src/audio/page-voice.ts';
import { drivelineById } from '../src/data/drivelines.ts';
import { electricCarById } from '../src/data/electric-cars.ts';
import { MOTOR_LEVEL, MOTOR_MESHES, motorSoundSpec, motorTones, newMotorTones, POLE_PAIRS_ESTIMATE, type MotorTones } from '../src/drivetrain/motor-sound.ts';
import type { DrivelineSetup } from '../src/drive-layout/edit-driveline.ts';
import { planElectric } from '../src/scene/driveline/electric-plan.ts';
import { Degrees, Hertz, Joules, Kilowatts, Millimetres, NewtonMetres, RadPerS, Rpm, Seconds } from '../src/shared/units.ts';
import { newTyreSlip, type TyreSlip } from '../src/vehicle/tyre-slip.ts';

const TESLA = 'tesla-model-3-lr-awd';
const CAR = 'porsche-911-carrera-t-992';
const rms = (x: Float32Array): number => Math.sqrt(x.reduce((sum, y) => sum + y * y, 0) / x.length);
const peak = (x: Float32Array): number => x.reduce((m, y) => Math.max(m, Math.abs(y)), 0);
const db = (x: number): number => 20 * Math.log10(x);
const [front, rear] = motorSoundsOf(TESLA) as [ReturnType<typeof motorSoundsOf>[0], ReturnType<typeof motorSoundsOf>[0]];
const tones = ({ spec }: typeof rear, rpm: number, nm: number): MotorTones => motorTones(spec, RadPerS((rpm * Math.PI) / 30), NewtonMetres(nm), newMotorTones());
/** A second of a steady frame, after it has settled. */
const steady = (frame: Partial<PageSoundFrame>): Float32Array => renderPageVoice(1.5, () => ({ ...silent(), ...frame })).l.subarray(FS / 2);

describe('the motor', () => {
  // The rear one: 3 pole pairs, and the two pairs of gears its 3D draws for the 9:1.
  const N = 16_384;
  const bin = FS / N;
  const peakNear = (x: Float32Array, hz: number): { hz: number; amp: number } => {
    let best = { hz: 0, amp: 0 };
    for (let f = hz - 5 * bin; f <= hz + 5 * bin; f += bin / 4) {
      const amp = goertzel(x, f);
      if (amp > best.amp) best = { hz: f, amp };
    }
    return best;
  };

  it.each([3000, 8000])('peaks at its poles’ orders and at both meshes’ tooth orders at %i rpm, to one bin', (rpm) => {
    const x = steady({ motors: [tones(rear, rpm, 200)] }).subarray(0, N);
    expect(rear.motor.polePairs).toBe(3);
    const plan = planElectric({ car: electricCarById(TESLA)!, driveline: drivelineById(TESLA)! }).motors[1]!;
    const [a, b] = plan.first.teeth;
    const [c, d] = plan.second.teeth;
    expect((b * d) / (a * c)).toBeCloseTo(9, 1);
    const turns = rpm / 60;
    for (const [what, hz] of [
      ...ELECTRIC_TONES.map(([k]) => [`${k}·f_e`, k * 3 * turns] as const),
      ['first mesh', a * turns] as const,
      ['second mesh', ((c * a) / b) * turns] as const,
    ]) {
      const p = peakNear(x, hz);
      expect(Math.abs(p.hz - hz), `${what}, ${hz} Hz`).toBeLessThanOrEqual(bin);
      // A tone and not the noise between: half a shaft's turn away there is next to nothing.
      expect(db(p.amp / goertzel(x, hz + turns / 2)), what).toBeGreaterThan(20);
    }
  });

  it('grows louder with the torque, driving or recovering, and an induction rotor is silent without it', () => {
    for (const m of [front, rear]) {
      let before = 0;
      for (const share of [0.1, 0.3, 0.6, 1]) {
        const level = rms(steady({ motors: [tones(m, 4000, share * m.motor.maxNm)] }));
        expect(level).toBeGreaterThan(before * 1.2);
        before = level;
      }
      expect(rms(steady({ motors: [tones(m, 4000, -0.6 * m.motor.maxNm)] }))).toBeGreaterThan(rms(steady({ motors: [tones(m, 4000, -0.1 * m.motor.maxNm)] })));
    }
    expect(tones(front, 4000, 0).electricLevel).toBe(0);
    expect(tones(rear, 4000, 0).electricLevel).toBeGreaterThan(0);
    expect(tones(rear, 4000, 0).electricLevel).toBeLessThan(0.2 * MOTOR_LEVEL);
    expect(peak(steady({ motors: [tones(front, 0, 200), tones(rear, 0, 300)] }))).toBe(0);
  });

  it('takes the poles from the record, and without them estimates them from the kind of rotor', () => {
    const pair = { teeth: [22, 69] as const, module: Millimetres(2), helix: Degrees(25), pressureAngle: Degrees(20), faceMm: Millimetres(22) };
    expect(motorSoundSpec({ maxNm: NewtonMetres(200), maxKw: Kilowatts(100), maxRpm: Rpm(15_000), polePairs: 4 }, pair, pair).polePairs).toBe(4);
    for (const machine of ['permanent-magnet', 'induction'] as const) {
      const spec = motorSoundSpec({ maxNm: NewtonMetres(200), maxKw: Kilowatts(100), maxRpm: Rpm(15_000), machine }, pair, pair);
      expect(spec.polePairs).toBe(POLE_PAIRS_ESTIMATE[machine]);
    }
    expect(front.spec.orders).toHaveLength(MOTOR_MESHES);
    expect(motorSoundsOf(TESLA)).toHaveLength(MOTORS);
  });

  it('glides with a climbing speed instead of climbing frame by frame', () => {
    // The sixth multiple of f_e climbs 30 kHz a second, half a kilohertz a frame. Followed along that very chirp it must
    // be as strong as a steady tone; a pitch that waits for the next frame falls out of step within each.
    const heard = (rate: number): number => {
      const from = 200;
      const seconds = 0.1;
      const { l } = renderPageVoice(seconds, (t) => ({ ...silent(), motors: [{ ...newMotorTones(), electricHz: Hertz(from + rate * t), electricLevel: 0.05 }] }));
      let [re, im] = [0, 0];
      const settled = FS * 0.02;
      for (let i = settled; i < l.length; i++) {
        // The controls move every 16 samples and hold where they get to, half of that ahead.
        const t = (i + 8.5) / FS;
        const phase = 2 * Math.PI * 6 * (from * t + (rate * t * t) / 2);
        re += l[i]! * Math.cos(phase);
        im += l[i]! * Math.sin(phase);
      }
      return Math.hypot(re, im) / (l.length - settled);
    };
    expect(heard(5000) / heard(0)).toBeGreaterThan(0.9);
  });
});

describe('the tyres', () => {
  const slide = (powerW: number, speed: number): TyreSlip => {
    const slip = newTyreSlip();
    slip.powerW[2] = powerW;
    slip.speed[2] = speed;
    return slip;
  };

  it('grow louder with the slip power, and are silent to the last bit at zero slip', () => {
    let before = 0;
    for (const P of [30, 300, 3000, 30_000]) {
      const level = rms(steady({ tyres: slide(P, 3) }));
      expect(level).toBeGreaterThan(before * 2);
      before = level;
    }
    expect(peak(steady({ tyres: slide(0, 0) }))).toBe(0);
  }, 60_000);

  it('are heard on the page’s own rig: a wheel spinning on ice and all of them on snow, over a launch that grips', () => {
    const late = (change: Partial<DrivelineSetup>): number => rms(flowSound(CAR, { input: 1, ...change }, 4).l.subarray(3 * FS));
    const dry = late({});
    // By then the clutch is closed, and on dry road the wheels only roll.
    expect(dry).toBeLessThan(0.002);
    expect(late({ grounds: ['dry', 'dry', 'ice', 'dry'] })).toBeGreaterThan(10 * dry);
    expect(late({ grounds: ['snow', 'snow', 'snow', 'snow'] })).toBeGreaterThan(10 * dry);
  }, 60_000);
});

describe('the backlash', () => {
  it('knocks when the axle has it and closes it, and only then; more of it knocks harder', () => {
    const without = lashSound('bmw-m3-e30', 0, 3);
    const usual = lashSound('bmw-m3-e30', 1, 3);
    const worn = lashSound('bmw-m3-e30', 3, 3);
    expect(without.joules).toBe(0);
    expect(peak(without.l)).toBe(0);
    expect(usual.joules).toBeGreaterThan(0.1);
    expect(peak(usual.l)).toBeGreaterThan(0.05);
    expect(peak(worn.l)).toBeGreaterThan(peak(usual.l));
  }, 60_000);

  it('sounds as √E, at any pace', () => {
    const blow = (lashJ: Joules, pace = 1): Float32Array => {
      let first = true;
      return renderPageVoice(0.5, () => {
        const frame = { ...silent(), pace, lashJ: first ? lashJ : Joules(0) };
        first = false;
        return frame;
      }).l;
    };
    expect(peak(blow(Joules(0.4))) / peak(blow(Joules(0.1)))).toBeCloseTo(2, 1);
    expect(blow(Joules(0.4), 0.1)).toEqual(blow(Joules(0.4)));
  });

  it('gives a replay each knock once, as its time passes it, and none on a jump back', () => {
    const knocks = [{ t: Seconds(0), joules: Joules(1) }, { t: Seconds(0.5), joules: Joules(2) }, { t: Seconds(0.51), joules: Joules(4) }, { t: Seconds(1), joules: Joules(8) }];
    expect(knocksBetween(knocks, Seconds(0.4), Seconds(0.51))).toBe(6);
    expect(knocksBetween(knocks, Seconds(0.51), Seconds(1))).toBe(8);
    expect(knocksBetween(knocks, Seconds(1), Seconds(0))).toBe(0);
    expect(knocksBetween(knocks, Seconds(0.5), Seconds(0.5))).toBe(0);
    let sum = 0;
    for (let k = 0; k < 100; k++) sum += knocksBetween(knocks, Seconds(k / 70 - 0.01), Seconds((k + 1) / 70 - 0.01));
    expect(sum).toBe(15);
  });
});

describe('the page', () => {
  const loud = (): PageSoundFrame => {
    const tyres = newTyreSlip();
    tyres.powerW.fill(20_000);
    tyres.speed.fill(8);
    return { ...silent(), tyres, motors: [tones(front, 5000, 219), tones(rear, 5000, 326)] };
  };

  it('slowed down, the motors are silent and the tyres go on', () => {
    const { motors, tyres } = loud();
    expect(peak(steady({ motors, pace: 0.25 }))).toBe(0);
    expect(rms(steady({ tyres, pace: 0.25 }))).toBeCloseTo(rms(steady({ tyres })), 9);
  });

  it('fades when the frames stop coming, and starts again with them', () => {
    const { voice, play } = playing();
    voice.set(loud());
    expect(peak(play(0.2))).toBeGreaterThan(0.1);
    play(0.6);
    expect(peak(play(0.2))).toBe(0);
    voice.set(loud());
    expect(peak(play(0.2))).toBeGreaterThan(0.1);
  });

  it('is quieter in the cabin than beside the car, and never leaves ±1', () => {
    const level = (position: 'exhaust' | 'cabin'): number => {
      const { voice, play } = playing();
      voice.setListen(position);
      for (let k = 0; k < 30; k++) {
        voice.set(loud());
        play(1 / 60);
      }
      voice.set(loud());
      const x = play(0.2);
      expect(peak(x)).toBeLessThan(1);
      return rms(x);
    };
    expect(level('cabin')).toBeLessThan(0.8 * level('exhaust'));
  });
});

function playing(): { voice: PageVoice; play: (seconds: number) => Float32Array } {
  const voice = new PageVoice(Hertz(FS));
  return {
    voice,
    play: (seconds) => {
      const l = new Float32Array(Math.round(seconds * FS));
      voice.process(l, new Float32Array(l.length));
      return l;
    },
  };
}
