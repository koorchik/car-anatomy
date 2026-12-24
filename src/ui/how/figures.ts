// The numbers in the words of «How a car works», from the car's records and the gearbox's teeth, so that the words and
// the data cannot part: tests/how-steps.test.ts holds the steps' texts to them, and «About the route» shows how each
// came about (about.ts). What no record of the site has (the fuel's density, how long the charge burns, how hard a tyre
// is pumped) stands here as a constant with where it comes from.

import { carById } from '../../data/cars.ts';
import { DRIVE_CARS } from '../../data/drive-cars.ts';
import { engineById } from '../../data/engines.ts';
import { gearboxById } from '../../data/gearboxes.ts';
import { gearboxSpec } from '../../drivetrain/catalogue.ts';
import { buildGearbox } from '../../drivetrain/topology.ts';
import { BarGauge, Celsius, CrankRpm, Degrees, G, Kilograms, KmPerH, kmhToMps, Litres, Metres, Milliseconds, PA_PER_BAR } from '../../shared/units.ts';
import { drivingMassKg } from '../../vehicle/car.ts';
import { SURFACE_MU } from '../../vehicle/surface.ts';
import { HOW_CAR } from './steps.ts';

/** Air at 20 °C and sea level, g per litre (the ideal gas law). */
const AIR_G_PER_L = 1.2;
/** How much of its volume a cylinder of a sporting engine draws in at full throttle near peak torque, an estimate. */
const FILLING = 0.95;
/** Air to fuel by mass for petrol: 14.7 burns clean, and full throttle runs a tenth richer (λ 0.9). */
const AIR_PER_FUEL = 14.7 * 0.9;
/** Petrol, g/mL: the middle of EN 228's 0.720-0.775. */
const PETROL_G_PER_ML = 0.75;
/**
 * One power stroke of the car's engine at full throttle in the site's own cylinder (src/combustion/) at the best spark,
 * λ 0.9 and the air the performance model has it draw in: crank degrees from the spark to nine tenths burnt, and the
 * peak pressure over the air outside. Rounded figures and not a run of the model, which the page would load and wait
 * for; tests/how-steps.test.ts runs it and holds them to it. The revs are our choice: a middling speed.
 */
export const STROKE = { at: CrankRpm(3500), burn: Degrees(47), peak: BarGauge(69) } as const;
/** A road tyre's pressure, an estimate for this car. */
export const TYRE_PRESSURE = BarGauge(2.2);
/** Water warmed from the tap to the boil, J per litre and degree. */
const WATER_J_PER_L_K = 4186;
const WATER = { from: Celsius(20), to: Celsius(100) };
/** The stop the brakes' step tells about. */
export const STOP_FROM = KmPerH(100);

export interface HowFigures {
  /** The car on the road with its driver. */
  mass: Kilograms;
  /** Fuel one cylinder takes for one power stroke at full throttle. */
  fuel: Litres;
  burn: Milliseconds;
  /** The push of the gas on the piston at its peak, in weights of the car. */
  carsOnPiston: number;
  /** Engine turns to one turn of the wheels in the first gear and in the fifth, through the final drive. */
  turns: { first: number; fifth: number };
  /** How much further the outer rear wheel goes round a full circle, whatever the circle's radius. */
  outerFurther: Metres;
  /** What of one tyre touches the road, cm². */
  patchCm2: number;
  /** Tap water the heat of the stop would bring to the boil. */
  boiled: Litres;
  /** How many times longer the stop is on snow. */
  snowLonger: number;
}

/** Engine turns for one of the wheels in each gear of the route's car, from the teeth of the gearbox and the final drive. */
export function howTurns(): (gear: string) => number {
  const box = buildGearbox(gearboxSpec(gearboxById(carById(HOW_CAR)!.gearbox!)!));
  const final = DRIVE_CARS[HOW_CAR]!.finalDrive.ratio;
  return (gear) => box.states.find((s) => s.name === gear)!.ratio! * final;
}

/** The figures of the route's car. */
export function howFigures(): HowFigures {
  const car = carById(HOW_CAR)!;
  const engine = engineById(car.engine)!;
  const mass = Kilograms(drivingMassKg(car));
  const pistonM2 = (Math.PI / 4) * (engine.bore / 1000) ** 2;
  const cylinderL = pistonM2 * engine.stroke;
  const fuelG = (cylinderL * FILLING * AIR_G_PER_L) / AIR_PER_FUEL;
  const turns = howTurns();
  const v = kmhToMps(STOP_FROM);
  return {
    mass,
    fuel: Litres(fuelG / PETROL_G_PER_ML / 1000),
    burn: Milliseconds((STROKE.burn / (6 * STROKE.at)) * 1000),
    carsOnPiston: (STROKE.peak * PA_PER_BAR * pistonM2) / (mass * G),
    turns: { first: turns('1'), fifth: turns('5') },
    outerFurther: Metres(2 * Math.PI * car.body.trackRearM),
    patchCm2: ((mass * G) / 4 / (TYRE_PRESSURE * PA_PER_BAR)) * 1e4,
    boiled: Litres((mass * v * v) / 2 / (WATER_J_PER_L_K * (WATER.to - WATER.from))),
    snowLonger: SURFACE_MU.dry / SURFACE_MU.snow,
  };
}
