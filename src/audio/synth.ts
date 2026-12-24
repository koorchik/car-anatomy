// Physically informed engine sound. No samples: every noise is derived from the crank angle.
//
//   cylinder blowdown pulses -> primary pipes -> collectors -> mid pipes -> mufflers (tone, then diffusion) -> tailpipe
//   intake suction pulses    -> runners -> plenum
//   ignition events          -> block structure resonances
//   pumps, belts, valve gear -> machine noise that never stops between the firings
//
// This follows the structure of the pipe models in the Sound Design Toolkit and of
// Baldan et al., "Physically informed car engine sound synthesis" (2015).

import { mod, type Engine } from '../engine/kinematics.ts';
import { EngineSim, type EngineSnapshot, type SimParams } from '../engine/sim.ts';
import type { ValveTiming } from '../engine/spec.ts';
import type { SuperchargerKind } from '../engine/systems-spec.ts';
import { interpolate, liveTiming } from '../engine/valve-control.ts';
import { LOUDNESS_TRIM } from './loudness-trim.ts';
import { AllPass, Biquad, Delay, Noise, OnePoleHP, OnePoleLP, Pipe, softClip } from './dsp.ts';
import { GearVoice } from './gear-voice.ts';
import { TyreVoice, TYRES_AT } from './tyre-voice.ts';

export type ListenPosition = 'exhaust' | 'bay' | 'cabin';

/**
 * The gears' whine at each listening position, against its level by the exhaust (gearbox plan, mixing) [estimates].
 * By the exhaust the car's trim sets it GEAR_MARGIN_DB under the engine on the pull in second. The bound for the
 * others: SMT measured a mature electric car's gear orders at the driver's ear more than 20 dBA under the total noise,
 * with only the road to mask them (research §18.1), so with an engine running they sit at least that far under
 * anywhere. The cabin's filter takes the engine's highs and the bay's mix has less exhaust, so the whine's share grows
 * there by itself: these gains keep it 20–25 dBA under on the pull in second in every car that whines
 * (tests/drivetrain-sound.test.ts 5), the largest share in the cabin, where the box reaches through the floor and the
 * tunnel. The M3 E46, whose cabin hears the least of its engine, bounds the cabin's from above; the E30 bounds the
 * bay's from below and the Civic keeps the two apart, so both sit within a tenth of a decibel of a bound.
 * @source sound/gear-mix
 */
export const GEAR_AT: Record<ListenPosition, number> = { exhaust: 1, bay: 0.538, cabin: 0.73 };
/**
 * The box's own noises, its crunch, knocks and rattle, outside the car and in its cabin [estimates]. The housing that
 * whines gives them off as well, so from under the hood into the cabin they grow as much as the whine does.
 * @source sound/gear-mix
 */
const BOX_NOISE_AT = { outside: 0.6, cabin: (0.6 * GEAR_AT.cabin) / GEAR_AT.bay };
/**
 * "Gearbox only": the engine falls silent and the gears are heard as in an electric car, where no engine masks them.
 * A linear gain over the whine's level by the exhaust, +20 dB: most of the margin the trim took away comes back, and
 * the whine stays a little under the level the engine had.
 * @source sound/gear-mix
 */
export const GEAR_ONLY_MAKEUP = 10;

/** Exhaust gas in the primary pipe at load, some 950 K: √(1.35·287·T). Past the collector it has cooled to about 600 K. @source sound/speed-of-sound */
const PRIMARY_SOUND_SPEED = 600; // m/s
/** @source sound/speed-of-sound */
const HOT_SOUND_SPEED = 480; // m/s
/** The port in the head belongs to the primary: a header's length is given from the flange, and the valve sits this far behind it [typical]. @source sound/head-port */
export const PORT_M = 0.09;
/** @source sound/speed-of-sound */
const COLD_SOUND_SPEED = 345; // m/s in intake air
/**
 * A runner is open to the plenum at one end and all but shut by its valve at the other, so a wave comes back turned
 * over and the runner sounds at a quarter wave, c/4L. The part that comes back is an estimate.
 * @source sound/quarter-wave
 */
const RUNNER_END = -0.55;

export interface SynthCylinder {
  fire: number;
  /** Crank angle at which the exhaust opens. */
  evo: number;
  /** Crank angle at which the intake opens. */
  ivo: number;
  group: number;
  headerM: number;
}

export interface SynthConfig {
  sim: SimParams;
  cylinders: SynthCylinder[];
  groupPans: number[];
  pipeM: number;
  open: number;
  rasp: number;
  trim: number;
  isDiesel: boolean;
  /** Exhaust port opens abruptly, as in a Wankel engine. */
  sharpPort: boolean;
  rough: number;
  pops: number;
  /** Audible share of the turbo's whistle. */
  turboWhine: number;
  /** Audible share of the boost dumped when the throttle closes. */
  blowoff: number;
  displacementCc: number;
  /** Number of turbochargers, 0 for none. */
  turbos: number;
  /** Power one turbocharger is sized for, hp: a small wheel turns faster. */
  turboHp: number;
  /** Mechanical supercharger, a whine locked to the crank. */
  supercharger: SuperchargerKind | null;
  /** Intake runner length, metres. */
  intakeM: number;
  /** Variable valve gear: what the live events are measured against. The gear itself is in sim.valves. */
  valves?: SynthValves;
}

export interface SynthValves {
  /** Events at park on the main cam, which evo and ivo of each cylinder already hold. */
  timing: ValveTiming;
  compression: number;
  /** Rod length over stroke, for the cylinder volume at the moment the exhaust opens. */
  rodRatio: number;
}

/** Share of the spacing of two rotors, or two cylinders [estimate, fitted to recordings of one car, an RX-8]. @source sound/runner-offsets */
const PAIR_OFF_CENTRE = 0.25;

/**
 * How much longer (+) or shorter (-) each cylinder's primary pipe is than the collector's average, metres, by cylinder
 * number. The collector sits amidships of the cylinders it serves, so the end ones reach further along the crank. Two
 * rotors or two cylinders would then be exactly alike, which no manifold makes them: there it sits PAIR_OFF_CENTRE of
 * their spacing to one side. The path difference grows into a phase difference with frequency, which is one source of a
 * real engine's orders between the firing ones (SAE 2003-01-1657 for Y-pipe branches; compared with recordings in
 * docs/engine-sound-model.md).
 * @source sound/runner-offsets
 */
export function runnerOffsets(engine: Engine): Map<number, number> {
  const offsets = new Map<number, number>();
  for (const group of engine.spec.exhaust.groups) {
    const served = engine.cylinders.filter((c) => group.includes(c.n));
    const zs = served.map((c) => c.z);
    const [low, high] = [Math.min(...zs), Math.max(...zs)];
    const pair = new Set(zs).size === 2;
    const middle = (low + high) / 2 + (pair ? PAIR_OFF_CENTRE * (high - low) : 0);
    const reach = zs.map((z) => Math.abs(z - middle));
    const mean = reach.reduce((a, b) => a + b, 0) / Math.max(1, reach.length);
    served.forEach((c, i) => offsets.set(c.n, (reach[i]! - mean) / 1000));
  }
  return offsets;
}

/** Shortest primary pipe the offsets may leave, metres. @source sound/runner-offsets */
const MIN_RUNNER_M = 0.1;

/**
 * Where a Wankel chamber uncovers its ports, shares of its cycle of 1080° of the shaft: the exhaust 75° before the largest
 * volume and the intake 32° after the smallest, as in the RX-7 of 1992.
 * @source sound/rotor-ports
 */
const ROTOR_PORTS = { exhaust: 0.18, intake: 0.53 };

/** @source sound/crank-events, sound/rotor-ports */
export function synthConfig(engine: Engine, trimOverride?: number): SynthConfig {
  const spec = engine.spec;
  const header = spec.exhaust.headerM;
  const groups = spec.exhaust.groups;
  const groupOf = new Map<number, number>();
  groups.forEach((g, i) => g.forEach((n) => groupOf.set(n, i)));
  const pans = spec.exhaust.pans ?? groups.map(() => 0);
  const offsets = runnerOffsets(engine);
  const isRotary = engine.isRotary;
  const turbos = { na: 0, turbo: 1, 'twin-turbo': 2, 'quad-turbo': 4, supercharged: 0 }[spec.aspiration];
  const tuning = spec.tuning;
  return {
    sim: {
      cylinders: spec.cylinders,
      cycle: engine.cycle,
      // A rotor fires once per shaft turn, a piston once every two.
      firesPerRev: isRotary ? spec.cylinders : spec.cylinders / 2,
      idleRpm: spec.idleRpm,
      redlineRpm: spec.redlineRpm,
      revTimeS: spec.revTimeS,
      rough: spec.rough,
      turbo: turbos > 0,
      torqueTable: tuning?.torqueTable,
      boostLagS: tuning?.boostLagS,
      catches: tuning?.catches,
      boostRatio: tuning?.boostRatio,
      supercharger: tuning?.supercharger || undefined,
      valves: spec.vvt,
    },
    cylinders: engine.cylinders.map((c) => ({
      fire: c.fire,
      evo: mod(c.fire + (isRotary ? ROTOR_PORTS.exhaust * engine.cycle : engine.timing.exhaustOpen), engine.cycle),
      ivo: mod(c.fire + (isRotary ? ROTOR_PORTS.intake * engine.cycle : engine.timing.intakeOpen), engine.cycle),
      group: groupOf.get(c.n) ?? 0,
      // Lengths given pipe by pipe already hold their differences.
      headerM: typeof header === 'number' ? Math.max(MIN_RUNNER_M, header + (offsets.get(c.n) ?? 0)) : (header[c.n - 1] ?? 0.6),
    })),
    groupPans: pans,
    pipeM: spec.exhaust.pipeM,
    open: spec.exhaust.open,
    rasp: spec.exhaust.rasp,
    trim: trimOverride ?? tuning?.trim ?? LOUDNESS_TRIM[spec.id] ?? 0.4,
    isDiesel: spec.fuel === 'diesel',
    sharpPort: isRotary,
    rough: spec.rough,
    pops: spec.pops,
    turboWhine: spec.turboWhine,
    blowoff: spec.blowoff,
    displacementCc: engine.displacementCc,
    turbos,
    turboHp: spec.turboHp,
    supercharger: tuning?.supercharger || null,
    intakeM: tuning?.intakeM ?? 0.32,
    valves: spec.vvt && !isRotary ? { timing: engine.timing, compression: spec.compression, rodRatio: spec.rodRatio } : undefined,
  };
}

/** Cylinder volume over the chamber volume at a crank angle after firing TDC. @source sound/cylinder-volume */
export function cylinderVolume(compression: number, rodRatio: number, angleDeg: number): number {
  const g = (angleDeg * Math.PI) / 180;
  const s = Math.sin(g);
  const travel = 0.5 * (1 - Math.cos(g)) + rodRatio - Math.sqrt(rodRatio * rodRatio - 0.25 * s * s);
  return 1 + (compression - 1) * travel;
}

/** What the valve gear does to each pulse right now. Recomputed when the controller's state changes. */
interface LiveVoice {
  /** Crank degrees the events moved from the configured evo and ivo. */
  evoShift: number;
  ivoShift: number;
  /** Blowdown strength: charge trapped, and how far it has expanded when the valve opens. */
  exhaustGain: number;
  /** Intake pulse strength and length. */
  intakeGain: number;
  intakeTau: number;
  off: Set<number>;
  /** Share of cylinders firing. The others' work is done by those left. */
  active: number;
  fuelOnly: boolean;
}

interface Pulse {
  t: number;
  amp: number;
  tau: number;
  bright: number;
}

/** @source sound/cylinder-spread, sound/pipe, sound/pipe-losses */
class CylinderVoice {
  readonly header: Pipe;
  readonly exhaust: Pulse = { t: 1e9, amp: 0, tau: 1, bright: 0 };
  readonly intake: Pulse = { t: 1e9, amp: 0, tau: 1, bright: 0 };
  readonly gain: number;
  readonly angleOffset: number;
  readonly tauScale: number;
  readonly cfg: SynthCylinder;
  /** Cylinder number: configs list cylinders in number order. */
  readonly n: number;
  /** Crank angles of the events with this cylinder's own offset and what the valve gear moves them by, 0 to the cycle. */
  evoAt = 0;
  ivoAt = 0;
  fireAt = 0;
  evoPrev = 0;
  ivoPrev = 0;
  firePrev = 0;
  /** Crank degrees since the last blowdown and intake pulse: a moved event must not fire twice in one cycle. */
  sinceExhaust = 1e9;
  sinceIntake = 1e9;

  constructor(cfg: SynthCylinder, fs: number, noise: Noise, rough: number, n: number) {
    this.cfg = cfg;
    this.n = n;
    // Primary pipe: a closed valve at one end, an open junction at the other.
    this.header = new Pipe(cfg.headerM + PORT_M, PRIMARY_SOUND_SPEED, -0.38, 5200, fs);
    // No two cylinders are identical: this is what produces half-order content in real engines.
    this.gain = 1 + (noise.next() * 0.09 * (0.4 + rough));
    this.angleOffset = noise.next() * 0.9 * (0.4 + rough);
    this.tauScale = 1 + noise.next() * 0.1;
  }
}

/**
 * A turbine evens out the gas pulses, so the upper harmonics of the firing tone fall away first. My own
 * estimate, chosen by measurement: at 0.8 of full boost the top loses about 2 dB more than the bottom.
 * @source sound/turbine-smoothing
 */
const TURBINE_SMOOTHING_HZ = 300;

/**
 * Chambers and perforated pipes of a silencer pass the pulse along paths of different length: its energy stays, its
 * arrival spreads out. Modelled as all-pass sections, so no order changes its level here. The short ones are chambers,
 * the long ones the pipes between the catalyst, the middle silencer and the rear one [typical, metres]. Without the long
 * ones every firing at idle stands alone and the engine ticks: recordings hardly beat at the firing rate. Any silencer
 * spreads the pulse, only a nearly open pipe does not. The strength is fitted globally to recordings
 * (docs/engine-sound-model.md).
 * @source sound/silencer
 */
const CHAMBERS_M = [0.21, 0.34, 0.47, 0.62, 0.8, 1.1, 1.5];
/** @source sound/silencer */
const SILENCER_DIFFUSION = 0.7;

/**
 * Noise of the gas leaving the pipe. It follows the flow the silencer lets through, not each pulse: the chambers fill
 * and empty more slowly than the cylinders fire, so the noise lasts from one pulse to the next. Peak of the spectrum at
 * St = 0.2·U/D, some hundreds of hertz for a tailpipe and lower at idle [estimate]. Corner and level are fitted to idle
 * recordings.
 * @source sound/flow-noise
 */
const FLOW_SMOOTHING_HZ = 12;
/** @source sound/flow-noise */
const FLOW_NOISE_HZ = 300;

/**
 * The end of the pipe is much narrower than a bass wave is long, so the bass is mostly thrown back and the pipe rings
 * on it, while the top leaves. The bass note then lasts from one pulse to the next. More of it would smooth the idle of
 * a three further, but the quarter-wave modes would then boom at single speeds and clip [form; strength fitted].
 * @source sound/pipe-end
 */
const END_REFLECTION = -0.3;
/** @source sound/pipe-end */
const END_REFLECTION_LOW = -0.2;
/** @source sound/pipe-end */
const END_LOW_HZ = 200;

/**
 * The road under the tailpipe. From a pipe 0.3 m up to an ear 1.5 m away and about 1.2 m high the wave off the road goes
 * 0.37 m further than the direct one and arrives 0.8 times as strong. It adds bass, which arrives in step; higher up a
 * rough road and a head that moves break the step, so only the bottom of it is kept [estimate, fitted to recordings].
 * @source sound/road-reflection
 */
const ROAD_DELAY_S = 0.0011;
/** @source sound/road-reflection */
const ROAD_REFLECTION = 0.8;
/** @source sound/road-reflection */
const ROAD_TOP_HZ = 800;

class RoadReflection {
  private readonly line: Delay;
  private readonly top = new OnePoleLP();
  private readonly delay: number;

  constructor(fs: number) {
    this.delay = Math.round(ROAD_DELAY_S * fs);
    this.line = new Delay(this.delay + 2);
    this.top.setCutoff(ROAD_TOP_HZ, fs);
  }

  process(x: number): number {
    this.line.write(x);
    return x + ROAD_REFLECTION * this.top.process(this.line.read(this.delay));
  }
}

/** @source sound/exhaust-voicing, sound/pipe-losses */
class GroupVoice {
  readonly chambers: AllPass[];
  readonly pipe: Pipe;
  readonly shell: Pipe;
  readonly chamberA = new Biquad();
  readonly chamberB = new Biquad();
  readonly muffler = new Biquad();
  readonly radiate = new OnePoleHP();
  readonly rumbleCut = new OnePoleHP();
  readonly flowEnv = new OnePoleLP();
  readonly flowBand = new Biquad();
  readonly turbine = new OnePoleLP();
  readonly pan: number;
  private readonly front: Delay;
  sum = 0;

  constructor(pipeM: number, pan: number, fs: number, open: number) {
    this.pipe = new Pipe(pipeM, HOT_SOUND_SPEED, END_REFLECTION, 2600 + open * 3800, fs, END_REFLECTION_LOW, END_LOW_HZ);
    this.shell = new Pipe(0.42 + (1 - open) * 0.5, HOT_SOUND_SPEED, 0.18 + (1 - open) * 0.22, 2400, fs);
    // Series boosts rather than parallel band-passes: parallel paths cancel and leave a fixed notch.
    this.chamberA.peaking(85 + open * 40, 0.9, 5 - open * 2, fs);
    this.chamberB.peaking(310 + open * 170, 1.6, 3.5, fs);
    this.muffler.lowpass(1100 + open * open * 9000, 0.75, fs);
    // A pipe end radiates the time derivative of its volume flow. Below this corner the far field
    // rises 6 dB per octave, which is why a tailpipe has little real energy under the firing tone.
    this.radiate.setCutoff(70, fs);
    const spread = SILENCER_DIFFUSION * (1 - open ** 3);
    this.chambers = spread > 0 ? CHAMBERS_M.map((m) => new AllPass((2 * m) / HOT_SOUND_SPEED, spread, fs)) : [];
    this.rumbleCut.setCutoff(24, fs);
    this.flowEnv.setCutoff(FLOW_SMOOTHING_HZ, fs);
    this.flowBand.bandpass(FLOW_NOISE_HZ * (1 + open), 0.5, fs);
    this.turbine.setCutoff(TURBINE_SMOOTHING_HZ, fs);
    this.pan = pan;
    this.front = new Delay(Math.ceil(2 * STEEPEN_MAX_S * fs) + 4);
  }

  /** The wave after the pipe has steepened it: each part arrives earlier by its own strength, so no level is lost. */
  steepen(x: number, samples: number, max: number): number {
    this.front.write(x);
    const lead = this.front.read(max) * samples;
    return this.front.read(max - Math.max(-max, Math.min(max - 1, lead)));
  }
}

/**
 * The exhaust valve opens with the crank: its flow area grows as the square of the angle, so choked gas leaves as
 * t²·e^(-(t/T)³) with T ∝ rpm^(-2/3). At idle the pulse is several times longer than at speed, not a click. The time at
 * speed (blowdownTau) holds at this crank speed and above.
 * @source sound/blowdown-law
 */
const BLOWDOWN_RPM = 6000;
/** @source sound/blowdown-law */
const BLOWDOWN_LAST_S = 0.08;

/**
 * Wave amplitudes are counted in this unit whatever the engine's loudness trim, so turning an engine down does not
 * change its tone. 1 is the peak a four with half-litre cylinders sends into its collector at full charge.
 * @source sound/wave-bend
 */
const WAVE_UNIT = 0.945;
/** The trim at which an engine plays its waves as they are. @source sound/wave-bend */
const TRIM_UNIT = 0.45;
/** Shock and wall losses hold the largest waves back: the pressure half bends from about 1/WAVE_BEND [form; strength fitted to recordings]. @source sound/wave-bend */
const WAVE_BEND = 1.5;
/** Suction behind the pulse grows less than pressure, but a small wave is the same both ways: the slope is one through zero. @source sound/wave-bend */
const SMALL_SLOPE = 1.12;
/** @source sound/wave-bend */
const SUCTION_SLOPE = 0.7;
/** @source sound/wave-bend */
const SUCTION_BEND = 4.5;
/**
 * A pressure wave travels faster where it is stronger, so its crest catches up with its front: that edge is the rasp of
 * a race exhaust. Seconds a unit of amplitude gains on the way: a crest a fifth of a bar high runs about a sixth faster
 * than sound, some 0.5 ms over two metres [estimate]. `rasp` sets the share of it.
 * @source sound/wave-steepening
 */
const STEEPEN_S = 0.0006;
/** @source sound/wave-steepening */
const STEEPEN_MAX_S = 0.0012;

/**
 * Machine noise: oil pump, belts, chains, injectors and valves, many small impacts that run into one another. Broad and
 * steady, with a soft swell at every valve event: recordings beside running engines swing only 2-3 times between the
 * loudest and the quiet moments, a direct-injection three about 6. Shape is fitted to idle recordings, the growth
 * with speed to recordings under load, one set for every engine. That growth is slower than the 30·log N published for
 * whole diesels: phones level the sound out, so the power is a fit, not a law. The level keeps the rise from no load
 * to full load under the hood near the 5-6 dB(A) published for petrol engines (SCOPE 24, Lamure). It knows nothing of
 * the engine's trim: a quiet turbo exhaust does not make the oil pump louder.
 * @source sound/machine-noise
 */
const MACHINE_HZ = 900;
/** @source sound/machine-noise */
const MACHINE_TOP_HZ = 3000;
/** @source sound/machine-noise */
const MACHINE_LEVEL = 0.045;
/** @source sound/machine-noise */
const MACHINE_SPEED_POWER = 0.5;
/** @source sound/machine-noise */
const VALVE_SWELL = 2;
/** @source sound/machine-noise */
const VALVE_SWELL_S = 0.005;
/** The pressure rise that rings the block is no spike either: it lasts about half a millisecond [estimate]. @source sound/block-modes */
const COMBUSTION_KICK_S = 0.0005;

/** Light gain matching on top of each engine's trim, so a 16-cylinder is not 12 dB above a single. @source sound/engine-scale */
const pulseScale = (count: number, cc: number): number => {
  const perCylinder = cc / count;
  return Math.pow(perCylinder / 500, 0.35) * Math.pow(4 / Math.max(1, count), 0.28);
};

/**
 * A turbine wheel carries a tip speed of some 480 m/s at most, so the shaft's top speed goes as one over the wheel, and
 * the wheel as the root of the power it is sized for: 60 mm and 2.6 kHz at 300 hp. Sources give shaft tones of 1.2 to
 * 4.5 kHz. With no boost the shaft still turns at about a quarter of that. [estimates]
 * @source sound/turbo-whistle
 */
export const turboWhistleHz = (hpPerTurbo: number, shaft: number): number =>
  Math.min(4500, 2600 * Math.sqrt(300 / Math.max(50, hpPerTurbo))) * (0.25 + 0.75 * shaft);
/** @source sound/turbo-whistle */
const TURBO_LEVEL = 0.1;

/** Two rotors of three lobes push six pockets of air a turn, and the belt turns them 2.1 times as fast as the crank [typical]. @source sound/blower-orders */
export const ROOTS_ORDER = 12.6;
/** A centrifugal wheel: the belt and the step-up gears turn it about nine times as fast as the crank, and its seven full blades each make a wave [typical]. @source sound/blower-orders */
export const IMPELLER_ORDER = 9;
/** @source sound/blower-orders */
export const IMPELLER_BLADES = 7;

/** The butterfly closing faster than this under boost opens the blow-off valve, share of its travel per second. @source sound/blow-off */
const BLOWOFF_CLOSING = 2;

/** Settling and dying away of the voices, s. @source sound/numerics */
const MIX_S = 0.023;
/** @source sound/numerics */
const GATE_SHUT_S = 0.001;
/** @source sound/pops-and-knocks */
const POP_S = 0.0107;
/**
 * The output is turned down while its peaks pass this, and comes back slowly: a big engine's bass note then loses level
 * for as long as it lasts, where the soft clip alone would bend it into a buzz, or the trim would keep the engine quiet
 * at every speed because of one.
 * @source sound/peak-limit
 */
const PEAK_LIMIT = 0.9;
/** @source sound/peak-limit */
const PEAK_RISE_S = 0.0005;
/** @source sound/peak-limit */
const PEAK_FALL_S = 0.4;
/** @source sound/blow-off */
const BLOWOFF_S = 0.12;
/** @source sound/blow-off */
const BLOWOFF_PAUSE_S = 0.35;
/** Knocks a second from an engine at the end of its strength. @source sound/pops-and-knocks */
const DISTRESS_RATE = 106;
/** The noise sources were set at this rate. White noise spreads its power up to half the rate, so a band gets less of it at a higher one. @source sound/noise-rate */
const NOISE_FS = 48000;

const perSample = (seconds: number, fs: number): number => 1 - Math.exp(-1 / (seconds * fs));

/** Crank degrees since an event. Both angles lie in the cycle, so this needs no division, 48 000 times a second a cylinder. */
const since = (angle: number, event: number, cycle: number): number => (angle >= event ? angle - event : angle - event + cycle);

/** @source sound/crank-events */
export class EngineSynth {
  readonly sim: EngineSim;
  /**
   * Samples per simulation step: 16 (0.33 ms at 48 kHz), 32 when the audio thread runs short of time and the load on
   * the crank is stable at that step, or 8 when the load is not stable at 16 (applyRung in load-ladder.ts decides).
   */
  stepSamples = 16;
  /** The ladder's second rung (load-ladder.ts): the gears' voice without the whine's upper harmonics and the rattle. */
  lightGears = false;
  private cfg: SynthConfig;
  private readonly fs: number;
  private readonly noise = new Noise();
  private cyl: CylinderVoice[] = [];
  private groups: GroupVoice[] = [];
  private ampScale = 1;
  /** The loudness trim, smoothed, and where it is going. */
  private level = 1;
  private targetLevel = 1;
  private blowdownTau = 0.001;

  // Listening position, smoothed.
  private mixExhaust = 1;
  private mixIntake = 0.25;
  private mixMech = 0.2;
  private mixCabin = 0;
  private targetExhaust = 1;
  private targetIntake = 0.25;
  private targetMech = 0.2;
  private targetCabin = 0;
  /** The gears' whine at the listening position (GEAR_AT), and the engine's share (0 with "Gearbox only"), smoothed. */
  private mixGear = 1;
  private targetGear = 1;
  private mixEngine = 1;
  private targetEngine = 1;
  private gearOnly = false;
  private listenAt: ListenPosition = 'exhaust';
  /**
   * Scale the engine, the whine and the tyres, for the scripts and tests that measure one without the others
   * (calibrate-gears.ts): 0 silences it, and the others stay as the listening position has them.
   */
  engineLevel = 1;
  whineLevel = 1;
  tyreLevel = 1;
  private readonly cabinLpL = new Biquad();
  private readonly cabinLpR = new Biquad();
  private readonly cabinBoomL = new Biquad();
  private readonly cabinBoomR = new Biquad();

  // Intake path.
  private runner: Pipe;
  private blowerPhase = 0;
  private distress = 0;
  private readonly plenum = new Biquad();
  private readonly snorkel = new Biquad();
  private readonly hiss = new Biquad();
  private readonly airLp = new OnePoleLP();

  // Block structure: damped modes rung by each combustion event.
  private readonly modes: Biquad[] = [];
  private readonly modeGain: number[] = [];
  private readonly roadL: RoadReflection;
  private readonly roadR: RoadReflection;
  private mechExcite = 0;
  private readonly body = new Biquad();
  private valveSwell = 0;
  private readonly swellDecay: number;
  private readonly kickDecay: number;
  private readonly machineBand = new Biquad();
  private readonly machineTop = new OnePoleLP();

  // Turbocharger.
  private whinePhase = 0;
  private readonly whineLp = new OnePoleLP();
  private bov = 0;
  private bovPrevThrottle = 0;
  private bovArmed = 0;
  private readonly bovDecay: number;
  private bovFlutter = 0;
  private readonly bovFilter = new Biquad();

  // Pops on overrun.
  private popEnv = 0;
  private readonly popDecay: number;
  private popAmp = 0;
  private readonly popFilter = new Biquad();
  private popDelay = 0;

  // The start itself isn't modelled: the engine turns over in silence and is heard from the moment it catches.
  private startGate = 0;
  /** Off while a trim is looked for: raised against the limiter it would only make the idle louder (loudness.ts). */
  limitPeaks = true;
  private peak = 0;
  private readonly peakRise: number;
  private readonly peakFall: number;
  private readonly easeMix: number;
  private readonly easeShut: number;
  /** The gears' crunch and knocks, made the first time a load on the crank has a gear sound (gear-voice.ts). */
  private gearVoice: GearVoice | null = null;
  /** The tyres sliding on the road, made the first time a load drives a whole car on it (tyre-voice.ts). */
  private tyreVoice: TyreVoice | null = null;
  private mixTyres = 1;

  private readonly dcL = new OnePoleHP();
  private readonly dcR = new OnePoleHP();
  private fade = 1;
  private fadeTarget = 1;
  private fadeRate = 0;
  private pendingCfg: SynthConfig | null = null;
  private live: LiveVoice | null = null;
  /** The controller's state the live voice was made for, quantised; and the resting list it saw. */
  private readonly liveKey = new Float64Array(6).fill(Number.NaN);
  private liveOff: readonly number[] | null = null;

  /** @source sound/intake-voicing, sound/pipe-losses, sound/block-modes, sound/turbo-whistle, sound/blow-off, sound/pops-and-knocks, sound/listening-mix */
  constructor(cfg: SynthConfig, fs: number) {
    this.fs = fs;
    this.cfg = cfg;
    this.sim = new EngineSim(cfg.sim);
    this.runner = new Pipe(0.32, COLD_SOUND_SPEED, RUNNER_END, 3200, fs);
    this.plenum.bandpass(150, 1.4, fs);
    this.snorkel.bandpass(520, 1.1, fs);
    this.hiss.bandpass(2300, 0.9, fs);
    this.airLp.setCutoff(5400, fs);
    this.roadL = new RoadReflection(fs);
    this.roadR = new RoadReflection(fs);
    this.machineBand.bandpass(MACHINE_HZ, 0.5, fs);
    this.machineTop.setCutoff(MACHINE_TOP_HZ, fs);
    this.swellDecay = Math.exp(-1 / (VALVE_SWELL_S * fs));
    this.kickDecay = Math.exp(-1 / (COMBUSTION_KICK_S * fs));
    this.body.lowpass(180, 0.9, fs);
    this.whineLp.setCutoff(11000, fs);
    this.bovFilter.bandpass(2800, 1.2, fs);
    this.popFilter.bandpass(760, 0.8, fs);
    this.dcL.setCutoff(16, fs);
    this.dcR.setCutoff(16, fs);
    this.cabinLpL.lowpass(760, 0.7, fs);
    this.cabinLpR.lowpass(760, 0.7, fs);
    this.cabinBoomL.peaking(85, 1.2, 8, fs);
    this.cabinBoomR.peaking(85, 1.2, 8, fs);
    this.easeMix = perSample(MIX_S, fs);
    this.peakRise = perSample(PEAK_RISE_S, fs);
    this.peakFall = perSample(PEAK_FALL_S, fs);
    this.easeShut = perSample(GATE_SHUT_S, fs);
    this.popDecay = Math.exp(-1 / (POP_S * fs));
    this.bovDecay = Math.exp(-1 / (BLOWOFF_S * fs));
    this.applyConfig(cfg);
  }

  /** @source sound/blowdown-size, sound/block-modes */
  private applyConfig(cfg: SynthConfig): void {
    const fs = this.fs;
    this.cfg = cfg;
    this.cyl = cfg.cylinders.map((c, i) => new CylinderVoice(c, fs, this.noise, cfg.rough, i + 1));
    this.live = null;
    this.liveKey.fill(Number.NaN);
    this.liveOff = null;
    const groupCount = cfg.groupPans.length;
    this.groups = Array.from({ length: groupCount }, (_, i) => new GroupVoice(cfg.pipeM, cfg.groupPans[i] ?? 0, fs, cfg.open));
    this.ampScale = pulseScale(cfg.sim.cylinders, cfg.displacementCc) * WAVE_UNIT;
    this.targetLevel = cfg.trim / TRIM_UNIT;
    this.level = this.targetLevel;
    this.runner = new Pipe(cfg.intakeM, COLD_SOUND_SPEED, RUNNER_END, 3200, fs);
    const perCylinder = cfg.displacementCc / cfg.sim.cylinders;
    this.blowdownTau = 0.00042 * Math.pow(perCylinder / 500, 0.33) * (cfg.sharpPort ? 0.38 : 1);

    // Blocks ring lower when bigger and iron-heavier; only the rough scale of it matters here.
    const sizeScale = Math.pow(500 / perCylinder, 0.2);
    const freqs = cfg.isDiesel ? [1250, 1880, 2550, 3400] : [1500, 2350, 3350, 4700];
    const qs = [7, 9, 11, 13];
    const gains = cfg.isDiesel ? [1, 0.9, 0.7, 0.4] : [0.8, 0.6, 0.35, 0.2];
    this.modes.length = 0;
    this.modeGain.length = 0;
    freqs.forEach((f, i) => {
      this.modes.push(new Biquad().bandpass(f * sizeScale, qs[i]!, fs));
      this.modeGain.push(gains[i]!);
    });
    this.sim.configure(cfg.sim);
    this.alignPhases();
  }

  /** The valve events are looked for from the crank angle now: one the crank was moved over is not an event. */
  private alignPhases(): void {
    const dir = this.sim.angle;
    this.placeEvents();
    const { cycle } = this.cfg.sim;
    for (const v of this.cyl) {
      v.evoPrev = since(dir, v.evoAt, cycle);
      v.ivoPrev = since(dir, v.ivoAt, cycle);
      v.firePrev = since(dir, v.fireAt, cycle);
    }
  }

  /**
   * The engine goes on from the main-thread copy's state (the worklet's loadRestore). The crank and the throttle leap to
   * where they are there; neither a burst of exhaust pulses nor a dump of boost is heard for it.
   */
  goOnFrom(engine: EngineSnapshot): void {
    this.sim.restore(engine);
    this.alignPhases();
    this.bovPrevThrottle = this.sim.throttle;
  }

  /** 0 to 1: how much the engine is suffering. Heard as irregular knocks from the block. */
  setDistress(value: number): void {
    this.distress = Math.max(0, Math.min(1, value));
  }

  /** The moment something lets go. @source sound/pops-and-knocks */
  bang(): void {
    this.popAmp = 1.6;
    this.popDelay = 1;
    this.mechExcite += 14;
  }

  /** Loudness only, with no interruption of the sound. */
  setTrim(trim: number): void {
    // An engine still fading in takes it with it: the trim was measured for the newest one.
    if (this.pendingCfg) this.pendingCfg.trim = trim;
    else {
      this.cfg.trim = trim;
      this.targetLevel = trim / TRIM_UNIT;
    }
  }

  /** Switch to another engine. A brief fade hides the swap of delay lines. */
  setConfig(cfg: SynthConfig): void {
    this.pendingCfg = cfg;
    this.fadeTarget = 0;
    this.fadeRate = 1 / (0.018 * this.fs);
  }

  /** @source sound/listening-mix */
  setListen(pos: ListenPosition): void {
    const mix = {
      exhaust: [1.0, 0.16, 0.14, 0],
      bay: [0.3, 1.0, 1.0, 0],
      cabin: [0.75, 0.25, 0.5, 1],
    }[pos];
    this.targetExhaust = mix[0]!;
    this.targetIntake = mix[1]!;
    this.targetMech = mix[2]!;
    this.targetCabin = mix[3]!;
    this.listenAt = pos;
    this.aimGears();
  }

  /** "Gearbox only": the engine falls silent and the gears come up by GEAR_ONLY_MAKEUP, wherever the listener stands. */
  setGearOnly(on: boolean): void {
    this.gearOnly = on;
    this.targetEngine = on ? 0 : 1;
    this.aimGears();
  }

  private aimGears(): void {
    this.targetGear = this.gearOnly ? GEAR_ONLY_MAKEUP : GEAR_AT[this.listenAt];
  }

  /**
   * Render one block. `left` and `right` must be the same length.
   * @source sound/crank-events, sound/blowdown-law, sound/blowdown-size, sound/valve-events-live
   * @source sound/wave-bend, sound/wave-steepening, sound/turbine-smoothing, sound/exhaust-voicing, sound/flow-noise
   * @source sound/engine-scale, sound/intake-voicing, sound/block-modes, sound/machine-noise, sound/listening-mix
   * @source sound/turbo-whistle, sound/blow-off, sound/blower-orders, sound/pops-and-knocks, sound/noise-rate
   */
  process(left: Float32Array, right: Float32Array): void {
    const fs = this.fs;
    const dt = 1 / fs;
    const sim = this.sim;
    const n = left.length;
    const noise = this.noise;

    const every = this.stepSamples;
    const hush = Math.sqrt(fs / NOISE_FS);
    let machineSpeed = 0;
    // The crank turns through every sample; the simulation only says where it is at the end of a step. Holding its angle
    // for a whole step would start each pulse on a 3 kHz grid, which sounds as tones no engine has.
    let angle = sim.angle;
    let turn = 0;
    for (let s = 0; s < n; s++) {
      if (s % every === 0) {
        angle = sim.angle;
        sim.step(dt * every);
        turn = sim.angle - angle;
        if (turn < 0) turn += this.cfg.sim.cycle;
        turn /= every;
        this.watchThrottle(sim, dt * every);
        if (this.cfg.valves) this.updateLive();
        const gearSound = sim.crank?.load.gearSound?.();
        if (gearSound) {
          const voice = (this.gearVoice ??= new GearVoice(fs));
          voice.light = this.lightGears;
          voice.set(gearSound);
        }
        // The car taken off the crank: its whine fades out instead of holding its last tone.
        else this.gearVoice?.setWhine(undefined);
        const slip = sim.crank?.load.tyreSlip?.() ?? null;
        // Without a car on the road the voice made for one fades out, and an engine page never makes it.
        if (slip) (this.tyreVoice ??= new TyreVoice(fs)).set(slip, every);
        else this.tyreVoice?.set(null, every);
      }
      if (this.fadeRate > 0) {
        this.fade += this.fade < this.fadeTarget ? this.fadeRate : -this.fadeRate;
        if (this.fade <= 0 && this.pendingCfg) {
          this.fade = 0;
          this.applyConfig(this.pendingCfg);
          this.pendingCfg = null;
          angle = sim.angle;
          turn = 0;
          this.fadeTarget = 1;
        } else if (this.fade >= 1 && this.fadeTarget === 1) {
          this.fade = 1;
          this.fadeRate = 0;
        }
      }

      const cycle = this.cfg.sim.cycle;
      angle += turn;
      if (angle >= cycle) angle -= cycle;
      const rpm = sim.rpm;
      const nRpm = rpm / this.cfg.sim.redlineRpm;
      const stepDeg = rpm * 6 * dt;
      const running = sim.state === 'running';
      const live = this.live;
      const load = live && live.active < 1 ? Math.min(1, sim.load / live.active) : sim.load;
      // More air than the engine draws by itself leaves the cylinder at a higher pressure in the same proportion.
      const boosted = Math.max(1, sim.charge);
      const firing = running && !sim.fuelCut;
      const movementAmp = rpm > 2 ? Math.min(1, rpm / 40) : 0;
      if (s % every === 0) machineSpeed = (Math.max(0, rpm) / this.cfg.sim.idleRpm) ** MACHINE_SPEED_POWER;

      for (const g of this.groups) g.sum = 0;
      let intakeIn = 0;
      let ignitionKick = 0;

      for (const v of this.cyl) {
        // A resting cylinder: with its valves shut it is silent, with only its fuel cut it just pumps air.
        const resting = live !== null && live.off.has(v.n);
        const shut = resting && !live!.fuelOnly;
        v.sinceExhaust += stepDeg;
        v.sinceIntake += stepDeg;
        // Event detection: each phase wraps at 0 when the crank passes its angle.
        const evoPhase = since(angle, v.evoAt, cycle);
        if (evoPhase < v.evoPrev && stepDeg > 0 && movementAmp > 0 && v.sinceExhaust > cycle / 2) {
          v.sinceExhaust = 0;
          if (!shut) {
            this.triggerExhaust(v, firing && !resting, load, nRpm, boosted);
            // The part of this sample left after the valve opened.
            v.exhaust.t = Math.min(1, evoPhase / stepDeg) * dt;
          }
          if (live && !resting) v.exhaust.amp *= live.exhaustGain;
        }
        v.evoPrev = evoPhase;

        const ivoPhase = since(angle, v.ivoAt, cycle);
        if (ivoPhase < v.ivoPrev && stepDeg > 0 && movementAmp > 0 && v.sinceIntake > cycle / 2) {
          v.sinceIntake = 0;
          if (!shut) {
            v.intake.t = Math.min(1, ivoPhase / stepDeg) * dt;
            const flow = 0.1 + 0.9 * sim.throttle;
            v.intake.amp = flow * v.gain * (0.35 + 0.65 * nRpm) * (live?.intakeGain ?? 1);
            v.intake.tau = (0.0015 + 0.0024 * (1 - nRpm)) * (live?.intakeTau ?? 1);
            this.valveSwell = Math.max(this.valveSwell, 0.4 + 0.6 * noise.unit());
          }
        }
        v.ivoPrev = ivoPhase;

        const firePhase = since(angle, v.fireAt, cycle);
        if (firePhase < v.firePrev && stepDeg > 0 && movementAmp > 0 && firing && !resting) {
          ignitionKick += (this.cfg.isDiesel ? 0.9 + 0.5 * (1 - load) : 0.2 + 0.8 * load) * (0.8 + 0.4 * noise.unit());
        }
        v.firePrev = firePhase;

        // Blowdown: rises with the opening valve and dies as the cylinder empties (BLOWDOWN_RPM has the law).
        let x = 0;
        const e = v.exhaust;
        if (e.t < BLOWDOWN_LAST_S) {
          const u = e.t / e.tau;
          const env = u * u * Math.exp((2 / 3) * (1 - u * u * u));
          x += e.amp * (env + env * noise.next() * hush * e.bright);
          // Rarefaction following the main pulse.
          const u2 = Math.max(0, e.t - e.tau * 2.4) / (e.tau * 2.6);
          x -= 0.1 * e.amp * u2 * Math.exp(1 - u2);
          e.t += dt;
        }
        // Displacement phase of the exhaust stroke: the piston pushing out what remains.
        const phi = (since(angle, v.cfg.fire, cycle) / cycle) * 4;
        if (phi > 1 && phi < 2 && !shut) {
          const w = Math.sin(Math.PI * (phi - 1));
          x += 0.1 * w * w * (0.2 + 0.8 * Math.min(1, nRpm * 1.6)) * (0.3 + 0.7 * load) * (firing ? boosted : 1);
        }
        const out = v.header.process(x);
        const g = this.groups[v.cfg.group];
        if (g) g.sum += out;

        const i = v.intake;
        if (i.t < 0.04) {
          const u = i.t / i.tau;
          const env = u * Math.exp(1 - u);
          intakeIn -= i.amp * env * (1 + 0.5 * hush * noise.next());
          i.t += dt;
        }
      }

      // Exhaust path. Turbines absorb most of the pulse energy and smooth what is left.
      const turboShare = this.cfg.turbos > 0 ? 1 : 0;
      const damping = 0.55 + 0.25 * sim.boost;
      const steepen = this.cfg.rasp * STEEPEN_S * fs;
      const steepenMax = STEEPEN_MAX_S * fs;
      let exL = 0;
      let exR = 0;
      for (const g of this.groups) {
        let v = g.sum * this.ampScale;
        v =
          v > 0
            ? Math.tanh(v * WAVE_BEND) / WAVE_BEND + v * (SMALL_SLOPE - 1)
            : v * SUCTION_SLOPE + (Math.tanh(v * SUCTION_BEND) / SUCTION_BEND) * (SMALL_SLOPE - SUCTION_SLOPE);
        v = g.pipe.process(g.steepen(v, steepen, steepenMax));
        if (turboShare) v = g.turbine.process(v) * damping + v * (1 - damping) * 0.75;
        const open = this.cfg.open;
        let muffled = g.muffler.process(g.chamberB.process(g.chamberA.process(v)));
        for (let c = 0; c < g.chambers.length; c++) muffled = g.chambers[c]!.process(muffled);
        const shelled = g.shell.process(muffled);
        // Keep some of the bottom: the listener is close to the car, not in the far field.
        const radiated = g.radiate.process(shelled) * 1.15 + g.rumbleCut.process(shelled) * 0.5;
        // Turbulent roar of the gas leaving the pipe: load and revs reach it through the flow itself.
        const through = g.flowEnv.process(Math.abs(muffled));
        const flow = g.flowBand.process(noise.next() * hush) * through * (0.75 + 3.3 * open);
        const out = radiated + flow;
        const l = 0.5 - g.pan * 0.5;
        const r = 0.5 + g.pan * 0.5;
        exL += out * l * 1.4;
        exR += out * r * 1.4;
      }
      if (this.groups.length > 1) {
        const norm = 1 / Math.pow(this.groups.length, 0.3);
        exL *= norm;
        exR *= norm;
      }
      this.level += (this.targetLevel - this.level) * this.easeMix;
      exL *= this.level;
      exR *= this.level;

      // Pops: unburnt fuel igniting in the hot exhaust on overrun.
      let pop = 0;
      if (this.popDelay > 0) {
        this.popDelay -= 1;
        if (this.popDelay <= 0) {
          this.popEnv = 1;
        }
      }
      if (this.popEnv > 0.002) {
        pop = this.popFilter.process((noise.next() * hush * 0.8 + 0.25) * this.popEnv) * this.popAmp * 2.4;
        this.popEnv *= this.popDecay;
      }
      exL = this.roadL.process(exL + pop);
      exR = this.roadR.process(exR + pop);

      // Intake path.
      const airflow = Math.max(0, sim.throttle) * Math.min(1, 0.15 + nRpm) * (live?.intakeGain ?? 1);
      const run = this.runner.process(intakeIn * 0.5);
      const hiss = this.hiss.process(noise.next() * hush) * airflow * (0.1 + 0.3 * nRpm) * 0.7;
      const plen = this.plenum.process(run);
      const snork = this.snorkel.process(run);
      const air = this.airLp.process(plen * 0.9 + snork * 1.2 + run * 0.25 + hiss);

      if (this.distress > 0 && rpm > 100 && noise.unit() < this.distress * DISTRESS_RATE * dt) this.mechExcite += 0.8 + 2.2 * this.distress * noise.unit();

      // Block: combustion rings the structure, over the machine's own steady noise.
      this.mechExcite += ignitionKick;
      const exciteNoise = this.mechExcite * (0.6 + noise.next() * hush * 0.4);
      this.mechExcite *= this.kickDecay;
      let mech = 0;
      for (let m = 0; m < this.modes.length; m++) {
        mech += this.modes[m]!.process(exciteNoise) * this.modeGain[m]!;
      }
      mech *= this.cfg.isDiesel ? 0.49 : 0.195;
      mech += this.body.process(ignitionKick) * 0.8 * (fs / NOISE_FS);
      const machine = this.machineTop.process(this.machineBand.process(noise.next() * hush));
      mech += machine * (1 + VALVE_SWELL * this.valveSwell) * machineSpeed * MACHINE_LEVEL;
      this.valveSwell *= this.swellDecay;

      // Turbocharger: the shaft's whine follows its speed, plus a blow-off when the throttle closes.
      let turbo = 0;
      if (this.cfg.turbos > 0) {
        const boost = sim.boost;
        this.whinePhase += turboWhistleHz(this.cfg.turboHp, boost) * dt;
        if (this.whinePhase > 1) this.whinePhase -= 1;
        const tone = Math.sin(2 * Math.PI * this.whinePhase);
        const tone2 = Math.sin(4 * Math.PI * this.whinePhase);
        turbo = this.whineLp.process(tone * 0.7 + tone2 * 0.3) * boost * boost * TURBO_LEVEL * this.cfg.turboWhine * (0.4 + 0.6 * Math.sqrt(this.cfg.turbos));
        if (this.bov > 0.001) {
          this.bovFlutter += 22 * dt;
          if (this.bovFlutter > 1) this.bovFlutter -= 1;
          const flutter = 0.7 + 0.3 * Math.sin(2 * Math.PI * this.bovFlutter);
          turbo += this.bovFilter.process(noise.next() * hush) * this.bov * flutter * 0.32 * this.cfg.blowoff;
          this.bov *= this.bovDecay;
        }
      }

      // A belt-driven supercharger sings in step with the crank.
      if (this.cfg.supercharger && running) {
        const roots = this.cfg.supercharger === 'roots';
        this.blowerPhase += (rpm / 60) * (roots ? ROOTS_ORDER : IMPELLER_ORDER) * dt;
        if (this.blowerPhase > 1) this.blowerPhase -= 1;
        const turnRad = 2 * Math.PI * this.blowerPhase;
        const level = 0.015 + 0.075 * sim.throttle * Math.min(1, nRpm * 1.8) ** (roots ? 1 : 2);
        turbo += (roots ? Math.sin(turnRad) * 0.7 + Math.sin(2 * turnRad) * 0.3 : Math.sin(turnRad) * 0.45 + Math.sin(IMPELLER_BLADES * turnRad) * 0.4) * level;
      }

      // Slowly crossfade the listening position.
      const k = this.easeMix;
      this.mixExhaust += (this.targetExhaust - this.mixExhaust) * k;
      this.mixIntake += (this.targetIntake - this.mixIntake) * k;
      this.mixMech += (this.targetMech - this.mixMech) * k;
      this.mixCabin += (this.targetCabin - this.mixCabin) * k;

      const centre = air * 0.8 * this.mixIntake + mech * this.mixMech + turbo * Math.max(this.mixIntake, 0.45);
      let outL = exL * this.mixExhaust + centre;
      let outR = exR * this.mixExhaust + centre;
      if (this.mixCabin > 0.002) {
        const cabinL = this.cabinBoomL.process(this.cabinLpL.process(outL));
        const cabinR = this.cabinBoomR.process(this.cabinLpR.process(outR));
        outL += (cabinL * 0.9 - outL) * this.mixCabin;
        outR += (cabinR * 0.9 - outR) * this.mixCabin;
      }

      // "Gearbox only" takes the engine out; the gears come after the cabin's filter, since the box reaches the cabin
      // through the floor and the tunnel rather than through the bulkhead.
      this.mixEngine += (this.targetEngine - this.mixEngine) * k * 4;
      this.mixGear += (this.targetGear - this.mixGear) * k * 4;
      outL *= this.mixEngine * this.engineLevel;
      outR *= this.mixEngine * this.engineLevel;
      const gearVoice = this.gearVoice;
      if (gearVoice) {
        let gear = 0;
        // The gearbox sits under the cabin: its crunch is louder inside than by the exhaust.
        if (!gearVoice.idle) gear += gearVoice.next() * (BOX_NOISE_AT.outside + (BOX_NOISE_AT.cabin - BOX_NOISE_AT.outside) * this.mixCabin);
        if (!gearVoice.whineIdle) gear += gearVoice.whine() * this.mixGear * this.whineLevel;
        outL += gear;
        outR += gear;
      }
      const tyres = this.tyreVoice;
      this.mixTyres += (TYRES_AT[this.listenAt] - this.mixTyres) * k;
      if (tyres && !tyres.idle) {
        tyres.next();
        // Past the cabin's filter, which is the engine's bulkhead; "Gearbox only" silences the tyres with the engine.
        const level = this.mixTyres * this.mixEngine * this.tyreLevel;
        outL += tyres.left * level;
        outR += tyres.right * level;
      }

      // An engine that won't catch keeps its pumping sound, or the failed start would seem like a dead button.
      const silent = sim.state === 'cranking' && this.cfg.sim.catches !== false;
      this.startGate += ((silent ? 0 : 1) - this.startGate) * (silent ? this.easeShut : k);
      outL = this.dcL.process(outL) * this.fade * this.startGate;
      outR = this.dcR.process(outR) * this.fade * this.startGate;
      const now = Math.max(Math.abs(outL), Math.abs(outR));
      this.peak += (now - this.peak) * (now > this.peak ? this.peakRise : this.peakFall);
      const hold = this.limitPeaks && this.peak > PEAK_LIMIT ? PEAK_LIMIT / this.peak : 1;
      left[s] = softClip(outL * hold);
      right[s] = softClip(outR * hold);
    }
  }

  private placeEvents(): void {
    const cycle = this.cfg.sim.cycle;
    for (const v of this.cyl) {
      v.evoAt = mod(v.cfg.evo + (this.live?.evoShift ?? 0) + v.angleOffset, cycle);
      v.ivoAt = mod(v.cfg.ivo + (this.live?.ivoShift ?? 0), cycle);
      v.fireAt = mod(v.cfg.fire + v.angleOffset, cycle);
    }
  }

  /** Opens the blow-off when the butterfly closes on boost. Once a step, by its speed, so the step's length does not matter. @source sound/blow-off */
  private watchThrottle(sim: EngineSim, seconds: number): void {
    const closing = (this.bovPrevThrottle - sim.throttle) / seconds;
    this.bovPrevThrottle = sim.throttle;
    if (this.bovArmed > 0) this.bovArmed -= seconds;
    else if (this.cfg.turbos > 0 && this.cfg.blowoff > 0 && closing > BLOWOFF_CLOSING && sim.boost > 0.22) {
      this.bov = sim.boost;
      this.bovArmed = BLOWOFF_PAUSE_S;
    }
  }

  /**
   * Live events and strengths from the valve controller. The blowdown follows the cylinder pressure when the
   * exhaust opens: the charge trapped (high cam over low, from the performance model) and how far it has
   * expanded by then, p ~ V^-1.3. Nothing here is a sound effect: only those physical quantities move.
   * @source sound/valve-events-live
   */
  private updateLive(): void {
    const cfg = this.cfg;
    const valves = cfg.valves!;
    const vvt = cfg.sim.valves;
    const st = this.sim.valves.state;
    const load = Math.min(1, Math.max(0, this.sim.load));
    // Runs on the audio thread every 16 samples: compare numbers, build nothing unless something moved.
    const k = this.liveKey;
    const a = Math.round(st.intakeShift * 10);
    const b = Math.round(st.exhaustShift * 10);
    const c = (st.highCam ? 1 : 0) + (st.lateOpen ? 2 : 0);
    const e = Math.round(st.liftShare * 1000);
    const f = Math.round(this.sim.rpm / 50);
    const g = Math.round(load * 20);
    if (k[0] === a && k[1] === b && k[2] === c && k[3] === e && k[4] === f && k[5] === g && this.liveOff === st.off) return;
    k[0] = a;
    k[1] = b;
    k[2] = c;
    k[3] = e;
    k[4] = f;
    k[5] = g;
    this.liveOff = st.off;
    const ref = valves.timing;
    const now = liveTiming(ref, vvt, st);
    const volume = (deg: number): number => cylinderVolume(valves.compression, valves.rodRatio, Math.min(180, Math.max(20, deg)));
    const expansion = (volume(ref.exhaustOpen) / volume(now.timing.exhaustOpen)) ** 1.3;
    const sw = vvt?.switching;
    // Charge on the cam in use over the charge on the main cam, which the base loudness was set on. That ratio
    // is the model's at full load; with the butterfly nearly shut the throttle sets the charge, not the cam.
    const wot = sw && !st.highCam ? 1 / Math.max(0.3, interpolate(vvt!.wotRpm, sw.highGain, this.sim.rpm)) : 1;
    const mass = 1 + (wot - 1) * load;
    const refSpan = ref.intakeClose - ref.intakeOpen;
    const span = now.timing.intakeClose - now.timing.intakeOpen;
    this.live = {
      evoShift: now.timing.exhaustOpen - ref.exhaustOpen,
      ivoShift: now.timing.intakeOpen - ref.intakeOpen,
      exhaustGain: mass * expansion,
      intakeGain: mass * Math.sqrt(Math.max(0.02, now.intakeLift)),
      intakeTau: Math.max(0.2, span / Math.max(refSpan, 1)),
      off: new Set(st.off),
      active: st.active,
      fuelOnly: vvt?.deactivation?.kind === 'fuel',
    };
    this.placeEvents();
  }

  /** @source sound/blowdown-size */
  private triggerExhaust(v: CylinderVoice, firing: boolean, load: number, nRpm: number, boosted: number): void {
    const cfg = this.cfg;
    const noise = this.noise;
    const e = v.exhaust;
    const roughness = cfg.rough * (1 - load * 0.6) * (1 - nRpm * 0.5);
    const jitter = 1 + noise.next() * 0.22 * roughness;
    if (firing) {
      // At closed throttle the cylinder holds little pressure when the valve opens; wide open it holds a lot.
      e.amp = (0.15 + 0.85 * load) * boosted * v.gain * jitter;
      e.bright = 0.1 + 0.14 * load + cfg.rasp * 0.1;
      if (cfg.isDiesel) e.amp *= 0.72;
    } else {
      // Pumping only. The fuel is cut or the starter is turning: the exhaust just sighs.
      const starter = this.sim.state === 'cranking';
      e.amp = (starter ? 0.26 : 0.075) * v.gain * jitter;
      e.bright = 0.35;
      const running = this.sim.state === 'running';
      if (running && nRpm > 0.4 && cfg.pops > 0 && noise.unit() < cfg.pops * 0.09) {
        this.popAmp = (0.25 + 0.75 * noise.unit()) * (0.4 + cfg.pops * 0.7);
        this.popDelay = Math.floor((0.004 + noise.unit() * 0.02) * this.fs);
      }
    }
    e.tau = this.blowdownTau * v.tauScale * Math.max(1, BLOWDOWN_RPM / Math.max(200, this.sim.rpm)) ** (2 / 3);
    e.t = 0;
  }
}
