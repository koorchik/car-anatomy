// The last design of each unit's designer, as its link code: the visitor's own one, which the car builder offers among
// its choices (mine.ts), and the unit a designer holds for the car after "Change … in the designer" (`ret=car`). The two
// have a key each, so changing the car's engine never writes over the engine the visitor made for themselves.
//
// The unit for the car keeps the design it was opened with too: "← To the car builder" asks what to do with the changes
// (src/ui/widgets/into-car.ts), after a reload of the page as well. Codes and nothing else, so that a designer's chunk
// takes nothing of the builder along.

import type { BuildStorage } from './store.ts';

export type UnitKind = 'engine' | 'gearbox' | 'driveline' | 'suspension' | 'brakes';

/** The visitor's own last design of each designer. */
export const OWN_DESIGN_KEYS: Record<UnitKind, string> = {
  engine: 'car-anatomy.design',
  gearbox: 'car-anatomy.gearbox-design',
  driveline: 'car-anatomy.driveline-design',
  suspension: 'car-anatomy.chassis-design',
  brakes: 'car-anatomy.brake-design',
};

const carKey = (kind: UnitKind): string => `${OWN_DESIGN_KEYS[kind]}.for-car`;

/** A unit changed for the car: the code it was opened with and the one it has now. */
export interface UnitForCar {
  opened: string;
  now: string;
}

/** What this visit wrote, for a browser that refuses storage. */
const held = new Map<string, string>();
let storage: () => BuildStorage | null = () => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};

/** For tests: another storage, or none, and nothing held. */
export function resetUnitStore(store: (() => BuildStorage | null) | null = null): void {
  held.clear();
  if (store) storage = store;
}

function read(key: string): string | null {
  try {
    const store = storage();
    // Another tab may have written since: the page's memory speaks only where there is no storage.
    if (store) return store.getItem(key) || null;
  } catch {
    // Storage can be blocked: the memory below is what there is.
  }
  return held.get(key) ?? null;
}

function write(key: string, value: string): void {
  held.set(key, value);
  try {
    storage()?.setItem(key, value);
  } catch {
    // A private window can refuse storage: the memory and the link still hold the design.
  }
}

export const ownDesign = (kind: UnitKind): string | null => read(OWN_DESIGN_KEYS[kind]);
export const keepOwnDesign = (kind: UnitKind, code: string): void => write(OWN_DESIGN_KEYS[kind], code);

export function unitForCar(kind: UnitKind): UnitForCar | null {
  try {
    const raw = JSON.parse(read(carKey(kind)) ?? 'null') as Partial<UnitForCar> | null;
    return raw && typeof raw.opened === 'string' && typeof raw.now === 'string' ? { opened: raw.opened, now: raw.now } : null;
  } catch {
    return null;
  }
}

/** Null: the car has the unit, and nothing waits any more. */
export const keepUnitForCar = (kind: UnitKind, unit: UnitForCar | null): void => write(carKey(kind), unit ? JSON.stringify(unit) : '');
