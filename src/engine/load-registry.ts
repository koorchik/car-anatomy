// The loads the main thread can put on its copy of the engine. A section's lazy chunk registers the kinds it drives the
// crank with, in the module that calls Drive.setLoad, as src/scene/parts-registry.ts takes the cards: so the main chunk
// brings none of them, and with them neither the drivetrain nor the car on its suspension. The audio thread knows every
// kind from the start (loads.ts). tests/load-registry.test.ts walks the places that put a load on the crank.

import type { CrankLoad, LoadSpec } from './load.ts';

/** A load both threads can have hands its state over between them: the types ask for it of every kind. */
export type SharedLoad = CrankLoad & Required<Pick<CrankLoad, 'snapshot' | 'restore'>>;

type LoadKind = LoadSpec['kind'];
type SpecOf<K extends LoadKind> = Extract<LoadSpec, { kind: K }>;

const loads = new Map<LoadKind, new (spec: never) => SharedLoad>();

/** Adds a kind of load. Again under the same kind changes nothing, so every module that uses it can register it. */
export function registerLoad<K extends LoadKind>(kind: K, load: new (spec: SpecOf<K>) => SharedLoad): void {
  loads.set(kind, load);
}

/** Throws, naming the kind, unless a chunk has registered it. */
export function requireLoad(kind: LoadKind): new (spec: LoadSpec) => SharedLoad {
  const load = loads.get(kind) as (new (spec: LoadSpec) => SharedLoad) | undefined;
  if (!load) throw new Error(`No load of kind '${kind}' is registered: the module that calls Drive.setLoad registers it with registerLoad() (src/engine/load-registry.ts)`);
  return load;
}

/** Builds a load from its description. */
export const buildLoad = (spec: LoadSpec): SharedLoad => new (requireLoad(spec.kind))(spec);
