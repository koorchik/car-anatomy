// Registry of the motorcycles, one line per bike (each in its own file in src/data/bikes/).

import type { BikeRecord } from '../drivetrain/bike.ts';
import { HONDA_CG125 } from './bikes/honda-cg125.ts';

export const BIKES: BikeRecord[] = [HONDA_CG125];

export const bikeById = (id: string): BikeRecord | undefined => BIKES.find((b) => b.id === id);
