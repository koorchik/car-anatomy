// Any car of the site by the shared id, with an engine or with motors, as far as a model of the road, the body or the
// tyre cares (CarBody). The drivetrains section shows both kinds; everything that needs the engine asks carById.

import type { CarBody } from '../vehicle/car.ts';
import { carById } from './cars.ts';
import { electricCarById } from './electric-cars.ts';

export const carBodyById = (id: string): CarBody | undefined => carById(id) ?? electricCarById(id);
