// Values from outside (an address, a link's JSON, a control) to a value of a closed set, a finite number or a quantity
// in a range. Nothing past these functions checks again.
//
// oneOf and finiteNumber give null when it is none, for a caller that has something to put in its place. quantityIn
// and quantityInText say why as well, for one that has to tell the visitor or a test what was wrong with a link.

import type { Bare } from './units.ts';

/** The member of the list the value names, or null. */
export const oneOf = <T extends string | number>(list: readonly T[], raw: unknown): T | null => list.find((v) => v === raw) ?? null;

/** The finite number the text is, or null: an empty text is none, though Number('') is 0. */
export function finiteNumber(text: string | null | undefined): number | null {
  if (text === null || text === undefined || text.trim() === '') return null;
  const x = Number(text);
  return Number.isFinite(x) ? x : null;
}

/** Why a value was refused. */
export type Refusal = 'missing' | 'not-a-number' | 'not-finite' | 'below' | 'above';
export type Parsed<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly why: Refusal };

const refuse = (why: Refusal): Parsed<never> => ({ ok: false, why });

/**
 * The quantity a field of a link's JSON holds, both ends of the range included: quantityIn(Metres, raw.wheelbase,
 * Metres(1.8), Metres(4)). Only a number is one: the text "3", which JSON can carry as well, is refused.
 */
export function quantityIn<Q extends number>(make: (value: Bare) => Q, raw: unknown, min: NoInfer<Q>, max: NoInfer<Q>): Parsed<Q> {
  if (raw === undefined || raw === null) return refuse('missing');
  if (typeof raw !== 'number' || Number.isNaN(raw)) return refuse('not-a-number');
  if (!Number.isFinite(raw)) return refuse('not-finite');
  // Written so that a range that is no number itself lets nothing through.
  if (!(raw >= min)) return refuse('below');
  if (!(raw <= max)) return refuse('above');
  return { ok: true, value: make(raw) };
}

/** The same of a text: a key of an address, a field the visitor typed into. */
export const quantityInText = <Q extends number>(make: (value: Bare) => Q, text: string | null | undefined, min: NoInfer<Q>, max: NoInfer<Q>): Parsed<Q> =>
  quantityIn(make, text?.trim() ? Number(text) : null, min, max);
