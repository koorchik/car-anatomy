// When each chamber gets its fuel and its spark, in crank degrees of its own cycle (phi = 0 at firing TDC), and which
// of those events the crank passed since the last frame. Formulas and their status: docs/engine-systems-model.md.

import { mod, type Engine } from '../engine/kinematics.ts';
import type { ValveTiming } from '../engine/spec.ts';
import { hasPetrolRail, hasPortInjectors, isDieselSystem, type SystemsSpec } from '../engine/systems-spec.ts';
import { interpolate } from '../engine/valve-control.ts';
import { airParams, airStep, newAirState } from './air.ts';

/** Injector dead time, s: it opens late by about this much (port injection). @source lubrication/port-injection */
const DEAD_TIME = 0.0006;
/** Port injectors are sized for 80 % of the cycle at the limiter, direct ones for 160 crank degrees. @source lubrication/port-injection */
const PORT_DUTY = 0.8;
/** @source lubrication/direct-injection */
const DIRECT_SPAN = 160;
/** Port injection ends this far before the intake valve opens. @source lubrication/port-injection */
const PORT_END_BEFORE_IVO = 20;
/** Direct injection starts this share of a stroke into the intake: 60 degrees after the gas-exchange TDC of a piston engine. @source lubrication/direct-injection */
const DIRECT_AFTER_TDC = 1 / 12;
/** Rail pressure of a petrol direct injection at full load where no source gives its own, bar: Audi's EA888. @source lubrication/petrol-rail */
export const RAIL_MAX_BAR = 200;
/** @source lubrication/petrol-rail */
const RAIL_IDLE_BAR = 50;
/**
 * Degrees a bar of boost takes off the typical map, and how many of them are the denser charge burning faster (estimate:
 * the slope the map has for load at speed). The rest is that map's guess at knock, which gives way where the model
 * has computed the knock of this very engine.
 * @source lubrication/spark-map
 */
const BOOST_RETARD = 12;
/** @source lubrication/spark-map */
const BOOST_BURN = 5;
/** Load below which the charge is too thin to knock at the speeds the full-throttle retard was computed for (estimate). @source lubrication/spark-map */
const KNOCK_FREE_LOAD = 0.5;
/** The trailing plug of a rotary fires this much after the leading one (estimate). @source lubrication/rotary-plugs */
export const TRAILING_LAG = 12;

export interface FuelState {
  /** Spark advance, crank degrees before TDC. On a rotary, the leading plug's. */
  advance: number;
  trailingAdvance: number;
  /**
   * Windows in cycle degrees from firing TDC, zero length when unused. Each belongs to a piece of hardware, so the
   * layer lights the injector that really sprays. inject: the port injectors, or the injector in the chamber where
   * there are none. pilot: a diesel's pilot shot, or the direct injectors of a dual system. second: the cold
   * catalyst-heating shot of a direct injector, in whichever slot that injector has.
   */
  injectStart: number;
  injectEnd: number;
  pilotStart: number;
  pilotEnd: number;
  secondStart: number;
  secondEnd: number;
  /** Share of fuel through the port injectors on a dual system. */
  portShare: number;
  pulseMs: number;
  /** Rail or line pressure, bar; null where no source gives one. */
  railBar: number | null;
  /** A carburettor's or a continuous injection's delivery, 0..1 of the most it gives. */
  continuous: number;
  glow: boolean;
  /** High-pressure pump plunger lift, 0..1. */
  plunger: number;
  /** Per chamber (engine.cylinders order): the injector of its inject slot (or of its pilot slot) sprays this frame, 0 or 1. */
  injecting: Float32Array;
  piloting: Float32Array;
  /** Per plug slot: fired this frame. Piston: one slot per cylinder. Rotary: leading and trailing per rotor. */
  sparks: Float32Array;
}

export interface FuelInput {
  /** Wrapped crank angle on screen, and the unwrapped advance since the last frame. */
  theta: number;
  advance: number;
  rpm: number;
  load: number;
  pressureRatio: number;
  fuelGs: number;
  fuelCut: boolean;
  running: boolean;
  cranking: boolean;
  engineC: number;
  /** Model seconds since the engine caught. */
  sinceStart: number;
  timing?: ValveTiming;
  active?: ArrayLike<boolean>;
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** Spark advance at a speed, load and boost: about 12 at idle, 36 cruising at 4000, 31 at full throttle, less with boost. @source lubrication/spark-map */
export function sparkAdvance(rpm: number, idleRpm: number, load: number, pressureRatio: number, offset: number, perBar = BOOST_RETARD): number {
  const r = clamp((rpm - idleRpm) / Math.max(4000 - idleRpm, 1), 0, 1);
  return clamp(12 + 24 * r - 10 * load * (1 - 0.5 * r) - perBar * (pressureRatio - 1) + offset, -5, 45);
}

/** Main diesel injection, degrees before TDC: from about TDC with no load to 11 before it at full load (estimate). @source lubrication/diesel-injection */
export const dieselStart = (load: number, rpm: number, redline: number): number => -1 + 12 * load * (0.7 + 0.3 * rpm / redline);

/** @source lubrication/petrol-pump-lobes */
export class FuelModel {
  readonly engine: Engine;
  readonly systems: SystemsSpec;
  readonly state: FuelState;
  private readonly plugSlots: number;
  /** Fuel per chamber per cycle at the limiter on full throttle, g. */
  private readonly maxPerCycle: number;
  private readonly lobes: number;

  constructor(engine: Engine, systems: SystemsSpec) {
    this.engine = engine;
    this.systems = systems;
    const chambers = engine.cylinders.length;
    this.plugSlots = engine.isRotary ? engine.banks.length * 2 : chambers;
    this.state = {
      advance: 12,
      trailingAdvance: 0,
      injectStart: 0,
      injectEnd: 0,
      pilotStart: 0,
      pilotEnd: 0,
      secondStart: 0,
      secondEnd: 0,
      portShare: 1,
      pulseMs: 0,
      railBar: null,
      continuous: 0,
      glow: false,
      plunger: 0,
      injecting: new Float32Array(chambers),
      piloting: new Float32Array(chambers),
      sparks: new Float32Array(this.plugSlots),
    };
    const peak = newAirState();
    airStep(airParams(engine, systems), { rpm: engine.spec.redlineRpm, load: 1, boost: 1, fuelCut: false }, peak);
    this.maxPerCycle = this.perCycle(peak.fuelGs, engine.spec.redlineRpm);
    // A direct-injection pump has a lobe per cylinder it feeds, two or four on the cam (VW), so one stroke per injection;
    // past four cylinders half as many. A cam has whole lobes: Audi's five has three for its one pump, each bank of its
    // V10 two.
    const ownPumps = engine.banks.length === 2 && engine.spec.valvetrain !== 'ohv';
    const perPump = ownPumps ? chambers / 2 : chambers;
    this.lobes = perPump <= 4 ? perPump : ownPumps ? Math.floor(perPump / 2) : Math.ceil(perPump / 2);
  }

  /** Grams per chamber per cycle at this fuel flow. */
  private perCycle(fuelGs: number, rpm: number): number {
    const cycles = (Math.max(rpm, 1) / 60) * (360 / this.engine.cycle) * this.engine.cylinders.length;
    return fuelGs / cycles;
  }

  /** Works out the windows for this moment, then which events the crank passed. Allocates nothing. @source lubrication/continuous-injection, lubrication/port-injection, lubrication/direct-injection, lubrication/dual-injection, lubrication/cold-second-shot, lubrication/petrol-rail, lubrication/diesel-injection, lubrication/glow-plugs, lubrication/rotary-plugs */
  step(input: FuelInput): FuelState {
    const e = this.engine;
    const s = this.systems;
    const st = this.state;
    const spec = e.spec;
    const cycle = e.cycle;
    const rpm = Math.max(input.rpm, 1);
    // The starter's turns inject and spark too: that is how the engine catches. EngineSim cuts only its sound then.
    const fuelling = (input.running && !input.fuelCut) || input.cranking;
    const system = s.fuelSystem;
    const diesel = isDieselSystem(system);
    const timing = input.timing ?? e.timing;

    // The designer's model knows how far knock holds this engine's ignition back; the typical map does not.
    const retard = s.breathing ? interpolate(s.breathing.rpm, s.breathing.retard, rpm) * clamp((input.load - KNOCK_FREE_LOAD) / (1 - KNOCK_FREE_LOAD), 0, 1) : 0;
    st.advance = diesel ? 0 : sparkAdvance(rpm, spec.idleRpm, input.load, input.pressureRatio, s.ignitionOffset - retard, s.breathing ? BOOST_BURN : BOOST_RETARD);
    if (e.isRotary) {
      // A rotary lights late: the leading plug fires near TDC at idle, the trailing one after it.
      st.advance -= 15;
      st.trailingAdvance = st.advance - TRAILING_LAG;
    } else {
      st.trailingAdvance = st.advance;
    }

    const mass = fuelling ? this.perCycle(input.fuelGs, rpm) : 0;
    const share = mass / Math.max(this.maxPerCycle, 1e-9);
    const degPerSecond = rpm * 6;
    st.injectStart = st.injectEnd = st.pilotStart = st.pilotEnd = st.secondStart = st.secondEnd = 0;
    st.pulseMs = 0;
    st.continuous = 0;
    st.railBar = null;
    st.portShare = system === 'dual' ? clamp((0.7 - input.load) / 0.4, 0, 1) : hasPortInjectors(system) ? 1 : 0;
    // Intake opens at this cycle angle; a rotary's port opens with the intake phase.
    const intakeOpen = e.isRotary ? cycle * 0.5 : timing.intakeOpen;
    const intakeClose = e.isRotary ? cycle * 0.75 : timing.intakeClose;
    if (system === 'carburettor' || system === 'mechanical') {
      st.continuous = fuelling ? clamp(share, 0.05, 1) : 0;
      st.railBar = system === 'mechanical' ? 5 : null;
    } else if (system === 'port' || system === 'mechanical-timed' || system === 'dual' || system === 'direct' || system === 'mechanical-direct') {
      if (fuelling) {
        const tCycleRed = (60 / spec.redlineRpm) * (cycle / 360);
        const portRate = this.maxPerCycle / (PORT_DUTY * tCycleRed);
        const directRate = this.maxPerCycle / (DIRECT_SPAN / (spec.redlineRpm * 6));
        if (st.portShare > 0) {
          const pw = (mass * st.portShare) / portRate + DEAD_TIME;
          st.pulseMs = pw * 1000;
          st.injectEnd = mod(intakeOpen - PORT_END_BEFORE_IVO, cycle);
          st.injectStart = mod(st.injectEnd - pw * degPerSecond, cycle);
        }
        if (st.portShare < 1) {
          const pw = (mass * (1 - st.portShare)) / directRate + DEAD_TIME / 2;
          // A dual system's direct injectors have the pilot slots, so the port injectors keep the inject ones.
          const start = cycle * (0.5 + DIRECT_AFTER_TDC);
          const end = Math.min(start + pw * degPerSecond, intakeClose);
          if (system === 'dual') {
            st.pilotStart = start;
            st.pilotEnd = end;
          } else {
            st.injectStart = start;
            st.injectEnd = end;
          }
          if (st.portShare === 0) {
            st.pulseMs = pw * 1000;
            // A cold engine splits off a second shot before compression TDC to heat the catalyst (VW).
            if (system !== 'mechanical-direct' && input.engineC < 40) {
              const second = 0.15 * pw * degPerSecond;
              st.secondEnd = cycle - 20;
              st.secondStart = st.secondEnd - Math.max(second, 2);
            }
          }
        }
      }
      // A plunger pump's lines hold pressure only while its plunger pushes, so there is no rail to read.
      const railMax = s.railMaxBar ?? RAIL_MAX_BAR;
      st.railBar = hasPetrolRail(system) ? Math.min(railMax, RAIL_IDLE_BAR + (railMax - RAIL_IDLE_BAR) * Math.max(input.load, rpm / spec.redlineRpm)) : system === 'port' ? 3.5 : null;
    } else if (fuelling) {
      const soi = dieselStart(input.load, rpm, spec.redlineRpm);
      const span = 4 + 28 * input.load;
      st.injectStart = mod(cycle - soi, cycle);
      st.injectEnd = mod(st.injectStart + span, cycle);
      st.pulseMs = (span / degPerSecond) * 1000;
      if (system === 'common-rail' || system === 'unit-injector') {
        st.pilotEnd = mod(st.injectStart - 12, cycle);
        st.pilotStart = mod(st.pilotEnd - 1.5, cycle);
      }
      st.railBar = system === 'common-rail' ? 300 + 1300 * Math.max(input.load, rpm / spec.redlineRpm) : null;
    }
    st.glow = diesel && s.glowPlugs && (input.cranking || (input.running && input.engineC < 60 && input.sinceStart < 180));
    st.plunger = 0.5 - 0.5 * Math.cos((input.theta / 2) * this.lobes * (Math.PI / 180));

    this.events(input, fuelling, diesel);
    return st;
  }

  private theta = 0;
  private turned = 0;

  /** The crank passed this angle since the last frame. @source lubrication/events */
  private crossed(angle: number): boolean {
    const cycle = this.engine.cycle;
    return this.turned >= cycle || (this.turned > 0 && mod(this.theta - angle, cycle) < this.turned);
  }

  /** A window [start, end] overlaps the stretch the crank turned through, or holds the crank now. @source lubrication/events */
  private overlaps(start: number, end: number): boolean {
    const cycle = this.engine.cycle;
    const length = mod(end - start, cycle);
    if (length <= 0) return false;
    const since = mod(this.theta - start, cycle);
    return this.turned >= cycle || since <= length || (this.turned > 0 && since < this.turned);
  }

  /** @source lubrication/wasted-spark, lubrication/rotary-plugs */
  private events(input: FuelInput, fuelling: boolean, diesel: boolean): void {
    const e = this.engine;
    const st = this.state;
    this.theta = mod(input.theta, e.cycle);
    this.turned = input.advance;
    st.sparks.fill(0);
    const sparking = ((input.running && !input.fuelCut) || input.cranking) && !diesel && this.systems.sparkPlugs > 0;
    const wasted = this.systems.ignition === 'wasted-spark';
    // The direct injector fires the cold second shot: it has the pilot slots on a dual system, the inject ones otherwise.
    const secondInPilot = this.systems.fuelSystem === 'dual';
    for (let i = 0; i < e.cylinders.length; i++) {
      const c = e.cylinders[i]!;
      const on = !input.active || input.active[i] !== false;
      const fire = c.fire;
      const second = fuelling && on && this.overlaps(fire + st.secondStart, fire + st.secondEnd);
      st.injecting[i] = (fuelling && on && this.overlaps(fire + st.injectStart, fire + st.injectEnd)) || (second && !secondInPilot) ? 1 : 0;
      st.piloting[i] = (fuelling && on && this.overlaps(fire + st.pilotStart, fire + st.pilotEnd)) || (second && secondInPilot) ? 1 : 0;
      if (!sparking || !on) continue;
      if (e.isRotary) {
        if (this.crossed(fire - st.advance)) st.sparks[c.bank * 2] = 1;
        if (this.crossed(fire - st.trailingAdvance)) st.sparks[c.bank * 2 + 1] = 1;
      } else {
        if (this.crossed(fire - st.advance)) st.sparks[i] = 1;
        // A wasted spark fires the same plug again at the end of the exhaust stroke.
        if (wasted && this.crossed(fire + 360 - st.advance)) st.sparks[i] = 1;
      }
    }
    // A rotary's paired leading plugs share a coil: each also fires when its partner, half a turn away, does.
    if (e.isRotary && wasted && sparking) {
      const rotors = e.banks.length;
      if (rotors % 2 === 0) {
        for (let r = 0; r < rotors / 2; r++) {
          const partner = r + rotors / 2;
          const either = st.sparks[r * 2]! || st.sparks[partner * 2]!;
          st.sparks[r * 2] = either;
          st.sparks[partner * 2] = either;
        }
      }
    }
  }
}
