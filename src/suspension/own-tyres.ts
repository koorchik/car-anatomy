// A free car on the tyres its chassis names. Apart from free-car.ts, which the audio thread runs on tyres it is sent: what
// makes a tyre of its type and size (the sets, their fits and the tables of sizes) stays on the main thread.

import type { Chassis } from './chassis.ts';
import { chassisTyres } from './chassis-tyres.ts';
import { FreeCar, type FreeCarOptions } from './free-car.ts';

export const freeCarOf = (chassis: Chassis, options: FreeCarOptions = {}): FreeCar => new FreeCar(chassis, { ...options, tyre: options.tyre ?? chassisTyres(chassis) });
