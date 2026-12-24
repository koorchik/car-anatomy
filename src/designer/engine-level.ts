// The loudness of an engine from the designer on the pages of the other sections: a car or a gearbox takes the design,
// and nothing there measured it, so it would play at the synth's default level for good. Here it gets the trim the
// designer's own page gives it (loudness.ts), once for each sound, in pieces: the run of one measuring point is the
// longest of them.

import { LOUDNESS_TRIM } from '../audio/loudness-trim.ts';
import { synthConfig } from '../audio/synth-config.ts';
import type { Engine } from '../engine/kinematics.ts';
import { trimSteps } from './loudness.ts';

const measured = new Map<string, number>();

/** The engine carries a loudness of its own: the catalogue's, the factory's of its design, or a measured one. */
export const hasLevel = (engine: Engine): boolean =>
  engine.spec.tuning?.trim !== undefined || LOUDNESS_TRIM[engine.spec.id] !== undefined;

/**
 * levelSteps for a page that plays the engine already: in the page's idle time, or at once for a sound measured before.
 * `played` says whether the page still plays this engine; `done` gets the engine with its trim.
 */
export function levelWhenIdle(engine: Engine, add: (step: () => boolean) => unknown, played: () => boolean, done: (engine: Engine, trim: number) => void): void {
  if (hasLevel(engine)) return;
  const steps = levelSteps(engine);
  const step = (): boolean => {
    if (!played()) return true;
    const r = steps.next();
    if (r.done) done(r.value, r.value.spec.tuning!.trim!);
    return !!r.done;
  };
  // The first piece only looks the sound up.
  if (!step()) add(step);
}

/** The engine at the site's level: itself when it has one already, or a copy that carries the measured trim. @source sound/loudness-measure */
export function* levelSteps(engine: Engine): Generator<void, Engine, void> {
  if (hasLevel(engine)) return engine;
  const key = JSON.stringify(synthConfig(engine, 1));
  let trim = measured.get(key);
  if (trim === undefined) {
    trim = yield* trimSteps(engine.spec);
    if (measured.size > 32) measured.clear();
    measured.set(key, trim);
  }
  return { ...engine, spec: { ...engine.spec, tuning: { ...engine.spec.tuning, trim } } };
}
