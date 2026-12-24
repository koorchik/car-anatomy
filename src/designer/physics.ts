// Zero-dimensional engine performance model: wide-open-throttle state at each engine speed.
// It computes in microseconds so the charts follow a slider. It estimates, it doesn't simulate gas flow.
//
// Sources and the status of each relation are listed in docs/engine-designer-model.md.

import { liftWindow } from '../engine/kinematics.ts';
import { mixingHaste, smokeLimit } from '../shared/diesel-mixing.ts';
import {
  type BarAbsolute, type BarDifference, type BarGauge, type Celsius, CrankDegrees, type CrankNm, type CrankRpm, type CubicMetres, type GramsPerKwh,
  HP_PER_KW, KelvinAbsolute, type KgPerS, type Kilograms, type KilogramSquareMetres, Kilowatts, type Litres, type LitresPerHour, type MegajoulesPerKg,
  type Megapascals, type Metres, MetresPerS, type MetresPerS2, type MetricHp, type Millimetres, type Milliseconds, type Pascals, RAD_PER_DEG,
  type Seconds,
} from '../shared/units.ts';
import {
  displacementL,
  effectiveOpen,
  exhaustGroups,
  isRotary,
  isTurbo,
  sweptPerChamber,
  turboCount,
  valveSplit,
  type Design,
} from './design.ts';
import { knockIntegral, MOST_RETARD, peakRatio, timingKept, type Burn } from './burn.ts';
import { firingFromCrank } from './crank.ts';
import { FUELS, heatReleaseFactor, releasedHeatFactor } from './fuels.ts';
import { sumpFrictionBar, sumpMassKg } from './lubrication.ts';
import {
  camAt,
  earlyCloseFill,
  effectiveCompression,
  hasVariableValves,
  mechanismFrictionBar,
  mechanismMassKg,
  overlapArea,
  parkCam,
  phaserCorners,
  reliefLimit,
  shiftLimits,
  type CamChoice,
} from './valvetrain.ts';

/** @source combustion/outside-air */
const P_ATM = 101.3e3; // Pa
/** @source combustion/outside-air */
export const T_ATM = KelvinAbsolute(298); // K, also the outside air of the systems layers
/** @source engines/gas-at-room */
const R_AIR = 287;
/** @source engines/gas-at-room */
const CP_AIR = 1005;
/** @source engines/gas-at-room */
const CP_EXH = 1150;
/** @source engines/gas-at-room */
export const COMPRESSOR_EXP = 0.286; // (gamma - 1) / gamma for air
/** @source engines/gas-at-room */
const TURBINE_EXP = 0.248; // the same for exhaust gas

// Global calibration, fixed against the validation table in tests/designer-physics.test.ts.
/** @source engines/cycle-realism */
const CYCLE_REALISM = 0.825; // real indicated efficiency relative to the ideal fuel-air cycle
/**
 * Heat the walls take from the gas before it leaves the cylinder, as a number of transfer units on wallLaw. One law sets
 * how it falls with speed and size, both here and in the work it costs. Calibrated on exhaust temperature near peak power.
 * @source engines/wall-heat
 */
const WALL_UNITS = { petrol: 0.24, diesel: 0.24, rotary: 0.15 };
/** Mean heat capacity of exhaust gas between the intake and T, J/(kg K): CP_BASE + CP_SLOPE T. Tables give 1095 up to 700 K, 1165 up to 1100, 1210 up to 1400. @source engines/exhaust-heat-capacity */
const CP_BASE = 1025;
/** @source engines/exhaust-heat-capacity */
const CP_SLOPE = 0.13;
/** Temperature of exhaust gas that takes this much heat, J/kg, from the intake's temperature. */
const warmed = (from: number, heat: number): number => {
  const b = CP_BASE + CP_SLOPE * from;
  return from + (Math.sqrt(b * b + 4 * CP_SLOPE * heat) - b) / (2 * CP_SLOPE);
};
/** Share of the heat left in the gas that is still there in the manifold: the port and dissociation keep the rest. @source engines/wall-heat */
const EXHAUST_KEPT = 0.95;
/** Temperature at the exhaust valve of the gas RpmPoint.egtC tells in the manifold, K: the cylinder model's place to look. @source engines/exhaust-at-valve */
export const valveExhaustK = (egtC: Celsius, intakeK: KelvinAbsolute): KelvinAbsolute => {
  const t = egtC + 273;
  return warmed(intakeK, ((CP_BASE + CP_SLOPE * t) * (t - intakeK)) / EXHAUST_KEPT) as KelvinAbsolute;
};
/** Hotter gas earlier in the stroke gives the walls more heat, later ignition less, per degree [fitted to the exhaust of the cylinder model: 130 to 190 K hotter at 20° late]. @source engines/wall-heat */
const SPARK_WALL = 0.012;
/**
 * Direct injection cools the charge in the cylinder (FuelData.directCooling), as the page of the cylinder does too. Of that
 * coolness of the end gas so much brings more air in: the rest comes when the intake is nearly shut, or is the walls'.
 * @source engines/charge-warming
 */
const DIRECT_DENSER = 8 / 14;
/** The heat capacity of the vapour holds back the heating of a rich charge as it is squeezed: exponent per unit of fuel over λ 1 [from tables of petrol vapour]. @source engines/charge-warming */
const VAPOUR_HEATING = 0.036;
/** What the valves, the walls and the gas pushed about warm the fresh charge by until the intake closes, K [fitted to the cylinder model: 20 to 40]. @source engines/charge-warming */
const WALL_WARMING = 25;
/** Exponent the temperature grows with on compression, walls included: that of the cylinder model, whose pressure without fire is the measured one. @source engines/charge-warming */
const SQUEEZE = 0.33;
/** Times its rated flow, where the falling efficiency of the wheel eats what more gas would add: the most power it gives. @source engines/turbine */
const TURBINE_MOST_FLOW = 2.6;
/**
 * What the blowdown pulses give a turbine beyond a steady flow of the same mean, as a share, where the mean pressure ratio is
 * low: the work grows faster than the pressure, so the peaks count for more (the pulse factor of Watson and Janota). Fitted
 * to the speeds at which the makers' torque plateaus begin [estimate].
 * @source engines/turbine
 */
const PULSE_GAIN = 0.8;
/** Exhaust flow at which a turbine sized for one horsepower works at its rated point, kg/s. @source engines/turbine */
const TURBINE_KGS_PER_HP = 0.0005;
// Residual gas and dilution. Structure after Fox, Cheng and Heywood (SAE 931025), constants mine.
/** @source engines/residual-gas */
const BACKFLOW_CD = 0.6; // discharge coefficient of the overlap opening, as of a plain orifice
/** @source engines/residual-gas */
const DILUTION_GAIN = 0.15; // cooler burn per unit of residual above 6 %
/** @source engines/residual-gas */
const DILUTION_LIMIT = 0.2; // past this share of residual gas the burn turns unstable
/** @source engines/residual-gas */
const DILUTION_LIMIT_K = 8;
/** Least valve-to-piston gap the reliefs are cut for, mm. @source engines/valve-gap */
const RELIEF_GAP = 1.5;
/**
 * Retard a calibrator accepts from the variable valve gear before it backs off, degrees. My estimate, kept
 * under LONG_RETARD, at which diagnostics call an engine knock-limited, so that the computer's own choice of
 * phase never earns that warning. Interpolation between the schedule speeds may add a little.
 * @source engines/retard-bounds
 */
export const KNOCK_MARGIN = CrankDegrees(10);
/** Heat lost by the gas trapped in a resting cylinder each time it is squeezed, bar of mean pressure. @source engines/gas-spring */
const GAS_SPRING_BAR = 0.1;

export interface ValveEvents {
  /** All in crank degrees after firing TDC, as kinematics uses them. */
  exhaustOpen: CrankDegrees;
  exhaustClose: CrankDegrees;
  intakeOpen: CrankDegrees;
  intakeClose: CrankDegrees;
  /** Intake closing after bottom dead centre. */
  ivcAbdc: CrankDegrees;
  /** Exhaust opening before bottom dead centre. */
  evoBbdc: CrankDegrees;
  overlap: CrankDegrees;
}

/** What the cams do at one moment: events in crank degrees after firing TDC, and lifts in mm. */
export interface CamState {
  events: ValveEvents;
  intakeLift: Millimetres;
  exhaustLift: Millimetres;
  /** The intake valve sets the load, so its small opening throttles the flow as a butterfly would. */
  throttling?: boolean;
}

/** Share of fuel energy that reaches the shaft. BSFC in g/kWh, heating value in MJ/kg; 1 kWh is 3.6 MJ. */
export const brakeEfficiency = (bsfc: GramsPerKwh, lhv: MegajoulesPerKg): number => 3600 / (bsfc * lhv);

/** @source engines/valve-events */
export function valveEvents(d: Design): ValveEvents {
  // Centre lines around the lobe separation, with the customary 4 degree intake advance.
  const intakeCentre = d.lobeSeparation - 4;
  const exhaustCentre = d.lobeSeparation + 4;
  const intakeOpenBtdc = d.intakeDuration / 2 - intakeCentre;
  const intakeCloseAbdc = intakeCentre + d.intakeDuration / 2 - 180;
  const exhaustOpenBbdc = exhaustCentre + d.exhaustDuration / 2 - 180;
  const exhaustCloseAtdc = d.exhaustDuration / 2 - exhaustCentre;
  return {
    exhaustOpen: (180 - exhaustOpenBbdc) as CrankDegrees,
    exhaustClose: (360 + exhaustCloseAtdc) as CrankDegrees,
    intakeOpen: (360 - intakeOpenBtdc) as CrankDegrees,
    intakeClose: (540 + intakeCloseAbdc) as CrankDegrees,
    ivcAbdc: intakeCloseAbdc as CrankDegrees,
    evoBbdc: exhaustOpenBbdc as CrankDegrees,
    overlap: (intakeOpenBtdc + exhaustCloseAtdc) as CrankDegrees,
  };
}

export interface RpmPoint {
  rpm: CrankRpm;
  torqueNm: CrankNm;
  powerKw: Kilowatts;
  powerHp: MetricHp;
  bmepBar: BarDifference;
  /** Air trapped relative to what fills the displacement at outside air density. */
  fillRatio: number;
  /** Relative to the manifold's own density, the classic volumetric efficiency. */
  volumetricEfficiency: number;
  /** Manifold pressure above atmospheric. */
  boostBar: BarGauge;
  /** Air behind the charger and its cooler, K, before the fuel cools it; the outside's without a charger. */
  chargeAirK: KelvinAbsolute;
  /** Exhaust pressure above atmospheric, seen by the cylinder. */
  backpressureBar: BarGauge;
  /** The part of it caused by the pipe, catalyst and muffler. */
  pipeBackBar: BarDifference;
  /** Air speed in the intake runner, as a Mach number. */
  runnerMach: number;
  bsfc: GramsPerKwh;
  fuelLh: LitresPerHour;
  fuelKgs: KgPerS;
  egtC: Celsius;
  pistonSpeed: MetresPerS;
  peakPressureBar: BarAbsolute;
  /** Degrees the ignition computer had to retard. */
  knockRetard: CrankDegrees;
  /** Share of the charge that is exhaust left over from the last cycle. */
  residual: number;
  /** Mean pressure spent pumping the gas in and out, bar. */
  pumpingBar: BarDifference;
  /** Phasers, crank degrees later than park. */
  intakeShift: CrankDegrees;
  exhaustShift: CrankDegrees;
  highCam: boolean;
  /** Above 1: still knocking with retard exhausted. */
  knockSeverity: number;
  machIndex: number;
  /** Shares of fuel energy. */
  energy: EnergyBalance;
}

export interface EnergyBalance {
  brake: number;
  friction: number;
  pumping: number;
  coolant: number;
  exhaust: number;
  unburned: number;
}

/** What turns an engine with no fuel, as the Willans line for part load needs it. */
export interface Motoring {
  /** Friction with no load, accessories, and pumping out of an empty manifold, N·m, on the points' speeds. */
  interceptNm: CrankNm[];
  /** Pumping torque that one atmosphere in the manifold gives back, N·m. */
  atmosphereNm: CrankNm;
}

export interface Performance {
  points: RpmPoint[];
  /** Full load with the compressor bypassed, on every fourth of the points' speeds. Empty without a turbo. */
  offBoost: RpmPoint[];
  motoring: Motoring;
  peakPower: RpmPoint;
  peakTorque: RpmPoint;
  bestBsfc: RpmPoint;
  displacementL: Litres;
  /** What an ordinary car needs at a steady 100 km/h, CRUISE_KW at the crank. */
  cruise: CruiseState;
  massKg: Kilograms;
  /** Reciprocating mass of one cylinder, kg. */
  reciprocatingKg: Kilograms;
  inertia: KilogramSquareMetres;
  idleRpm: CrankRpm;
  /** Highest speed the engine can actually pull to, free-revving. */
  topRpm: CrankRpm;
  /** What the crank-speed simulation treats as redline: topRpm, kept above idle. */
  redlineRpm: CrankRpm;
  revTimeS: Seconds;
  /** Valve spring starts to lose control of the valve. */
  floatRpm: CrankRpm;
  /** The least speed at which speed alone breaks the engine: rod, piston or rotor. */
  failureRpm: CrankRpm;
  /** The rod's own, whatever the piston does before it. */
  rodFailureRpm: CrankRpm;
  /** Peak piston acceleration at the rev limit, m/s2. */
  pistonAccel: MetresPerS2;
  rodStressMpa: Megapascals;
  /** Least piston-to-valve distance through the cycle, mm. Negative means they hit. */
  valveClearance: Millimetres;
  intakeTuneRpm: CrankRpm;
  exhaustTuneRpm: CrankRpm;
  events: ValveEvents;
  /** 0 silky to 1 lumpy. */
  roughness: number;
  /** Normalised net torque per normalised speed, for the crank-speed simulation. */
  torqueTable: number[];
  /** Compression temperature at the end of a cold-start stroke, K. */
  coldCompressionK: KelvinAbsolute;
  catches: boolean;
  /** Seconds for a turbo to come up to speed. */
  boostLagS: Seconds;
  firingIntervals: CrankDegrees[];
  firingOrder: number[];
  /** Variable valve gear. Null without any. */
  valvetrain: ValvetrainPerformance | null;
  /** Compression counted from the moment the intake closes, with the cam in the middle of its travel. */
  effectiveCompression: number;
}

/**
 * Power at the crank that holds an ordinary car at 100 km/h on the level, kW: 570 N of drag and rolling, the middle of the
 * site's road cars (420 in the Prius, 670 in the Z06), over 0.93 of the driveline.
 * @source engines/cruise
 */
export const CRUISE_KW = Kilowatts(17);

export interface CruiseState {
  /** Speed it is held at: 2500 rpm, or as much more as the engine needs to make the power. */
  rpm: CrankRpm;
  fuelLh: LitresPerHour;
  bsfc: GramsPerKwh;
  efficiency: number;
  reachable: boolean;
  /** Phasers, crank degrees later than park. */
  intakeShift: CrankDegrees;
  exhaustShift: CrankDegrees;
  /** Cylinders firing. */
  activeCylinders: number;
  /** Intake valve lift, mm. */
  liftMm: Millimetres;
  pumpingBar: BarDifference;
  residual: number;
}

export interface ValvetrainPerformance {
  /** Full-load schedule nodes. */
  nodeRpm: CrankRpm[];
  wotIntake: CrankDegrees[];
  wotExhaust: CrankDegrees[];
  /** Torque at the nodes on each cam with its own best phase. Equal arrays without switching. */
  lowTorque: CrankNm[];
  highTorque: CrankNm[];
  /** Charge trapped on the high cam over the low one at the nodes. */
  highGain: number[];
  /** Lowest speed above which the high cam is never worse. Null when it is never better. */
  crossoverRpm: CrankRpm | null;
  /** Torque given away between the switch and the crossover, N·m. */
  switchDeficitNm: CrankNm;
  /** Depth of the valve reliefs the phasers need, mm. */
  reliefMm: Millimetres;
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

export type ChargerMachine = 'turbo' | 'roots' | 'centrifugal';

/** Pressure ratio one wheel holds before the speed it needs costs efficiency [estimate, from typical compressor maps]. @source engines/compressor */
const SINGLE_STAGE = 3.5;

/**
 * Isentropic efficiency of the machine near its best flow. One figure sets both the power it takes and the heat it adds.
 * A Roots blower doesn't compress inside: it pushes the air out against the full manifold pressure, so its work grows as
 * PR - 1 and the ideal share of it falls on its own. The 0.7 stands for leaks round the rotors and gears.
 * @source engines/compressor
 */
export function chargerEfficiency(machine: ChargerMachine, pressureRatio: number): number {
  if (machine === 'roots') {
    const over = Math.max(pressureRatio - 1, 1e-3);
    return (0.7 * ((1 + over) ** COMPRESSOR_EXP - 1)) / COMPRESSOR_EXP / over;
  }
  const best = machine === 'turbo' ? 0.74 : 0.72;
  return best * clamp(1 - 0.16 * Math.max(0, pressureRatio - SINGLE_STAGE) ** 2, 0.4, 1);
}

/** Air temperature after a compressor of this isentropic efficiency, K. The systems layers show the same figure. */
export const compressorOutletK = (pressureRatio: number, efficiency: number): KelvinAbsolute => (T_ATM * (1 + (pressureRatio ** COMPRESSOR_EXP - 1) / efficiency)) as KelvinAbsolute;

/**
 * Pressure ratio of a belt-driven supercharger at full throttle. The drive ratio is fixed by the pulleys, not by the
 * rev limit: sized for a mean piston speed of 17 m/s. A Roots blower is full early, a centrifugal one goes with speed squared.
 * @source engines/compressor
 */
export const superchargerRatio = (kind: 'roots' | 'centrifugal', boostBar: BarGauge, rpm: CrankRpm, strokeM: Metres): number => {
  const speedShare = (rpm * 2 * strokeM) / 60 / 17;
  return 1 + boostBar * (kind === 'roots' ? clamp(speedShare / 0.28, 0, 1) : clamp(speedShare, 0, 1) ** 2);
};
/**
 * How the number of transfer units of an intercooler, UA / (m cp), falls with the air it cools. In turbulent flow the
 * charge side's transfer grows as m^0.8, which alone would leave m^-0.2; a cold side that does not follow the engine
 * takes it towards m^-1. So a cooler is at its worst at full flow and takes more of the heat in the middle of the revs,
 * where knock asks for it. The exponent is an estimate near the cautious end of those bounds: no measured curve found.
 * @source engines/intercooler
 */
const COOLER_FLOW = 0.3;

/**
 * Share of the compressor's heat the intercooler takes off, 1 − e^(−NTU). rated is that share at full boost and the rev
 * limit, flow the air of now over the air of then. @source engines/intercooler
 */
export function coolerEffectiveness(rated: number, flow: number): number {
  if (rated <= 0) return 0;
  return 1 - (1 - Math.min(rated, 0.99)) ** (clamp(flow, 0.05, 1.5) ** -COOLER_FLOW);
}

/** Taylor's limit: flow falls off sharply past an inlet Mach index of about 0.6 and cannot pass about 0.75/Z. @source engines/valve-flow */
const choked = (z: number): number => Math.min(1 / (1 + (z / 0.9) ** 3.5), 0.78 / Math.max(z, 0.01));

/** Gaussian bump around a speed, on a ratio scale. */
const tuneBump = (n: number, centre: number, width: number): number => {
  const x = Math.log(n / centre) / width;
  return Math.exp(-x * x);
};

/** @source engines/pipe-tuning */
export const intakeTuneRpm = (d: Design): CrankRpm => {
  // Runner tuning: the suction wave returns as the valve is about to close. Heuristic, see the model notes.
  const closedDeg = 480;
  const a = 345;
  const effective = (d.runnerLength + d.runnerDia * 0.5) / 1000;
  return ((closedDeg * a) / (96 * effective)) as CrankRpm;
};

/** @source engines/pipe-tuning */
export const exhaustTuneRpm = (d: Design, events: ValveEvents): CrankRpm => {
  // Primary-pipe tuning after A. Graham Bell: L[in] = 850 ED / N - 3, with ED = 180 + EVO BBDC.
  const lengthIn = d.headerLength / 25.4;
  return ((850 * (180 + events.evoBbdc)) / (lengthIn + 3)) as CrankRpm;
};

/** Piston with its pin and rings, kg. Scales with the cube of the bore. @source engines/moving-masses */
const pistonMass = (d: Design): number => 0.55e-6 * d.bore ** 3 * { cast: 1.08, forged: 1, light: 0.78 }[d.pistonMaterial];

/** Connecting rod, kg. Scales with its own size. @source engines/moving-masses */
const rodMass = (d: Design): number => 5.35e-7 * d.rodLength * d.bore ** 2 * { steel: 1, titanium: 0.62 }[d.rodMaterial];

/** Peak inertia mass, kg: the piston and the third of the rod that moves with it. */
export function reciprocatingMass(d: Design): Kilograms {
  return (pistonMass(d) + rodMass(d) / 3) as Kilograms;
}

/**
 * Mass that turns on the crankpin for one cylinder, kg: the rest of the rod and its share of the pin,
 * a steel cylinder of the size the 3D model draws. Webs are left out. An estimate, used by the balance arrows.
 * @source engines/moving-masses
 */
export function rotatingMass(d: Design): Kilograms {
  const bore = d.bore / 1000;
  const pin = 7850 * (Math.PI / 4) * (0.44 * bore) ** 2 * (0.28 * bore);
  return ((rodMass(d) * 2) / 3 + pin) as Kilograms;
}

/** One rotor with its bearing, kg, scaled from the 13B's 4.5 kg. @source engines/moving-masses */
export const rotorMass = (d: Design): Kilograms => (4.5 * (d.rotorWidth / 80) * (d.rotorR / 105) ** 2) as Kilograms;

/** @source engines/piston-inertia */
const pistonAccelAt = (d: Design, rpm: number): number => {
  const w = (rpm * Math.PI) / 30;
  const r = d.stroke / 2000;
  return r * w * w * (1 + d.stroke / 2 / d.rodLength);
};

/** @source engines/rod-strength */
const rodStressAt = (d: Design, rpm: number): number => {
  // Rod section area grows with the bore square. Stress in MPa.
  const area = 0.028 * d.bore * d.bore;
  return (reciprocatingMass(d) * pistonAccelAt(d, rpm)) / area;
};

/**
 * Stress in the rod's section at which something in the chain from crown to bolts gives way, MPa. A cast piston tears at
 * its pin boss long before a forged one, and the rods and bolts that come with it are made for no more [estimate].
 * @source engines/rod-strength
 */
const rodFailStress = (d: Design): number => ({ steel: 235, titanium: 250 })[d.rodMaterial] * (d.pistonMaterial === 'cast' ? 0.735 : 1);

/** Mean piston speed at which rings and oil film give up, m/s. Racing engines stay near 25. @source engines/piston-speed */
export const PISTON_SPEED_LIMIT = MetresPerS(30);

/** @source engines/rod-strength */
const rodFailureRpm = (d: Design): number => {
  if (isRotary(d)) return 14000 * (15 / d.rotorE) ** 0.5;
  const reference = 1000;
  return reference * Math.sqrt(rodFailStress(d) / rodStressAt(d, reference));
};

/** What speed alone breaks first: the rod, the piston or, in a rotary, the rotor. @source engines/piston-speed */
const failureRpm = (d: Design): number => (isRotary(d) ? rodFailureRpm(d) : Math.min(rodFailureRpm(d), (PISTON_SPEED_LIMIT * 30000) / d.stroke));

/** @source engines/valve-float */
const floatRpm = (d: Design): number => {
  if (isRotary(d)) return Infinity;
  const train = { dohc: 0.1, sohc: 0.13, ohv: 0.17 }[d.valvetrain] * (d.intakeValve / 34);
  const halfSpan = (d.intakeDuration / 4) * RAD_PER_DEG;
  // Real cams are asymmetric: the deceleration the spring must follow is well under the symmetric peak.
  const shape = (((Math.PI / halfSpan) ** 2 * (d.lift / 1000)) / 2) * 0.4;
  // F = m a, with cam angular speed half of the crank's.
  const camW = Math.sqrt(d.springForce / (train * shape));
  return ((camW * 2) * 30) / Math.PI;
};

/** How far past the speed at which its fuel still burns in time a diesel is turned: 0 up to it, 1 at twice it. */
export const dieselHaste = (d: Design, rpm: CrankRpm): number => (FUELS[d.fuel].diesel ? mixingHaste(rpm, d.bore) : 0);

/** Lambda under which a diesel smokes at this speed. */
export const smokeLambda = (d: Design, rpm: CrankRpm): number => smokeLimit(dieselHaste(d, rpm));

/** Share of the work kept when the end of a diesel's burn falls late into the expansion [estimate]. @source engines/diesel-late-burn */
export const lateBurn = (haste: number): number => 1 - 0.55 * (1 - Math.exp(-1.1 * haste ** 1.4));

/** Loss coefficient of a muffler by how open it is. Passes through the three typical mufflers. @source engines/muffler-loss */
const mufflerLoss = (open: number): number => {
  const points: Array<[number, number]> = [[0, 5], [0.25, 3], [0.62, 1.15], [0.95, 0.25], [1, 0.2]];
  for (let i = 1; i < points.length; i++) {
    const [x1, y1] = points[i]!;
    const [x0, y0] = points[i - 1]!;
    if (open <= x1) return y0 + ((open - x0) / (x1 - x0)) * (y1 - y0);
  }
  return 0.2;
};

export interface OperatingPoint {
  /** Fraction of atmospheric pressure the throttle lets through. 1 is wide open. */
  throttle: number;
  lambda: number;
  /** Compressor bypassed: a cruise condition. */
  noBoost: boolean;
  /** Cam position and profile. The design's own cam when left out. */
  cam?: CamState;
  /** Share of cylinders firing, 1 when all are. */
  active?: number;
}

/** Turbine inlet pressure from Stodola's ellipse law: p3^2 - p4^2 grows with flow^2 and with T3. @source engines/turbine */
export const turbineInletPressure = (p4: Pascals, flow: number, t3: KelvinAbsolute): Pascals => Math.hypot(p4, P_ATM * 1.96 * flow * Math.sqrt(t3 / 1150)) as Pascals;

/** Below this end-of-compression temperature on a cold start, diesel fuel won't light by itself, glow plugs or not. @source engines/diesel-cold-start */
export const COLD_IGNITION_K = KelvinAbsolute(600);

/** @source engines/model-run */
export class Model {
  readonly d: Design;
  readonly fuel: (typeof FUELS)[keyof typeof FUELS];
  readonly vdM3: CubicMetres;
  readonly events: ValveEvents;
  readonly floatAt: CrankRpm;
  readonly intakeTune: CrankRpm;
  readonly exhaustTune: CrankRpm;
  readonly baseCam: CamState;

  constructor(d: Design) {
    this.d = d;
    this.fuel = FUELS[d.fuel];
    // A rotor chamber fires once per shaft turn, not per two, so in four-stroke terms it counts double.
    this.vdM3 = (((isRotary(d) ? 2 : 1) * sweptPerChamber(d) * d.cylinders) / 1e9) as CubicMetres;
    this.events = valveEvents(d);
    this.floatAt = floatRpm(d) as CrankRpm;
    this.intakeTune = intakeTuneRpm(d);
    this.exhaustTune = exhaustTuneRpm(d, this.events);
    this.baseCam = camAt(d, { high: true });
  }

  /** Calls of at(), to keep the schedule search honest about its cost. */
  calls = 0;

  private strokeM(): number {
    return isRotary(this.d) ? (4 * this.d.rotorE) / 1000 : this.d.stroke / 1000;
  }

  /** Breathing of the valves: Taylor's inlet Mach index. */
  private machIndex(rpm: number, sound: number, cam: CamState): number {
    const d = this.d;
    const sp = (2 * this.strokeM() * rpm) / 60;
    if (isRotary(d)) {
      // Ports sized like Mazda's: index reaches about 0.5 at 9000 rpm on the 13B. A wider runner means a bigger port.
      return ((0.5 * rpm * d.rotorE) / (9000 * 15)) * (345 / sound) * (40 / d.runnerDia);
    }
    const { intake } = valveSplit(d);
    const ratio = (d.bore / d.intakeValve) ** 2 / intake;
    const liftShape = (1 - Math.exp((-cam.intakeLift / d.intakeValve) / 0.13)) / 0.865;
    const duration = cam.events.intakeClose - cam.events.intakeOpen;
    const flow = 0.4 * liftShape * (duration / 245) ** 0.8;
    return (ratio * sp) / (sound * flow);
  }

  private breathing(rpm: number, z: number, sound: number, valves: CamState): number {
    const d = this.d;
    const { ivcAbdc, overlap } = valves.events;
    let cam = 1;
    if (!isRotary(d)) {
      // Speed index without the cam's own help, because the cam timing decides which speed it suits.
      const speed = z * ((valves.events.intakeClose - valves.events.intakeOpen) / 245) ** 0.8;
      const late = Math.max(ivcAbdc, 5);
      const zCam = 0.42 * (late / 50) ** 0.75;
      if (speed < zCam) cam -= 0.22 * (late / 60) ** 1.6 * (1 - speed / zCam) ** 2;
      cam += 0.05 * (late / 60) * Math.exp(-(((speed - zCam) / 0.14) ** 2));
      const ov = Math.max(overlap, 0);
      cam -= 0.12 * (ov / 60) ** 1.4 * Math.max(0, 1 - z / 0.3) ** 2;
    } else {
      cam -= 0.16 * Math.max(0, 1 - z / 0.3) ** 2;
    }

    // Long narrow runners make stronger waves; a wide runner barely resonates and is free of loss.
    const mach = this.runnerMach(rpm, sound);
    const wave = clamp(mach / 0.22, 0.25, 1);
    const intakeTune = 0.07 * wave * (tuneBump(rpm, this.intakeTune, 0.2) + 0.45 * tuneBump(rpm, this.intakeTune / 1.55, 0.14)) - 0.004;
    const ductLoss = 0.55 * mach * mach;
    // Fast air keeps flowing in after bottom dead centre. In a wide runner it is too slow for that at low speed.
    const lazyAir = 0.03 * Math.exp(-((mach / 0.12) ** 2));

    // Primary pipes only tune a free-flowing exhaust. A turbine right behind them erases the wave.
    const lengthEffect = clamp(d.headerLength / 450, 0.25, 1);
    // Fast gas in a narrow primary keeps pulling after the valve starts to close, which helps at low speed.
    const headerMach = (1.3 * ((2 * this.strokeM() * rpm) / 60) * (this.pistonAreaMm2() / ((Math.PI / 4) * d.headerDia ** 2))) / 600;
    const pull = clamp(headerMach / 0.1, 0, 1);
    const exhaustTune = isTurbo(d) ? 0 : 0.055 * lengthEffect * clamp(pull, 0.4, 1) * tuneBump(rpm, this.exhaustTune, 0.22) - 0.012 * lengthEffect + 0.03 * pull;

    const float = rpm > this.floatAt ? Math.exp(-(((rpm - this.floatAt) / (0.09 * this.floatAt)) ** 2)) : 1;
    return 0.965 * choked(z) * cam * (1 + intakeTune + exhaustTune - ductLoss - lazyAir) * float;
  }

  private pistonAreaMm2(): number {
    const d = this.d;
    return isRotary(d) ? d.rotorR * d.rotorWidth * 0.55 : (Math.PI / 4) * d.bore ** 2;
  }

  private runnerMach(rpm: number, sound: number): number {
    const sp = (2 * this.strokeM() * rpm) / 60;
    return (sp * (this.pistonAreaMm2() / ((Math.PI / 4) * this.d.runnerDia ** 2))) / sound;
  }

  /** Pressure lost pushing gas past the exhaust valves, Pa. Not capped at sonic: a tiny valve really does choke. */
  private exhaustValveDrop(sp: number, rhoExh: number, cam: CamState): number {
    const d = this.d;
    if (isRotary(d)) return 0;
    const { exhaust } = valveSplit(d);
    const ratio = (d.bore / d.exhaustValve) ** 2 / exhaust;
    const liftShape = (1 - Math.exp((-cam.exhaustLift / d.exhaustValve) / 0.13)) / 0.865;
    const flow = 0.4 * liftShape * ((cam.events.exhaustClose - cam.events.exhaustOpen) / 245) ** 0.8;
    const speed = (sp * ratio) / flow;
    return Math.min(0.35 * 0.5 * rhoExh * speed * speed, 4e5);
  }

  /** Heywood's ideal-cycle volumetric efficiency: back pressure leaves more residual gas behind. */
  private residualEffect(pe: number, pi: number, cam: CamState): number {
    const d = this.d;
    const g = 1.35;
    const r = d.compression;
    const ratio = clamp(pe / pi, 0.3, 4);
    const ideal = (g - 1) / g + (r - ratio) / (g * (r - 1));
    const baseline = (g - 1) / g + (r - 1) / (g * (r - 1));
    // Gas pushed back through the overlap is counted in at(), so only blow-through under boost remains here.
    const scavenge = !isRotary(d) ? 0.0012 * clamp(cam.events.overlap, 0, 90) * clamp(1 - ratio, 0, 0.4) : 0;
    return (ideal / baseline) * (1 + scavenge);
  }

  /** Heat loss to the walls relative to a chamber of 86 x 86 mm at a piston speed of 12 m/s: worse in small chambers and at low speed. */
  private wallLaw(sp: number): number {
    const d = this.d;
    const shape = isRotary(d) ? 0.058 : 2 / d.bore + 1 / d.stroke;
    return (shape / 0.0349) * (12 / Math.max(sp, 2)) ** 0.3;
  }

  /**
   * Work left after the exhaust valve lets the gas go before bottom dead centre, as a share of what the usual 59 degrees
   * keep. The gas expands along p ~ V^-1.3; the part of that work after the opening is lost, less so at speed, because the
   * pressure takes time to fall. Opened late at speed, the cylinder is still full of pressure when the piston turns, and
   * pushing it out costs work instead. Both strengths are estimates; the best opening moves earlier with speed.
   */
  private blowdown(sp: number, cam: CamState): number {
    const d = this.d;
    if (isRotary(d)) return 1;
    const r = d.compression;
    const left = (evoBbdc: number): number => {
      const g = (180 - clamp(evoBbdc, 0, 150)) * RAD_PER_DEG;
      const crank = d.stroke / 2;
      const s = crank * Math.sin(g);
      const x = (crank + d.rodLength - crank * Math.cos(g) - Math.sqrt(d.rodLength ** 2 - s * s)) / d.stroke;
      return ((1 + (r - 1) * x) ** -0.3 - r ** -0.3) / (1 - r ** -0.3);
    };
    const lost = 0.8 / (1 + sp / 9);
    const kept = (evoBbdc: number): number => 1 - lost * left(evoBbdc) - 0.13 * Math.exp((-Math.max(evoBbdc, 0) / 59) * (9 / Math.max(sp, 1)));
    return kept(cam.events.evoBbdc) / kept(59);
  }

  /** Indicated efficiency at the best ignition timing. */
  private cycleEfficiency(sp: number, lambda: number): number {
    const d = this.d;
    const r = d.compression;
    let ideal: number;
    if (this.fuel.diesel) {
      const g = 1.33;
      // Fuel injected later as load rises: cut-off ratio grows with the fuelling.
      const cutoff = 1 + 1.6 / Math.max(lambda, 1);
      ideal = 1 - (r ** (1 - g) * (cutoff ** g - 1)) / (g * (cutoff - 1));
    } else {
      const g = 1.3 + 0.05 * clamp(1 - 1 / lambda, -0.2, 0.35);
      ideal = 1 - r ** (1 - g);
    }
    const heat = 1 - clamp(0.075 * this.wallLaw(sp), 0, 0.6);
    const rotaryShape = isRotary(d) ? 0.93 : 1;
    return ideal * CYCLE_REALISM * heat * rotaryShape;
  }

  /**
   * Willans intercept as a mean effective pressure, bar. Pumping is counted out of an empty manifold, since it
   * falls linearly as the charge fills it; friction at the peak pressure of a throttled, or unthrottled diesel, stroke.
   */
  motoringBar(rpm: CrankRpm): BarDifference {
    const sp = (2 * this.strokeM() * rpm) / 60;
    const manifold = this.fuel.diesel ? 1 : 0.3;
    return (this.frictionBar(sp, manifold * this.d.compression ** 1.32) + 0.08 + (P_ATM * 1.03) / 1e5) as BarDifference;
  }

  /** Torque of one bar of mean effective pressure, N·m. */
  get nmPerBar(): number {
    return (1e5 * this.vdM3) / (4 * Math.PI);
  }

  /** @source engines/friction */
  private frictionBar(sp: number, peakBar: number): number {
    const d = this.d;
    if (isRotary(d)) return 0.35 + 0.004 * peakBar + 0.0016 * sp * sp + 0.012 * sp;
    const ratio = d.rodLength / d.stroke;
    const sideLoad = 1 + 0.25 * Math.max(0, 1.7 / ratio - 1);
    const train = { dohc: 0.06, sohc: 0.04, ohv: 0.02 }[d.valvetrain] + 0.012 * d.valvesPerCyl + 0.07 * Math.max(0, (d.springForce - 400) / 700);
    const smallBore = (86 / d.bore) ** 0.5;
    const shafts = 0.05 * d.balanceShafts + (d.directInjection ? 0.03 : 0);
    return (0.34 * smallBore + train + shafts + mechanismFrictionBar(d)) + 0.0048 * peakBar + sideLoad * (0.012 * sp + 0.00105 * sp * sp) + sumpFrictionBar(d, sp as MetresPerS);
  }

  /**
   * End of compression from the charge actually trapped: what the cylinder held when the intake closed,
   * squeezed from that moment on. Late or early closing traps less and squeezes it less: the Atkinson and
   * Miller cycles get their knock margin from this alone. rho is the density in the manifold. Pressure in atm, temperature in K.
   */
  private endOfCompression(rho: number, tIm: number, cam: CamState, ve: number, residual: number, tResidual: number, lambda: number): { p: number; t: number } {
    const d = this.d;
    const r = d.compression;
    const rIvc = effectiveCompression(d, cam.events);
    // Fresh charge warmed by the walls, and by whatever exhaust stayed behind, as hot as it is at this speed.
    const { chargeCooling, diesel } = this.fuel;
    const direct = this.directCooling;
    // Fuel over what the density has counted: injected into the cylinder, or more of it in a rich mixture.
    const cooler = (chargeCooling + direct) / lambda - chargeCooling - DIRECT_DENSER * direct;
    const warm = tIm - cooler + WALL_WARMING;
    const tIvc = warm + residual * (tResidual - warm);
    const t = tIvc * rIvc ** (SQUEEZE - (diesel ? 0 : VAPOUR_HEATING * (1 / lambda - 1)));
    // The gas law for what is in the clearance now: the air, and what was left of the last cycle.
    return { p: ((rho * ve * (r - 1)) / Math.max(1 - residual, 0.2)) * R_AIR * t / 101325, t };
  }

  /** What fuel sprayed into the cylinder cools the end gas by, K; a diesel's comes too late to. */
  private get directCooling(): number {
    return this.d.directInjection ? this.fuel.directCooling : 0;
  }

  /** Time the flame takes across the chamber, ms. A rotor has two plugs along its chamber, so each flame has half the way. */
  private burnMs(sp: number): number {
    const d = this.d;
    return (isRotary(d) ? d.rotorR * 0.5 : d.bore) * 0.7 / (1.6 * sp + 5);
  }

  /** Crank degrees the flame takes at this speed: what the peak and the cost of a late spark go by. */
  burnDegrees(rpm: CrankRpm): CrankDegrees {
    return (0.006 * rpm * this.burnMs((2 * this.strokeM() * rpm) / 60)) as CrankDegrees;
  }

  /**
   * Degrees the ignition computer retards until the end gas outlasts the flame. from is where the search starts: the answer
   * of the pass before, which the boost loop hardly moves.
   */
  private knock(pEc: number, tEc: number, burn: Burn, burnMs: number, from: number): { retard: number; severity: number } {
    const { fuel, d } = this;
    if (fuel.diesel) return { retard: 0, severity: 0 };
    const at = (retard: number): number => knockIntegral(pEc, tEc as KelvinAbsolute, peakRatio(burn, (retard - d.ignitionOffset) as CrankDegrees), burnMs as Milliseconds, fuel.octane);
    let retard = from;
    let value = at(retard);
    while (value > 1 && retard < MOST_RETARD) value = at(++retard);
    if (retard === from) {
      while (retard > 0) {
        const earlier = at(retard - 1);
        if (earlier > 1) break;
        value = earlier;
        retard--;
      }
    }
    return { retard, severity: value > 1 ? value : 0 };
  }

  /** Solves the boost loop and returns the full state at one speed. */
  at(rpm: CrankRpm, op: OperatingPoint): RpmPoint {
    const d = this.d;
    const fuel = this.fuel;
    const sp = (2 * this.strokeM() * rpm) / 60;
    const cycles = rpm / 120;
    const stoich = fuel.afr;
    const lambda = op.lambda;
    const cam = op.cam ?? this.baseCam;
    this.calls++;

    let pressureRatio = 1;
    let pExhaust = P_ATM * 1.03;
    let t3 = 1050;
    // The same without the computer's retard. Retard heats the gas, hot gas left behind and more boost bring more knock,
    // and that loop has two answers at one speed; so the turbine and the residual gas see the design's own timing.
    let calmT3 = 1050;
    let compressorKw = 0;
    let compressorEff = 0.74;
    /** Share of the turbine's rated flow that goes through the wheel. Kept between passes, which settle it with the rest. */
    let through = 0.5;
    let state = {} as {
      airKgs: number; fuelKgs: number; pIm: number; tIm: number; airK: number; ve: number; z: number;
      pmepBar: number; imepBar: number; peakBar: number; retard: number; severity: number;
      releasedW: number; coolantW: number; pipeBackBar: number; runnerMach: number; residual: number;
    };
    const smoke = smokeLambda(d, rpm);
    const burnMs = this.burnMs(sp);
    const active = clamp(op.active ?? 1, 0.1, 1);
    const valvesShut = active < 1 && d.deactivation !== 'fuel';

    const charger = d.charger;
    const turbo = isTurbo(d) && !op.noBoost;
    const count = turboCount(d) || 1;
    const passes = turbo ? 80 : charger === 'none' || op.noBoost ? 4 : 6;

    let lastRatio = 1;
    for (let pass = 0; pass < passes; pass++) {
      // Back pressure feeds back on the flow that causes it, so a small turbine chatters unless the steps shrink.
      const relax = Math.max(0.06, 0.55 / (1 + pass * 0.18));
      const t2 = compressorOutletK(pressureRatio, compressorEff);
      const cooled = charger === 'none' ? T_ATM : t2 - coolerEffectiveness(d.intercooler, (pressureRatio * op.throttle * rpm) / ((1 + d.boostBar) * d.rpmLimit)) * (t2 - T_ATM);
      const icDrop = charger !== 'none' && d.intercooler > 0 ? 3000 * clamp(pressureRatio - 1, 0, 2) : 0;
      const pIm = Math.max(5e3, (P_ATM * pressureRatio - icDrop) * op.throttle);
      const tIm = Math.max(240, cooled - fuel.chargeCooling - DIRECT_DENSER * this.directCooling);
      const sound = Math.sqrt(1.4 * R_AIR * tIm);
      const rho = pIm / (R_AIR * tIm);
      const z = this.machIndex(rpm, sound, cam);
      const veRaw = Math.max(0.02, this.breathing(rpm, z, sound, cam) * this.residualEffect(pExhaust, Math.max(pIm, 1e3), cam)) * earlyCloseFill(d, cam.events);
      // Exhaust pushed back into the intake through the overlap: an orifice flow over the overlap's area and time.
      const perCylinder = this.vdM3 / d.cylinders;
      const tResidual = Math.max(t3 * 0.75, 400);
      const rhoE = pExhaust / (R_AIR * tResidual);
      const fresh0 = rho * veRaw * perCylinder;
      const back = BACKFLOW_CD * (overlapArea(d, cam) / (6 * Math.max(rpm, 100))) * Math.sqrt(2 * rhoE * Math.max(0, pExhaust - pIm));
      const ve = veRaw * (1 - back / Math.max(back + fresh0, 1e-12));
      const clearance = (pExhaust * (perCylinder / Math.max(d.compression - 1, 0.5))) / (R_AIR * tResidual);
      const residual = (clearance + back) / Math.max(clearance + back + rho * ve * perCylinder, 1e-12);
      // A resting cylinder with its valves shut moves no air; with only its fuel cut it still pumps.
      const airKgs = rho * ve * this.vdM3 * cycles * (valvesShut ? active : 1);
      const burntAir = valvesShut ? airKgs : airKgs * active;
      const fuelKgs = burntAir / (stoich * lambda);

      const workFactor = heatReleaseFactor(lambda, fuel.diesel, smoke);
      const ec = this.endOfCompression(rho, tIm, cam, ve, residual, Math.max(calmT3 * 0.75, 400), lambda);
      // Heat of one chamber's burn over p·V at the end of compression, Q/(p·V). The work factor of a mixture is that of its peak as well.
      const clearanceM3 = perCylinder / Math.max(d.compression - 1, 0.5);
      const burn: Burn = { diesel: fuel.diesel, rotary: isRotary(d), compression: d.compression, degrees: this.burnDegrees(rpm), heat: (((rho * ve * perCylinder) / stoich) * fuel.lhv * 1e6 * workFactor) / (ec.p * 101325 * clearanceM3) };
      const { retard, severity } = this.knock(ec.p, ec.t, burn, burnMs, state.retard ?? 0);
      const late = retard - d.ignitionOffset;
      const peakBar = ec.p * 1.01325 * peakRatio(burn, late as CrankDegrees);

      const heatW = (burntAir / stoich) * fuel.lhv * 1e6 * workFactor;
      const dilution = fuel.diesel ? 1 : 1 + DILUTION_GAIN * Math.max(0, residual - 0.06) - DILUTION_LIMIT_K * Math.max(0, residual - DILUTION_LIMIT) ** 2;
      const bestEfficiency = this.cycleEfficiency(sp, lambda) * Math.max(0.3, dilution) * lateBurn(dieselHaste(d, rpm)) * this.blowdown(sp, cam);
      const efficiency = bestEfficiency * timingKept(late as CrankDegrees, burn.degrees);
      const indicated = heatW * efficiency;
      const swept = this.vdM3 * cycles;
      const imepBar = indicated / Math.max(swept, 1e-9) / 1e5;

      // Exhaust system restriction: losses in the pipes grow with the square of the gas speed.
      const exhaustKgs = airKgs + fuelKgs;
      // From the heat actually released: a rich mixture leaves part of it in CO and hydrogen, and its extra fuel only
      // absorbs heat. What late ignition takes from the piston goes out with the gas; what early ignition takes goes
      // into a higher peak and the walls, so advancing cools the exhaust and retarding heats it.
      const releasedW = (burntAir / stoich) * fuel.lhv * 1e6 * releasedHeatFactor(lambda, fuel.diesel, smoke);
      const wallUnits = WALL_UNITS[isRotary(d) ? 'rotary' : fuel.diesel ? 'diesel' : 'petrol'] * this.wallLaw(sp);
      const exhaustAt = (late: number): { heatW: number; kelvin: number } => {
        const spark = timingKept(Math.max(late, 0) as CrankDegrees, burn.degrees);
        const units = wallUnits * Math.max(0.5, 1 - SPARK_WALL * late);
        const left = EXHAUST_KEPT * Math.max(0, releasedW * Math.exp(-units) - heatW * bestEfficiency * spark);
        return { heatW: left, kelvin: clamp(warmed(tIm, left / Math.max(exhaustKgs, 1e-9)), 400, 1500) };
      };
      const exhaust = exhaustAt(late);
      const coolantW = Math.max(0, releasedW - indicated - exhaust.heatW);
      t3 = exhaust.kelvin;
      calmT3 = exhaustAt(-d.ignitionOffset).kelvin;
      const pipes = isRotary(d) ? 1 : exhaustGroups(d).length;
      const pipeArea = pipes * (Math.PI / 4) * (d.pipeDia / 1000) ** 2;
      const rhoExh = P_ATM / (R_AIR * Math.max(t3 * 0.75, 400));
      // The gas can't leave the pipe faster than sound, however narrow it is.
      const gasSpeed = Math.min(exhaustKgs / rhoExh / pipeArea, 480);
      const k = mufflerLoss(effectiveOpen(d) + (d.mufflerOpen === null && d.catalyst ? 0.05 : 0)) + (d.catalyst ? 0.9 : 0) + (0.02 * d.pipeLength) / d.pipeDia;
      const pipeDrop = k * 0.5 * rhoExh * gasSpeed * gasSpeed;
      const primaryArea = (Math.PI / 4) * d.headerDia ** 2;
      const primarySpeed = Math.min(1.3 * sp * (this.pistonAreaMm2() / primaryArea), 480);
      const primaryDrop = 0.6 * 0.5 * rhoExh * primarySpeed * primarySpeed + this.exhaustValveDrop(sp, rhoExh, cam);
      const p4 = P_ATM + pipeDrop;

      let turbineDriven = pExhaust;
      compressorKw = 0;
      if (turbo) {
        // Turbines on road cars are sized well under peak flow, and the wastegate passes the rest.
        const rated = d.turboSizeHp * TURBINE_KGS_PER_HP;
        const flow = exhaustKgs / count / rated;
        const overspeed = 1 - 0.12 * Math.max(0, flow - 1) ** 2;
        /** Shaft power of the turbines when this share of their rated flow goes through the wheels and the gate passes the rest. */
        const turbineW = (through: number): number => {
          const eff = 0.7 * clamp(1 - 0.12 * Math.max(0, through - 1) ** 2, 0.25, 1) * clamp(Math.sqrt(through / 0.25), 0.35, 1);
          const inlet = turbineInletPressure(p4 as Pascals, through, calmT3 as KelvinAbsolute);
          const pulses = 1 + PULSE_GAIN * clamp(2 - inlet / p4, 0, 1);
          return 0.96 * through * rated * count * CP_EXH * calmT3 * eff * pulses * (1 - (p4 / inlet) ** TURBINE_EXP);
        };
        const target = 1 + d.boostBar;
        const specific = airKgs * CP_AIR * T_ATM;
        compressorEff = chargerEfficiency('turbo', pressureRatio) * clamp(overspeed, 0.35, 1);
        const need = (ratio: number): number => (specific * (ratio ** COMPRESSOR_EXP - 1)) / compressorEff;
        // Past its best flow a turbine only chokes: the gate opens there too, whatever the boost.
        const most = Math.min(flow, TURBINE_MOST_FLOW);
        const available = turbineW(most);
        const reachable = Math.min((available * compressorEff) / Math.max(specific, 1) + 1, 2);
        const nextRatio = Math.min(target, reachable ** (1 / COMPRESSOR_EXP));
        // With the target met the gate opens just far enough: the wheel keeps the flow whose work the compressor takes.
        const wanted = need(nextRatio);
        if (available <= wanted) through = most;
        else for (let i = 0; i < 4; i++) through = clamp(through * (wanted / Math.max(turbineW(through), 1e-6)) ** 0.4, most * 1e-3, most);
        turbineDriven = turbineInletPressure(p4 as Pascals, through, calmT3 as KelvinAbsolute);
        lastRatio = pressureRatio;
        pressureRatio += (nextRatio - pressureRatio) * relax;
      } else if ((charger === 'roots' || charger === 'centrifugal') && !op.noBoost) {
        pressureRatio = superchargerRatio(charger, d.boostBar, rpm, this.strokeM() as Metres);
        compressorEff = chargerEfficiency(charger, pressureRatio);
        compressorKw = (airKgs * CP_AIR * T_ATM * (pressureRatio ** COMPRESSOR_EXP - 1)) / compressorEff / 0.95 / 1000;
        turbineDriven = p4;
      } else {
        pressureRatio = 1;
        turbineDriven = p4;
      }
      pressureRatio = clamp(pressureRatio, 1, 8);
      const targetExhaust = Math.min(turbineDriven + primaryDrop, P_ATM * 10);
      const lastExhaust = pExhaust;
      pExhaust = turbo ? pExhaust * (targetExhaust / pExhaust) ** relax : targetExhaust;

      // A small intake opening chokes the flow and the piston pulls against it, as against a closed butterfly.
      // It only pulls while the valve is open: after an early close the trapped charge expands and returns its work.
      const openShare = Math.min(1, (cam.events.intakeClose - cam.events.intakeOpen) / (this.baseCam.events.intakeClose - this.baseCam.events.intakeOpen));
      const valveThrottling = cam.throttling ? (pIm * Math.max(0, 1 - choked(z) / choked(this.machIndex(rpm, sound, this.baseCam))) * openShare) / 1e5 : 0;
      const pumpingActive = (pExhaust - pIm) / 1e5 + valveThrottling;
      const pmepBar = valvesShut ? active * pumpingActive + (1 - active) * GAS_SPRING_BAR : pumpingActive;
      state = { airKgs, fuelKgs, pIm, tIm, airK: cooled, ve, z, pmepBar, imepBar, peakBar, retard, severity, releasedW, coolantW, pipeBackBar: pipeDrop / 1e5, runnerMach: this.runnerMach(rpm, sound), residual };
      if (turbo && pass > 3 && Math.abs(pressureRatio - lastRatio) < 2e-4 && Math.abs(pExhaust - lastExhaust) / lastExhaust < 2e-4) break;
    }

    const { airKgs, fuelKgs, pIm, ve, z, pmepBar, imepBar, peakBar, retard, severity, releasedW, coolantW } = state;
    const frictionBar = this.frictionBar(sp, peakBar);
    const accessories = 0.08 + (compressorKw * 1000) / Math.max(this.vdM3 * cycles, 1e-9) / 1e5;
    const bmepBar = imepBar - pmepBar - frictionBar - accessories;
    const torqueNm = (bmepBar * 1e5 * this.vdM3) / (4 * Math.PI);
    const powerW = torqueNm * ((rpm * Math.PI) / 30);
    const powerKw = powerW / 1000;
    const fuelEnergy = Math.max(fuelKgs * fuel.lhv * 1e6, 1);
    const swept = this.vdM3 * cycles * 1e5;
    const coolant = coolantW / fuelEnergy;
    const friction = Math.max(0, ((frictionBar + accessories) * swept) / fuelEnergy);
    const pumping = Math.max(0, (pmepBar * swept) / fuelEnergy);
    const brake = Math.max(0, powerW / fuelEnergy);
    const unburned = Math.max(0, 1 - releasedW / fuelEnergy);
    const exhaustShare = Math.max(0, 1 - brake - friction - pumping - coolant - unburned);
    // Where the engine can't even turn itself the losses exceed the fuel's energy: show them as proportions.
    const total = brake + friction + pumping + coolant + unburned + exhaustShare || 1;
    const bsfc = powerKw > 0.05 ? (fuelKgs * 3600 * 1000) / powerKw : Infinity;

    return {
      rpm,
      torqueNm: torqueNm as CrankNm,
      powerKw: powerKw as Kilowatts,
      powerHp: (powerKw * HP_PER_KW) as MetricHp,
      bmepBar: bmepBar as BarDifference,
      fillRatio: (airKgs / (this.vdM3 * cycles)) / (P_ATM / (R_AIR * T_ATM)),
      volumetricEfficiency: ve,
      boostBar: ((pIm - P_ATM) / 1e5) as BarGauge,
      chargeAirK: state.airK as KelvinAbsolute,
      backpressureBar: ((pExhaust - P_ATM) / 1e5) as BarGauge,
      pipeBackBar: state.pipeBackBar as BarDifference,
      runnerMach: state.runnerMach,
      bsfc: bsfc as GramsPerKwh,
      fuelLh: ((fuelKgs * 3600) / fuel.density) as LitresPerHour,
      fuelKgs: fuelKgs as KgPerS,
      egtC: (t3 - 273) as Celsius,
      pistonSpeed: sp as MetresPerS,
      peakPressureBar: peakBar as BarAbsolute,
      knockRetard: retard as CrankDegrees,
      knockSeverity: severity,
      residual: state.residual,
      pumpingBar: pmepBar as BarDifference,
      intakeShift: 0 as CrankDegrees,
      exhaustShift: 0 as CrankDegrees,
      highCam: true,
      machIndex: z,
      energy: { brake: brake / total, friction: friction / total, pumping: pumping / total, coolant: coolant / total, exhaust: exhaustShare / total, unburned: unburned / total },
    };
  }
}

/** Smallest piston-to-valve distance through the overlap, mm. @source engines/valve-gap */
export function valveClearance(d: Design, events: Pick<ValveEvents, 'exhaustOpen' | 'exhaustClose' | 'intakeOpen' | 'intakeClose'>): Millimetres {
  if (isRotary(d)) return Infinity as Millimetres;
  const r = d.stroke / 2;
  const l = d.rodLength;
  const headroom = (d.stroke / (d.compression - 1)) * 0.65 + 0.8;
  const depth = (phi: number): number => {
    const g = phi * RAD_PER_DEG;
    const s = r * Math.sin(g);
    return r + l - (r * Math.cos(g) + Math.sqrt(l * l - s * s));
  };
  let least = Infinity;
  for (let phi = 250; phi <= 470; phi += 1) {
    const inLift = liftWindow(phi as CrankDegrees, events.intakeOpen, events.intakeClose) * d.lift;
    const exLift = liftWindow(phi as CrankDegrees, events.exhaustOpen, events.exhaustClose) * d.lift;
    least = Math.min(least, headroom + depth(phi) - Math.max(inLift, exLift));
  }
  return least as Millimetres;
}

/** @source engines/engine-mass */
function estimateMass(d: Design): number {
  const litres = displacementL(d) * (isRotary(d) ? 2 : 1);
  const material = d.blockMaterial === 'aluminium' ? 0.72 : 1;
  const banks = ['vee', 'flatvee', 'boxer', 'w'].includes(d.layout) ? 2 : 1;
  const base = 78 * litres ** 0.62 * material * (1 + 0.012 * d.cylinders) * (isRotary(d) ? 0.45 : 1);
  const heads = isRotary(d) ? 0 : banks * (d.valvetrain === 'dohc' ? 11 : 7) * (d.bore / 86) ** 1.3 * (d.cylinders / banks / 4) ** 0.7;
  const diesel = FUELS[d.fuel].diesel ? 1.25 : 1;
  const charger = turboCount(d) * 14 + (d.charger === 'roots' ? 22 : d.charger === 'centrifugal' ? 14 : 0) + (d.charger !== 'none' && d.intercooler > 0 ? 6 + d.intercooler * 8 : 0);
  return (base + heads) * diesel + charger + d.flywheelKg + d.balanceShafts * 5 + sumpMassKg(d);
}

/** @source engines/inertia */
function rotatingInertia(d: Design, reciprocating: number): number {
  const flyR = 0.13 * (d.flywheelKg / 9) ** (1 / 3);
  const fly = 0.5 * d.flywheelKg * flyR * flyR;
  if (isRotary(d)) {
    const rotor = 0.5 * rotorMass(d) * d.cylinders * ((d.rotorE / 1000) ** 2 + 0.002);
    return fly + 0.012 + rotor;
  }
  const r = d.stroke / 2000;
  const crank = 0.0065 * displacementL(d) * (d.stroke / 86);
  return fly + crank + (d.cylinders * reciprocating * r * r) / 2;
}

/** @source engines/roughness */
function firingRoughness(d: Design, intervals: number[]): number {
  const mean = intervals.reduce((a, b) => a + b, 0) / intervals.length;
  const spread = Math.sqrt(intervals.reduce((a, v) => a + (v - mean) ** 2, 0) / intervals.length) / mean;
  // Idle runs at park on the low cam, which is what lets a wild top-end cam idle smoothly.
  const events = parkCam(d).events;
  return clamp(0.12 + spread * 0.75 + 1.2 / (d.cylinders + 1) ** 1.2 + Math.max(0, events.overlap - 25) / 90, 0.08, 1);
}

/** Phases at the schedule nodes, crank degrees later than park, and what they give. */
interface NodeChoice {
  intake: CrankDegrees;
  exhaust: CrankDegrees;
  share: number;
  point: RpmPoint;
}

const spread = (from: number, to: number, count: number): number[] => (from === to ? [from] : Array.from({ length: count }, (_, i) => from + ((to - from) * i) / (count - 1)));

/** Speeds the engine computer's full-load schedule is set at, as shares of the rev limit. @source engines/schedule-search */
const NODES = [0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1.05];

/** MultiAir closes early at full load on the low end, which stops the piston pushing the charge back. @source engines/multiair-close */
const MULTIAIR_SHARES = [1, 0.837, 0.674];

/**
 * The engine computer's best choice at one speed and one load, found by coordinate descent: intake phase
 * first, then exhaust, then how early MultiAir closes. Park is always among the candidates, so the
 * mechanisms never make a node worse than the plain cam.
 * @source engines/schedule-search
 */
function bestChoice(d: Design, score: (choice: CamChoice) => RpmPoint | null, better: (a: RpmPoint, b: RpmPoint) => boolean, high: boolean, warm: { exhaust: number }): NodeChoice | null {
  const lim = shiftLimits(d);
  const coupled = d.camPhaser === 'coupled';
  const intakes = spread(lim.intake[0], lim.intake[1], 5);
  const exhausts = d.camPhaser === 'dual' ? spread(lim.exhaust[0], lim.exhaust[1], 4) : [0];
  const shares = d.liftControl === 'multiair' ? MULTIAIR_SHARES : [1];
  let best: NodeChoice | null = null;
  const tried = new Map<string, RpmPoint | null>();
  const tryOne = (intake: number, exhaust: number, share: number): void => {
    const key = `${intake}/${exhaust}/${share}`;
    if (tried.has(key)) return;
    const point = score({ intakeShift: intake as CrankDegrees, exhaustShift: (coupled ? intake : exhaust) as CrankDegrees, high, liftShare: share });
    tried.set(key, point);
    if (point && (!best || better(point, best.point))) best = { intake: intake as CrankDegrees, exhaust: (coupled ? intake : exhaust) as CrankDegrees, share, point };
  };
  tryOne(0, 0, 1);
  // The middle of the travel is where the plain cam would sit, so it is always tried as well.
  if (d.camPhaser !== 'none') tryOne((lim.intake[0] + lim.intake[1]) / 2, (lim.exhaust[0] + lim.exhaust[1]) / 2, 1);
  const startExhaust = exhausts.includes(warm.exhaust) ? warm.exhaust : 0;
  for (const i of intakes) tryOne(i, startExhaust, 1);
  const afterIntake = best as NodeChoice | null;
  if (exhausts.length > 1 && afterIntake) for (const e of exhausts) tryOne(afterIntake.intake, e, 1);
  const afterExhaust = best as NodeChoice | null;
  if (shares.length > 1 && afterExhaust) for (const sh of shares) tryOne(afterExhaust.intake, afterExhaust.exhaust, sh);
  return best;
}

/**
 * Solves for the setting that makes the target power, by regula falsi: power is close to linear in the
 * butterfly, the lift share and the mixture, so a few steps do what bisection needed 26 for.
 * @source engines/numerics
 */
function solvePower(at: (x: number) => RpmPoint, lo: number, hi: number, target: number, rising: boolean, seed?: number): RpmPoint | null {
  const f = (p: RpmPoint): number => (p.powerKw - target) * (rising ? 1 : -1);
  let a = lo;
  let b = hi;
  let pb = at(b);
  // The end with little power is `lo` where power rises and `hi` where it falls: too much there is as low as it goes,
  // and too little at the other end is an engine that cannot make the power at all.
  if (f(pb) < 0) return rising ? null : pb;
  let pa: RpmPoint;
  if (seed !== undefined && seed > lo && seed < hi) {
    const ps = at(seed);
    if (f(ps) >= 0) {
      b = seed;
      pb = ps;
    } else {
      a = seed;
    }
    pa = f(ps) >= 0 ? at(a) : ps;
  } else {
    pa = at(a);
  }
  let fa = f(pa);
  let fb = f(pb);
  if (fa >= 0) return rising ? pa : null;
  let side = 0;
  let last = pb;
  for (let i = 0; i < 14; i++) {
    const x = clamp(b - (fb * (b - a)) / (fb - fa), Math.min(a, b), Math.max(a, b));
    const p = at(x);
    last = p;
    const fx = f(p);
    if (Math.abs(p.powerKw - target) < 2e-3) return p;
    if (fx > 0) {
      b = x;
      fb = fx;
      if (side === 1) fa /= 2;
      side = 1;
    } else {
      a = x;
      fa = fx;
      if (side === -1) fb /= 2;
      side = -1;
    }
    if (Math.abs(b - a) < 1e-7) break;
  }
  return last;
}

/** Recent results by design, because the page asks for the same engine several times per change. */
const MEMO: Array<{ key: string; perf: Performance }> = [];

export function evaluate(d: Design): Performance {
  const key = JSON.stringify(d);
  const hit = MEMO.find((m) => m.key === key);
  if (hit) return hit.perf;
  const perf = compute(d);
  MEMO.unshift({ key, perf });
  MEMO.length = Math.min(MEMO.length, 4);
  return perf;
}

/** Calls of the model's single-point solver in the last evaluation, for the cost test. */
export let lastEvaluateCalls = 0;

/** @source engines/model-run */
function compute(d: Design): Performance {
  const model = new Model(d);
  const fuel = model.fuel;
  const limit = d.rpmLimit;
  const steps = 72;
  const low = Math.max(500, Math.min(800, limit * 0.15));
  const points: RpmPoint[] = [];
  const op: OperatingPoint = { throttle: 1, lambda: d.lambda, noBoost: false };
  // The dyno's part-load map needs these on the same speeds, worked out with the same operating point and cam.
  const offBoost: RpmPoint[] = [];
  const interceptNm: number[] = [];
  const variable = hasVariableValves(d) && !isRotary(d);
  const switching = variable && d.camSwitch !== 'none';
  const wot = (rpm: CrankRpm, choice: CamChoice): RpmPoint => {
    const p = model.at(rpm, { throttle: 1, lambda: d.lambda, noBoost: false, cam: camAt(d, choice) });
    p.intakeShift = choice.intakeShift ?? (0 as CrankDegrees);
    p.exhaustShift = choice.exhaustShift ?? (0 as CrankDegrees);
    p.highCam = choice.high ?? true;
    return p;
  };
  // A calibrator keeps a margin from knock: no phase may need more retard than the plain cam does there, or
  // than a modest amount, however much torque it promises.
  const torqueBetterWithin = (allowed: number) => (a: RpmPoint, b: RpmPoint): boolean => {
    const over = (p: RpmPoint): number => Math.max(0, p.knockRetard - allowed) + (p.knockSeverity > 1 ? p.knockSeverity : 0);
    const ka = over(a);
    const kb = over(b);
    if (ka !== kb) return ka < kb;
    return a.torqueNm > b.torqueNm + 1e-9;
  };

  let valvetrain: ValvetrainPerformance | null = null;
  let nodeRpm: CrankRpm[] = [];
  let active: NodeChoice[] = [];
  const lim = shiftLimits(d);
  const middle = { intakeShift: ((lim.intake[0] + lim.intake[1]) / 2) as CrankDegrees, exhaustShift: ((lim.exhaust[0] + lim.exhaust[1]) / 2) as CrankDegrees };
  if (variable) {
    nodeRpm = NODES.map((n) => (n * limit) as CrankRpm);
    const search = (high: boolean): NodeChoice[] => {
      const warm = { exhaust: 0 };
      return nodeRpm.map((rpm) => {
        const plain = wot(rpm, { ...middle, high });
        const allowed = Math.max(KNOCK_MARGIN, plain.knockRetard);
        const best = bestChoice(d, (c) => wot(rpm, c), torqueBetterWithin(allowed), high, warm)!;
        warm.exhaust = best.exhaust;
        return best;
      });
    };
    const high = search(true);
    const lowCam = switching ? search(false) : high;
    active = nodeRpm.map((rpm, i) => (switching && rpm < d.switchRpm ? lowCam[i]! : high[i]!));
    const lowTorque = lowCam.map((c) => c.point.torqueNm);
    const highTorque = high.map((c) => c.point.torqueNm);
    let crossoverRpm: CrankRpm | null = null;
    if (switching) {
      // Two cams within a fifth of a percent of each other are equal: that is the noise of the phase search.
      const diff = nodeRpm.map((_, i) => highTorque[i]! - lowTorque[i]! * 0.998);
      let k = diff.length;
      while (k > 0 && diff[k - 1]! >= 0) k--;
      if (k === 0) crossoverRpm = nodeRpm[0]!;
      else if (k < diff.length) {
        // Bisect between the two nodes, each cam at its own interpolated best phase.
        const shiftsOf = (list: NodeChoice[], rpm: CrankRpm, high: boolean): CamChoice => ({
          high,
          intakeShift: interpolateTable(nodeRpm, list.map((c) => c.intake), rpm) as CrankDegrees,
          exhaustShift: interpolateTable(nodeRpm, list.map((c) => c.exhaust), rpm) as CrankDegrees,
          liftShare: interpolateTable(nodeRpm, list.map((c) => c.share), rpm),
        });
        let a = nodeRpm[k - 1]!;
        let b = nodeRpm[k]!;
        for (let step = 0; step < 4; step++) {
          const mid = ((a + b) / 2) as CrankRpm;
          const gain = wot(mid, shiftsOf(high, mid, true)).torqueNm - 0.998 * wot(mid, shiftsOf(lowCam, mid, false)).torqueNm;
          if (gain >= 0) b = mid;
          else a = mid;
        }
        crossoverRpm = ((a + b) / 2) as CrankRpm;
      }
    }
    // Torque left on the table around the switch: the better curve minus the one in use, at the speeds between.
    let switchDeficitNm = 0;
    if (switching && crossoverRpm !== null) {
      const from = Math.min(d.switchRpm, crossoverRpm);
      const to = Math.max(d.switchRpm, crossoverRpm);
      for (let rpm = from; rpm <= to; rpm += Math.max(50, (to - from) / 20)) {
        const lowNm = interpolateTable(nodeRpm, lowTorque, rpm);
        const highNm = interpolateTable(nodeRpm, highTorque, rpm);
        const used = rpm < d.switchRpm ? lowNm : highNm;
        switchDeficitNm = Math.max(switchDeficitNm, Math.max(lowNm, highNm) - used);
      }
    }
    // Phasers only move the cam: a valve comes closest at one of the corners of their travel. The crown gets
    // reliefs just deep enough to keep a working gap there, as long as the crown can carry them.
    const reference = valveClearance(d, model.events);
    const worst = Math.min(...phaserCorners(d).map((c) => valveClearance(d, c.events)));
    const reliefMm = clamp(Math.min(reference, RELIEF_GAP) - worst, 0, reliefLimit(d));
    valvetrain = {
      nodeRpm: nodeRpm,
      wotIntake: active.map((c) => c.intake),
      wotExhaust: active.map((c) => c.exhaust),
      lowTorque,
      highTorque,
      highGain: nodeRpm.map((_, i) => high[i]!.point.fillRatio / Math.max(lowCam[i]!.point.fillRatio, 1e-6)),
      crossoverRpm: crossoverRpm,
      switchDeficitNm: switchDeficitNm as CrankNm,
      reliefMm: reliefMm as Millimetres,
    };
  }

  for (let i = 0; i <= steps; i++) {
    const rpm = (low + ((limit - low) * i) / steps) as CrankRpm;
    if (!variable) {
      points.push(model.at(rpm, op));
      // Every fourth speed is enough for a curve this smooth, and keeps the model quick under a slider.
      if (isTurbo(d) && i % 4 === 0) offBoost.push(model.at(rpm, { ...op, noBoost: true }));
      interceptNm.push(model.motoringBar(rpm) * model.nmPerBar);
      continue;
    }
    const high = !switching || rpm >= d.switchRpm;
    const shares = active.map((c) => c.share);
    const choice = {
      high,
      intakeShift: interpolateTable(nodeRpm, active.map((c) => c.intake), rpm) as CrankDegrees,
      exhaustShift: interpolateTable(nodeRpm, active.map((c) => c.exhaust), rpm) as CrankDegrees,
      liftShare: interpolateTable(nodeRpm, shares, rpm),
    };
    let used: CamChoice = choice;
    let point = wot(rpm, choice);
    // Between the schedule speeds, and below the first, the phase is interpolated, and where the boost builds
    // it may knock more than any node allowed. The computer then backs the cams toward the middle of the travel.
    if (point.knockRetard > KNOCK_MARGIN && d.camPhaser !== 'none') {
      const plainChoice = { ...middle, high };
      const plain = wot(rpm, plainChoice);
      const allowed = Math.max(KNOCK_MARGIN, plain.knockRetard);
      if (point.knockRetard > allowed) {
        const halfChoice = {
          high,
          intakeShift: ((choice.intakeShift + middle.intakeShift) / 2) as CrankDegrees,
          exhaustShift: ((choice.exhaustShift + middle.exhaustShift) / 2) as CrankDegrees,
          liftShare: (choice.liftShare + 1) / 2,
        };
        const half = wot(rpm, halfChoice);
        const halfFits = half.knockRetard <= allowed;
        point = halfFits ? half : plain;
        used = halfFits ? halfChoice : plainChoice;
      }
    }
    points.push(point);
    // Off boost on the same cam as the full-load point, so the dyno's part-load map sees the same schedule.
    if (isTurbo(d) && i % 4 === 0) offBoost.push(model.at(rpm, { ...op, noBoost: true, cam: camAt(d, used) }));
    interceptNm.push(model.motoringBar(rpm) * model.nmPerBar);
  }
  const peakPower = points.reduce((a, b) => (b.powerKw > a.powerKw ? b : a), points[0]!);
  const peakTorque = points.reduce((a, b) => (b.torqueNm > a.torqueNm ? b : a), points[0]!);
  const bestBsfc = points.reduce((a, b) => (b.bsfc < a.bsfc ? b : a), points[0]!);

  const cruise = cruiseState(d, model, limit);

  const reciprocatingKg = isRotary(d) ? (0 as Kilograms) : reciprocatingMass(d);
  const inertia = rotatingInertia(d, reciprocatingKg);
  const events = model.baseCam.events;
  const overlapIdle = Math.max(0, parkCam(d).events.overlap - 20) * 7;
  const lightFlywheel = Math.max(0, 7 - d.flywheelKg) * 12;
  const idleRpm = d.factory?.idleRpm ?? Math.round(clamp(560 + 1000 / d.cylinders ** 0.9 + overlapIdle + lightFlywheel, 500, Math.min(2200, limit * 0.4)) / 10) * 10;

  // Free-revving ceiling: past this point the engine has no torque left to accelerate.
  let topRpm = limit;
  for (const p of points) {
    if (p.rpm > peakTorque.rpm && p.torqueNm <= Math.max(1, peakTorque.torqueNm * 0.02)) {
      topRpm = Math.max(p.rpm, idleRpm + 200) as CrankRpm;
      break;
    }
  }
  const usefulPeak = Math.max(peakTorque.torqueNm, 1);
  const redlineRpm = d.factory ? limit : Math.max(topRpm, idleRpm + 300);
  const torqueTable: number[] = [];
  const tableSize = 25;
  for (let i = 0; i < tableSize; i++) {
    const n = (i / (tableSize - 1)) * 1.2;
    const rpm = n * redlineRpm;
    const p = points.reduce((a, b) => (Math.abs(b.rpm - rpm) < Math.abs(a.rpm - rpm) ? b : a), points[0]!);
    torqueTable.push(clamp(p.torqueNm / usefulPeak, -0.3, 1));
  }

  // Time to climb from idle: rotating inertia over torque, plus what a real throttle and manifold add.
  let climb = 0;
  for (const p of points) {
    if (p.rpm < idleRpm || p.rpm > topRpm) continue;
    const stepW = (((limit - low) / steps) * Math.PI) / 30;
    climb += (inertia * stepW) / Math.max(p.torqueNm, usefulPeak * 0.08);
  }
  const revTimeS = d.factory?.revTimeS ?? clamp(climb * 4 + 0.15, 0.25, 8);

  const failure = failureRpm(d);
  const stress = isRotary(d) ? 0 : rodStressAt(d, limit);
  const coldCompressionK = 263 * d.compression ** 0.33;
  const noCompressionIgnition = fuel.diesel && coldCompressionK < COLD_IGNITION_K;
  const catches = !noCompressionIgnition && peakTorque.torqueNm > 0;

  const firing = isRotary(d) ? { order: [], intervals: [] as CrankDegrees[] } : firingFromCrank(d, d.throws);
  const count = turboCount(d) || 1;
  lastEvaluateCalls = model.calls;
  return {
    points,
    offBoost,
    motoring: { interceptNm: interceptNm as CrankNm[], atmosphereNm: ((P_ATM / 1e5) * model.nmPerBar) as CrankNm },
    peakPower,
    peakTorque,
    bestBsfc,
    displacementL: displacementL(d),
    cruise,
    massKg: (estimateMass(d) + mechanismMassKg(d)) as Kilograms,
    reciprocatingKg,
    inertia: inertia as KilogramSquareMetres,
    idleRpm: idleRpm as CrankRpm,
    topRpm,
    redlineRpm: redlineRpm as CrankRpm,
    revTimeS: revTimeS as Seconds,
    floatRpm: floatRpm(d) as CrankRpm,
    failureRpm: failure as CrankRpm,
    rodFailureRpm: rodFailureRpm(d) as CrankRpm,
    pistonAccel: (isRotary(d) ? 0 : pistonAccelAt(d, limit)) as MetresPerS2,
    rodStressMpa: stress as Megapascals,
    valveClearance: (valvetrain ? Math.min(...phaserCorners(d).map((c) => valveClearance(d, c.events))) + valvetrain.reliefMm : valveClearance(d, events)) as Millimetres,
    intakeTuneRpm: model.intakeTune,
    exhaustTuneRpm: model.exhaustTune,
    events,
    roughness: d.factory?.rough ?? (firing.intervals.length ? firingRoughness(d, firing.intervals) : 0.6),
    torqueTable,
    coldCompressionK: coldCompressionK as KelvinAbsolute,
    catches,
    boostLagS: (isTurbo(d) ? clamp(0.35 + (d.turboSizeHp / 500) * (count === 1 ? 1.2 : 0.8), 0.3, 3.5) : 0.05) as Seconds,
    firingIntervals: firing.intervals,
    firingOrder: firing.order,
    valvetrain,
    effectiveCompression: effectiveCompression(d, model.events),
  };
}

const interpolateTable = (xs: number[], ys: number[], x: number): number => {
  if (x <= xs[0]!) return ys[0]!;
  for (let i = 1; i < xs.length; i++) {
    if (x <= xs[i]!) return ys[i - 1]! + ((ys[i]! - ys[i - 1]!) * (x - xs[i - 1]!)) / (xs[i]! - xs[i - 1]!);
  }
  return ys[ys.length - 1]!;
};

/** Lowest speed from 2500 rpm up at which the engine makes the cruise power with something in hand, or the one tried that makes the most. @source engines/cruise */
function cruiseSpeed(model: Model, limit: number): number {
  let rpm = Math.min(2500, limit * 0.7);
  const top = Math.max(rpm, limit * 0.8);
  const op: OperatingPoint = { throttle: 1, lambda: model.fuel.diesel ? 1.3 : 1, noBoost: false };
  let best = rpm;
  let most = -Infinity;
  for (;;) {
    const { powerKw } = model.at(rpm as CrankRpm, op);
    if (powerKw >= 1.15 * CRUISE_KW) return rpm;
    // A strangled engine is past its peak long before the top, and the top gear of its car would not take it there.
    if (powerKw > most) [best, most] = [rpm, powerKw];
    if (rpm >= top) return best;
    rpm = Math.min(top, rpm * 1.15);
  }
}

/**
 * Cruise at 100 km/h. A top gear is made for the engine, so one too small for the power at 2500 rpm turns faster, as a
 * small car's or a motorcycle's does. The computer picks phases, cylinders and lift for the least fuel.
 * @source engines/cruise
 */
function cruiseState(d: Design, model: Model, limit: number): CruiseState {
  const fuel = model.fuel;
  const targetKw = CRUISE_KW;
  const cruiseRpm = cruiseSpeed(model, limit);
  const variable = hasVariableValves(d) && !isRotary(d);
  const high = d.camSwitch === 'none' || cruiseRpm >= d.switchRpm;
  // The valve sets the load and the butterfly stays almost open: a little vacuum is kept for crankcase ventilation.
  const liftControlled = d.liftControl !== 'cam' && !fuel.diesel;
  // Off boost if it can manage that, and with the turbo's help if it needs it.
  let noBoost = true;
  const pointAt = (choice: CamChoice, active: number) => (x: number): RpmPoint => {
    const cam = variable ? camAt(d, liftControlled ? { ...choice, high, liftShare: x } : { ...choice, high }) : undefined;
    const op = fuel.diesel ? { throttle: 1, lambda: x, noBoost, cam, active } : { throttle: liftControlled ? 0.95 : x, lambda: 1, noBoost, cam, active };
    const p = model.at(cruiseRpm as CrankRpm, op);
    p.intakeShift = choice.intakeShift ?? (0 as CrankDegrees);
    p.exhaustShift = choice.exhaustShift ?? (0 as CrankDegrees);
    p.highCam = high;
    return p;
  };
  const lo = fuel.diesel ? 1.2 : liftControlled ? 0.005 : 0.08;
  const hi = fuel.diesel ? 9 : 1;
  const solve = (choice: CamChoice, active: number, seed?: number): { point: RpmPoint; x: number } | null => {
    const at = pointAt(choice, active);
    const settings = new Map<RpmPoint, number>();
    const track = (v: number): RpmPoint => {
      const p = at(v);
      settings.set(p, v);
      return p;
    };
    const point = solvePower(track, lo, hi, targetKw, !fuel.diesel, seed);
    return point ? { point, x: settings.get(point)! } : null;
  };

  let found = solve({}, 1);
  if (!found && d.charger !== 'none') {
    noBoost = false;
    found = solve({}, 1);
  }
  const reachable = found !== null;
  let best = { choice: {} as CamChoice, active: 1, point: found ? found.point : pointAt({}, 1)(fuel.diesel ? lo : hi), x: found?.x ?? hi };
  const bsfcBetter = (a: RpmPoint, b: RpmPoint): boolean => a.bsfc < b.bsfc - 1e-9;
  if (reachable && variable && d.camPhaser !== 'none') {
    let seed = best.x;
    // The setting each solved point needs, so the chosen one keeps its own and not the last one tried.
    const settings = new Map<RpmPoint, number>();
    const choice = bestChoice(
      d,
      (c) => {
        const r = solve(c, 1, seed);
        if (!r) return null;
        seed = r.x;
        settings.set(r.point, r.x);
        return r.point;
      },
      bsfcBetter,
      high,
      { exhaust: 0 },
    );
    if (choice && bsfcBetter(choice.point, best.point)) best = { choice: { intakeShift: choice.intake, exhaustShift: choice.exhaust }, active: 1, point: choice.point, x: settings.get(choice.point)! };
  }
  // Outside a documented window the cylinders stay on.
  const restsHere = !d.deactivateRpm || (cruiseRpm >= d.deactivateRpm[0] && cruiseRpm <= d.deactivateRpm[1]);
  if (reachable && variable && d.deactivation !== 'none' && restsHere) {
    const half = 0.5;
    // Half the cylinders have to make it without opening the butterfly wide: otherwise all of them stay on.
    const room = pointAt(best.choice, half)(fuel.diesel ? lo : liftControlled ? 0.9 : 0.9);
    if (room.powerKw >= targetKw) {
      const r = solve(best.choice, half, fuel.diesel ? undefined : Math.min(0.9, best.x * 1.6));
      if (r && bsfcBetter(r.point, best.point)) best = { choice: best.choice, active: half, point: r.point, x: r.x };
    }
  }
  const p = best.point;
  const cam = variable ? camAt(d, liftControlled ? { ...best.choice, high, liftShare: best.x } : { ...best.choice, high }) : model.baseCam;
  return {
    rpm: cruiseRpm as CrankRpm,
    fuelLh: p.fuelLh,
    bsfc: p.bsfc,
    efficiency: Number.isFinite(p.bsfc) ? brakeEfficiency(p.bsfc, fuel.lhv) : 0,
    reachable,
    intakeShift: best.choice.intakeShift ?? (0 as CrankDegrees),
    exhaustShift: best.choice.exhaustShift ?? (0 as CrankDegrees),
    activeCylinders: Math.round(d.cylinders * best.active),
    liftMm: cam.intakeLift,
    pumpingBar: p.pumpingBar,
    residual: p.residual,
  };
}

export { rodFailStress, rodStressAt };
