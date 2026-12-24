// What the systems layers draw: how the engine is fed, lit, cooled and oiled. Derived from the design,
// so the catalogue and the designer agree. Pure data, safe to run anywhere.

import { BarGauge, CrankDegrees, type CrankRpm, Litres, MegajoulesPerKg } from '../shared/units.ts';
import { derivedOilL } from '../systems/oil-capacity.ts';
import type { EngineSpec } from './spec.ts';

/**
 * mechanical: continuous (K-Jetronic). mechanical-timed: an engine-driven metering pump sends each port its own shot
 * (Bosch, Lucas). mechanical-direct: a diesel-like plunger pump with a line to an injector in every chamber and no rail
 * (Mercedes M196 and M950).
 */
export type FuelSystem =
  | 'carburettor' | 'mechanical' | 'mechanical-timed' | 'port' | 'direct' | 'dual' | 'mechanical-direct'
  | 'diesel-idi' | 'diesel-pump' | 'unit-injector' | 'common-rail';
/** fan: air-cooled with a blower. ram: air-cooled by the airflow of riding. */
export type Cooling = 'liquid' | 'fan' | 'ram';
export type OilCooler = 'none' | 'coolant' | 'air';
export type Ignition = 'coil-on-plug' | 'wasted-spark' | 'distributor';
/** crank: gerotor on the crank nose. chain: in the pan, chain from the crank. shaft: in the pan, driven by a cam, auxiliary or distributor shaft. */
export type OilPumpDrive = 'crank' | 'chain' | 'shaft';
/**
 * How the oil returns to the pump. wet: the factory pan with a simple baffle round its well. baffled: a track pan with
 * a trap-door box round the pickup, a windage screen and a crank scraper. integrated-dry: the oil stays in the engine's
 * own pan, but scavenge stages pull it out of the heads and the crank bays to a deaerating pickup. dry: a shallow pan,
 * scavenge stages and an external tank.
 */
export type SumpKind = 'wet' | 'baffled' | 'integrated-dry' | 'dry';
export const SUMP_KINDS: readonly SumpKind[] = ['wet', 'baffled', 'integrated-dry', 'dry'];
export type SuperchargerKind = 'roots' | 'centrifugal';

export const FUEL_SYSTEMS: readonly FuelSystem[] = ['carburettor', 'mechanical', 'mechanical-timed', 'port', 'direct', 'dual', 'mechanical-direct', 'diesel-idi', 'diesel-pump', 'unit-injector', 'common-rail'];
export const COOLINGS: readonly Cooling[] = ['liquid', 'fan', 'ram'];
export const OIL_COOLERS: readonly OilCooler[] = ['none', 'coolant', 'air'];
export const IGNITIONS: readonly Ignition[] = ['coil-on-plug', 'wasted-spark', 'distributor'];
export const OIL_PUMP_DRIVES: readonly OilPumpDrive[] = ['crank', 'chain', 'shaft'];

export const isDieselSystem = (f: FuelSystem): boolean => f.startsWith('diesel') || f === 'unit-injector' || f === 'common-rail';
export const hasPortInjectors = (f: FuelSystem): boolean => f === 'port' || f === 'dual' || f === 'mechanical' || f === 'mechanical-timed';
export const hasDirectInjectors = (f: FuelSystem): boolean => hasPetrolRail(f) || f === 'mechanical-direct';
/** Electronic direct injection: a pump on the cam keeps a rail under high pressure, and the injectors open on a signal. */
export const hasPetrolRail = (f: FuelSystem): boolean => f === 'direct' || f === 'dual';

/** Injectors with a valve of their own, which can open twice in a cycle: they give a pilot before the main injection. */
export const opensTwice = (f: FuelSystem): boolean => f === 'common-rail' || f === 'unit-injector';

/** What the power model computed over the speed range at full throttle: rpm ascending, one value of each per speed. */
export interface BreathingCurve {
  rpm: CrankRpm[];
  /** Volumetric efficiency relative to the manifold's own density. */
  ve: number[];
  /** Degrees the ignition computer had to retard against knock. */
  retard: CrankDegrees[];
}

export interface SystemsSpec {
  fuelSystem: FuelSystem;
  cooling: Cooling;
  oilCooler: OilCooler;
  pistonJets: boolean;
  /** Plugs per chamber: 0 on a diesel, usually 2 on a rotary (leading and trailing). */
  sparkPlugs: 0 | 1 | 2;
  /** Null on a diesel. */
  ignition: Ignition | null;
  glowPlugs: boolean;
  oilPump: OilPumpDrive;
  /** A full-flow filter. False: only the pickup strainer, as on the Beetle. */
  oilFilter: boolean;
  sump: SumpKind;
  /** Oil capacity with the filter, litres. */
  oilL: Litres;
  /**
   * Where the pan's well sits in the car and which way the engine faces in it. Only the oil-on-track page sets it;
   * elsewhere the well is in the middle.
   */
  well?: { place: 'front' | 'middle' | 'rear'; front: 'forward' | 'rearward' | 'left' | 'right' };
  /** Gauge boost at full charge, bar. Zero without a charger. */
  boostBar: BarGauge;
  /** Intercooler effectiveness 0..0.95, zero without one. */
  intercooler: number;
  supercharger: SuperchargerKind | null;
  /** Stoichiometric air-fuel ratio of the fuel. */
  afr: number;
  /** Lower heating value of the fuel, MJ/kg. */
  lhvMJ: MegajoulesPerKg;
  /** Mixture at full load: the design's lambda, the same enrichment the power model uses. */
  lambda: number;
  /** Ignition relative to best timing, crank degrees, positive earlier. */
  ignitionOffset: CrankDegrees;
  /** Highest rail pressure of a petrol direct injection, bar, where a source gives it. */
  railMaxBar?: BarGauge;
  /** Only where the power model has run anyway (the designer): the catalogue is built without it. */
  breathing?: BreathingCurve;
}

/** Displacement as a four-stroke engine, litres: a rotor's chamber counts twice, as fourStrokeLitres does. */
const specLitres = (spec: EngineSpec): number => {
  const l = spec.layout;
  if (l.kind === 'wankel') return (2 * 3 * Math.sqrt(3) * l.R * l.e * l.width * l.rotors) / 1e6;
  return ((Math.PI / 4) * spec.bore * spec.bore * spec.stroke * spec.cylinders) / 1e6;
};

/** The spec's systems, or the usual ones for its fuel and aspiration, for specs written by hand in tests. @source lubrication/systems-defaults */
export function systemsOf(spec: EngineSpec): SystemsSpec {
  if (spec.systems) return spec.systems;
  const diesel = spec.fuel === 'diesel';
  const rotary = spec.layout.kind === 'wankel';
  const boosted = spec.aspiration !== 'na';
  return {
    fuelSystem: diesel ? 'common-rail' : 'port',
    cooling: 'liquid',
    oilCooler: boosted || diesel ? 'coolant' : 'none',
    pistonJets: !rotary && (boosted || diesel),
    sparkPlugs: diesel ? 0 : rotary ? 2 : 1,
    ignition: diesel ? null : 'coil-on-plug',
    glowPlugs: diesel,
    oilPump: rotary ? 'chain' : 'crank',
    oilFilter: true,
    sump: 'wet',
    oilL: Litres(derivedOilL(specLitres(spec), 'wet', diesel)),
    boostBar: BarGauge(boosted ? 0.8 : 0),
    intercooler: boosted && spec.aspiration !== 'supercharged' ? 0.7 : 0,
    supercharger: spec.aspiration === 'supercharged' ? 'roots' : null,
    afr: diesel ? 14.5 : 14.6,
    lhvMJ: MegajoulesPerKg(diesel ? 42.7 : 43),
    lambda: diesel ? 1.4 : 0.9,
    ignitionOffset: CrankDegrees(0),
  };
}
