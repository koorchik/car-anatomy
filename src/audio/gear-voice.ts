// The gears' own voice (gearbox plan, the sound): the crunch of a synchroniser forced through and the knock of teeth
// going in (stage K4), the whine of the meshes (stage K5), and the rattle of the loose gears and the knock of the
// driveline's backlash (stage 18b). No DOM and no Web Audio: it runs in the worklet beside EngineSynth, and in Node
// for the tests and the lab's offline rendering.
//
// - Crunch: while the sleeve skips over the dog teeth, each tooth gives a knock, so the voice is a sawtooth at the
//   skipping rate z·|Δω|/2π (synchro.ts) with a grain of noise on every tooth, through a 2–5 kHz band (gearbox plan).
//   Its pitch falls as the cone and the knocks bring the speeds together.
// - Clunk: a short knock of a few case modes, its amplitude ∝ √E of the knock's energy E = ½·J·Δω² (gearbox plan).
//
// - Whine (gear-whine.ts gives each mesh's tooth frequency and level): s = Σ_k a_k·sin(k·φ), k = 1…3, times
//   (1 + m·cos θ_shaft) with m = 0.1, so the runout of the shaft puts sidebands at ±n_shaft/60 round every tone and
//   makes it rough (Brecher, research §18.1). Each mesh keeps its own phase and integrates its frequency, so the tone
//   stays continuous across the simulation's steps. On the coasting flank the level is 0.7 and the second and third
//   harmonics shift in phase, so the tone changes when the foot comes off. The sum goes through three case resonances
//   (1.2, 2.1 and 3.4 kHz, Q 6), so the level rises and falls as a tone sweeps through them, as on NASA's rig.
//
// - Rattle (gear-rattle.ts gives the impacts): every strike of a loose gear on a flank rings a bank of four case and
//   gear modes between 1 and 4 kHz (gearbox plan), its amplitude ∝ the strike's speed. The measured band of rattle
//   impacts is 450–4000 Hz (research §18.2).
// - Backlash knock: when the driveline's backlash closes (solver.ts, Lagerberg's model) the shafts and the axle ring
//   lower and longer than a tooth, ∝ √E of the impact as the gear knock.
//
// - Light (the ladder's second rung on a weak device, load-ladder.ts): the whine keeps only its first harmonic and the
//   rattle's strikes are left out, the two parts that cost the most per sample.
//
// The crunch's, the knocks' and the rattle's levels are set by ear against the engine [estimate]; the whine's comes
// from the car's trim (gear-trim.ts, scripts/calibrate-gears.ts).

import { Biquad, Noise } from './dsp.ts';
import type { GearSound } from '../drivetrain/synchro.ts';
import type { MeshWhine } from '../drivetrain/gear-whine.ts';
import type { Hertz, Joules, RadPerS } from '../shared/units.ts';

const TAU = 2 * Math.PI;

/** Peak level of a crunch before the band, against the engine's soft-clipped ±1 [estimate]. @source sound/crunch */
const CRUNCH_GAIN = 0.35;
/** Band of the crunch, Hz (gearbox plan). @source sound/crunch */
const CRUNCH_BAND: readonly [number, number] = [2000, 5000];
/** The crunch comes in over this time and dies away over the second, s [estimate]. @source sound/crunch */
const CRUNCH_ATTACK_S = 0.003;
/** @source sound/crunch */
const CRUNCH_RELEASE_S = 0.025;
/** Modes of the knock, Hz [estimate: a gearbox case rings in the low kilohertz], their weights and Q. @source sound/clunk */
const CLUNK_MODES: ReadonlyArray<readonly [number, number]> = [
  [1150, 1],
  [2300, 0.6],
  [3650, 0.35],
];
/** @source sound/clunk */
const CLUNK_Q = 18;
/** Energy of a knock heard at full level, J [estimate]: amplitude √(E/E_ref), at most 1. @source sound/clunk */
const CLUNK_REF_J = 0.05;
/** @source sound/clunk */
const CLUNK_GAIN = 0.5;

/** Modes of a rattle strike, Hz, and their weights [estimate: four between 1 and 4 kHz, the gearbox plan], and their Q. @source sound/rattle-voice */
const RATTLE_MODES: ReadonlyArray<readonly [number, number]> = [
  [1050, 1],
  [1700, 0.8],
  [2600, 0.6],
  [3800, 0.4],
];
/** @source sound/rattle-voice */
const RATTLE_Q = 25;
/** Level of a strike per rad/s of its speed, and the most one strike gives [estimates]. @source sound/rattle-voice */
const RATTLE_GAIN = 0.06;
/** @source sound/rattle-voice */
const RATTLE_MAX = 0.6;
/** Modes of the backlash knock, Hz, their weights and Q [estimate: the axle and the shafts ring lower than a tooth]. @source sound/lash-voice */
const LASH_MODES: ReadonlyArray<readonly [number, number]> = [
  [320, 1],
  [610, 0.7],
  [1250, 0.4],
];
/** @source sound/lash-voice */
const LASH_Q = 14;
/** Energy of a backlash knock heard at full level, J [estimate], and its level. @source sound/lash-voice */
const LASH_REF_J = 2;
/** @source sound/lash-voice */
const LASH_GAIN = 0.6;

/** Weights of the whine's first three harmonics [estimate; research §18.1: harmonics 1–3]. @source sound/whine-voice */
const WHINE_HARMONICS: readonly [number, number, number] = [1, 0.5, 0.25];
/** Depth of the shaft-rate modulation that makes the sidebands (gearbox plan). @source sound/whine-voice */
const WHINE_MODULATION = 0.1;
/** On the coasting flank: the level, and the phase shift of the second and third harmonics, rad (gearbox plan) [estimate]. @source sound/whine-voice */
const COAST_LEVEL = 0.7;
/** @source sound/whine-voice */
const COAST_PHASE: readonly [number, number] = [Math.PI / 2, Math.PI];
/** The case's resonances, Hz, their Q and how far they lift a tone that sits on one, dB (gearbox plan) [estimates]. @source sound/whine-voice */
const CASE_MODES = [1200, 2100, 3400] as const;
/** @source sound/whine-voice */
const CASE_Q = 6;
/** @source sound/whine-voice */
const CASE_LIFT_DB = 12;
/** The whine's level and pitch follow the simulation within these times, s: no zipper between its steps. @source sound/numerics */
const WHINE_LEVEL_S = 0.004;
/** @source sound/numerics */
const WHINE_PITCH_S = 0.001;
/** And the change of flank within this, s. @source sound/numerics */
const COAST_S = 0.03;

/** @source sound/crunch, sound/clunk, sound/rattle-voice, sound/lash-voice, sound/whine-voice */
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

  constructor(fs: Hertz) {
    this.fs = fs;
    this.hp.highpass(CRUNCH_BAND[0] as Hertz, 0.7, fs);
    this.lp.lowpass(CRUNCH_BAND[1] as Hertz, 0.7, fs);
    this.modes = CLUNK_MODES.map(([hz]) => new Biquad().bandpass(hz as Hertz, CLUNK_Q, fs));
    this.rattleModes = RATTLE_MODES.map(([hz]) => new Biquad().bandpass(hz as Hertz, RATTLE_Q, fs));
    this.lashModes = LASH_MODES.map(([hz]) => new Biquad().bandpass(hz as Hertz, LASH_Q, fs));
    this.attack = 1 - Math.exp(-1 / (CRUNCH_ATTACK_S * fs));
    this.release = 1 - Math.exp(-1 / (CRUNCH_RELEASE_S * fs));
    // The pitch follows the slip within a millisecond: a step of the simulation lasts a third of one.
    this.glide = 1 - Math.exp(-1 / (0.001 * fs));
    this.caseModes = CASE_MODES.map((hz) => new Biquad().peaking(hz as Hertz, CASE_Q, CASE_LIFT_DB, fs));
    this.levelGlide = 1 - Math.exp(-1 / (WHINE_LEVEL_S * fs));
    this.pitchGlide = 1 - Math.exp(-1 / (WHINE_PITCH_S * fs));
    this.coastGlide = 1 - Math.exp(-1 / (COAST_S * fs));
  }

  /** The ladder's light voice: the whine's first harmonic alone, and no rattle. */
  light = false;

  /** The transmission's sound on this step. Takes the knock's energy out of `sound` (it sets clunkJ back to 0). */
  set(sound: GearSound): void {
    this.setWhine(sound.whine);
    if (sound.crunchHz > 0) {
      this.targetHz = sound.crunchHz;
      if (this.hz === 0) this.hz = sound.crunchHz;
    } else this.targetHz = 0;
    if (sound.clunkJ > 0) {
      this.kick += Math.min(1, Math.sqrt(sound.clunkJ / CLUNK_REF_J));
      sound.clunkJ = 0 as Joules;
    }
    if (sound.rattle) {
      if (!this.light) this.rattleKick += Math.min(RATTLE_MAX, RATTLE_GAIN * sound.rattle);
      sound.rattle = 0 as RadPerS;
    }
    if (sound.lashJ) {
      this.lashKick += Math.min(1, Math.sqrt(sound.lashJ / LASH_REF_J));
      sound.lashJ = 0 as Joules;
    }
  }

  /** Whether the voice is silent and nothing is coming: the synth can skip it. */
  get idle(): boolean {
    return this.targetHz === 0 && this.env < 1e-5 && this.kick === 0 && this.rattleKick === 0 && this.lashKick === 0 && this.ringing < 1e-6;
  }

  private ringing = 0;
  private readonly rattleModes: Biquad[];
  private readonly lashModes: Biquad[];
  /** Impulses waiting for the next sample: the rattle's strikes and the backlash's knock. */
  private rattleKick = 0;
  private lashKick = 0;

  // The whine: per mesh, tooth phase (cycles), shaft phase, and pitch and level now and where they head.
  private whineSize = 0;
  private toothPhase = new Float64Array(0);
  private shaftPhase = new Float64Array(0);
  private whineHz = new Float64Array(0);
  private whineTargetHz = new Float64Array(0);
  private shaftHz = new Float64Array(0);
  private whineLevel = new Float64Array(0);
  private whineTarget = new Float64Array(0);
  private coast = 0;
  private coastTarget = 0;
  private readonly caseModes: Biquad[];
  private readonly levelGlide: number;
  private readonly pitchGlide: number;
  private readonly coastGlide: number;
  private whineAwake = false;

  /** The meshes' whine on this step. */
  setWhine(w: MeshWhine | undefined): void {
    if (!w) {
      this.whineTarget.fill(0);
      return;
    }
    if (w.count !== this.whineSize) this.resize(w.count);
    for (let j = 0; j < w.count; j++) {
      const hz = w.hz[j]!;
      // A tone past the band the voice can make is left out rather than folded back.
      this.whineTarget[j] = hz > 20 && hz < 0.45 * this.fs ? w.level[j]! : 0;
      if (this.whineLevel[j] === 0) this.whineHz[j] = hz;
      this.whineTargetHz[j] = hz;
      this.shaftHz[j] = w.shaftHz[j]!;
      if (this.whineTarget[j]! > 0) this.whineAwake = true;
    }
    this.coastTarget = w.coast;
  }

  private resize(n: number): void {
    this.whineSize = n;
    this.toothPhase = new Float64Array(n);
    this.shaftPhase = new Float64Array(n);
    this.whineHz = new Float64Array(n);
    this.whineTargetHz = new Float64Array(n);
    this.shaftHz = new Float64Array(n);
    this.whineLevel = new Float64Array(n);
    this.whineTarget = new Float64Array(n);
  }

  /** Whether the whine is silent and nothing is coming: the synth can skip it. */
  get whineIdle(): boolean {
    return !this.whineAwake;
  }

  /** One sample of the whine, after the case. */
  whine(): number {
    if (!this.whineAwake) return 0;
    const fs = this.fs;
    this.coast += (this.coastTarget - this.coast) * this.coastGlide;
    const flank = 1 - (1 - COAST_LEVEL) * this.coast;
    const full = !this.light;
    // The upper harmonics' phase on the coast flank: four sines a sample the light voice has no use for.
    const c2 = full ? Math.cos(COAST_PHASE[0] * this.coast) : 0;
    const s2 = full ? Math.sin(COAST_PHASE[0] * this.coast) : 0;
    const c3 = full ? Math.cos(COAST_PHASE[1] * this.coast) : 0;
    const s3 = full ? Math.sin(COAST_PHASE[1] * this.coast) : 0;
    const a1 = WHINE_HARMONICS[0];
    const a2 = WHINE_HARMONICS[1];
    const a3 = WHINE_HARMONICS[2];
    const nyquist = 0.45 * fs;
    let sum = 0;
    let any = false;
    for (let j = 0; j < this.whineSize; j++) {
      const target = this.whineTarget[j]!;
      let level = this.whineLevel[j]!;
      level += (target - level) * this.levelGlide;
      if (level < 1e-7 && target === 0) level = 0;
      this.whineLevel[j] = level;
      if (level === 0) continue;
      any = true;
      const hz = (this.whineHz[j] = this.whineHz[j]! + (this.whineTargetHz[j]! - this.whineHz[j]!) * this.pitchGlide);
      let p = this.toothPhase[j]! + hz / fs;
      p -= Math.floor(p);
      this.toothPhase[j] = p;
      let q = this.shaftPhase[j]! + this.shaftHz[j]! / fs;
      q -= Math.floor(q);
      this.shaftPhase[j] = q;
      const sn = Math.sin(TAU * p);
      let tone = a1 * sn;
      if (full) {
        const cs = Math.cos(TAU * p);
        // sin 2φ, cos 2φ, sin 3φ, cos 3φ from the first harmonic: one sine and one cosine per mesh.
        const sn2 = 2 * sn * cs;
        const cs2 = cs * cs - sn * sn;
        const sn3 = sn * (3 - 4 * sn * sn);
        const cs3 = cs * (4 * cs * cs - 3);
        if (2 * hz < nyquist) tone += a2 * (sn2 * c2 + cs2 * s2);
        if (3 * hz < nyquist) tone += a3 * (sn3 * c3 + cs3 * s3);
      }
      sum += tone * (1 + WHINE_MODULATION * Math.cos(TAU * q)) * level;
    }
    let y = sum * flank;
    const modes = this.caseModes;
    for (let m = 0; m < modes.length; m++) y = modes[m]!.process(y);
    if (!any && Math.abs(y) < 1e-7) this.whineAwake = false;
    return y;
  }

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
    let rattle = 0;
    const r = this.rattleKick;
    this.rattleKick = 0;
    for (let m = 0; m < this.rattleModes.length; m++) {
      const y = this.rattleModes[m]!.process(r * RATTLE_Q);
      energy += y * y;
      rattle += y * RATTLE_MODES[m]![1];
    }
    let lash = 0;
    const l = this.lashKick;
    this.lashKick = 0;
    for (let m = 0; m < this.lashModes.length; m++) {
      const y = this.lashModes[m]!.process(l * LASH_Q);
      energy += y * y;
      lash += y * LASH_MODES[m]![1];
    }
    this.ringing = energy;
    return crunch + clunk * CLUNK_GAIN + rattle + lash * LASH_GAIN;
  }
}

/** Renders a sequence of sound states, one per `every` samples, into a buffer: the lab's offline sound and the tests. */
export function renderGearSound(states: (i: number, into: GearSound) => void, steps: number, every: number, fs: Hertz): Float32Array<ArrayBuffer> {
  const voice = new GearVoice(fs);
  const out = new Float32Array(steps * every);
  const sound: GearSound = { crunchHz: 0 as Hertz, clunkJ: 0 as Joules };
  for (let i = 0; i < steps; i++) {
    sound.crunchHz = 0 as Hertz;
    states(i, sound);
    voice.set(sound);
    for (let k = 0; k < every; k++) out[i * every + k] = voice.next() + voice.whine();
  }
  return out;
}
