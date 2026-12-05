// The gears' own voice, smallest version (gearbox plan, the sound; stage K4): the crunch of a synchroniser forced
// through and the knock of teeth going in. The whine of the meshes and the rattle of loose gears come later (stages
// 5 and 18b). No DOM and no Web Audio: it runs in the worklet beside EngineSynth, and in Node for the tests and the
// lab's offline rendering.
//
// - Crunch: while the sleeve skips over the dog teeth, each tooth gives a knock, so the voice is a sawtooth at the
//   skipping rate z·|Δω|/2π (synchro.ts) with a grain of noise on every tooth, through a 2–5 kHz band (gearbox plan).
//   Its pitch falls as the cone and the knocks bring the speeds together.
// - Clunk: a short knock of a few case modes, its amplitude ∝ √E of the knock's energy E = ½·J·Δω² (gearbox plan).
//
// The levels are set by ear against the engine [estimate]; scripts/calibrate-gears.ts will set them from measurements
// with the whine (stage 5).

import { Biquad, Noise } from './dsp.ts';
import type { GearSound } from '../drivetrain/synchro.ts';

/** Peak level of a crunch before the band, against the engine's soft-clipped ±1 [estimate]. */
const CRUNCH_GAIN = 0.35;
/** Band of the crunch, Hz (gearbox plan). */
const CRUNCH_BAND: readonly [number, number] = [2000, 5000];
/** The crunch comes in over this time and dies away over the second, s [estimate]. */
const CRUNCH_ATTACK_S = 0.003;
const CRUNCH_RELEASE_S = 0.025;
/** Modes of the knock, Hz [estimate: a gearbox case rings in the low kilohertz], their weights and Q. */
const CLUNK_MODES: ReadonlyArray<readonly [number, number]> = [
  [1150, 1],
  [2300, 0.6],
  [3650, 0.35],
];
const CLUNK_Q = 18;
/** Energy of a knock heard at full level, J [estimate]: amplitude √(E/E_ref), at most 1. */
const CLUNK_REF_J = 0.05;
const CLUNK_GAIN = 0.5;

export class GearVoice {
  private readonly fs: number;
  private readonly noise = new Noise(0x51ed2701);
  private readonly hp = new Biquad();
  private readonly lp = new Biquad();
  private readonly modes: Biquad[];
  private phase = 0;
  /** Skipping rate now and where it heads, Hz. */
  private hz = 0;
  private targetHz = 0;
  private env = 0;
  private grain = 1;
  /** Impulse waiting for the next sample: the knock's amplitude. */
  private kick = 0;
  private readonly attack: number;
  private readonly release: number;
  private readonly glide: number;

  constructor(fs: number) {
    this.fs = fs;
    this.hp.highpass(CRUNCH_BAND[0], 0.7, fs);
    this.lp.lowpass(CRUNCH_BAND[1], 0.7, fs);
    this.modes = CLUNK_MODES.map(([hz]) => new Biquad().bandpass(hz, CLUNK_Q, fs));
    this.attack = 1 - Math.exp(-1 / (CRUNCH_ATTACK_S * fs));
    this.release = 1 - Math.exp(-1 / (CRUNCH_RELEASE_S * fs));
    // The pitch follows the slip within a millisecond: a step of the simulation lasts a third of one.
    this.glide = 1 - Math.exp(-1 / (0.001 * fs));
  }

  /** The transmission's sound on this step. Takes the knock's energy out of `sound` (it sets clunkJ back to 0). */
  set(sound: GearSound): void {
    if (sound.crunchHz > 0) {
      this.targetHz = sound.crunchHz;
      if (this.hz === 0) this.hz = sound.crunchHz;
    } else this.targetHz = 0;
    if (sound.clunkJ > 0) {
      this.kick += Math.min(1, Math.sqrt(sound.clunkJ / CLUNK_REF_J));
      sound.clunkJ = 0;
    }
  }

  /** Whether the voice is silent and nothing is coming: the synth can skip it. */
  get idle(): boolean {
    return this.targetHz === 0 && this.env < 1e-5 && this.kick === 0 && this.ringing < 1e-6;
  }

  private ringing = 0;

  /** One sample. */
  next(): number {
    const on = this.targetHz > 0;
    this.env += ((on ? 1 : 0) - this.env) * (on ? this.attack : this.release);
    if (on) this.hz += (this.targetHz - this.hz) * this.glide;
    let crunch = 0;
    if (this.env > 1e-5 && this.hz > 0) {
      this.phase += this.hz / this.fs;
      if (this.phase >= 1) {
        this.phase -= Math.floor(this.phase);
        // Every tooth knocks a little differently.
        this.grain = 0.75 + 0.5 * this.noise.unit();
      }
      // The tooth's knock: the sawtooth's fall, and a grain of noise that dies within the tooth.
      const saw = 1 - 2 * this.phase;
      crunch = (saw * 0.8 + this.noise.next() * 0.5 * (1 - this.phase) ** 3) * this.grain * this.env;
      crunch = this.lp.process(this.hp.process(crunch)) * CRUNCH_GAIN;
    } else if (!on) this.hz = 0;

    let clunk = 0;
    const x = this.kick;
    this.kick = 0;
    let energy = 0;
    for (let m = 0; m < this.modes.length; m++) {
      const y = this.modes[m]!.process(x * CLUNK_Q);
      energy += y * y;
      clunk += y * CLUNK_MODES[m]![1];
    }
    this.ringing = energy;
    return crunch + clunk * CLUNK_GAIN;
  }
}

/** Renders a sequence of sound states, one per `every` samples, into a buffer: the lab's offline sound and the tests. */
export function renderGearSound(states: (i: number, into: GearSound) => void, steps: number, every: number, fs: number): Float32Array<ArrayBuffer> {
  const voice = new GearVoice(fs);
  const out = new Float32Array(steps * every);
  const sound: GearSound = { crunchHz: 0, clunkJ: 0 };
  for (let i = 0; i < steps; i++) {
    sound.crunchHz = 0;
    states(i, sound);
    voice.set(sound);
    for (let k = 0; k < every; k++) out[i * every + k] = voice.next();
  }
  return out;
}
