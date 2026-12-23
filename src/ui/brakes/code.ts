// The key `b` of the brakes' addresses: what a scene has changed on the brakes, as JSON of named fields in base64url. The
// scenes of a page share it, so each writes its own fields and leaves the others' where they are.

import { fromBase64Url, toBase64Url } from '../../shared/base64url.ts';

/** The fields of a code; none of one cut short or mistyped, which opens the car as made. */
export function readCode(code: string | undefined): Record<string, unknown> {
  if (!code) return {};
  try {
    const read: unknown = JSON.parse(fromBase64Url(code));
    if (typeof read === 'object' && read !== null && !Array.isArray(read)) return read as Record<string, unknown>;
  } catch {
    // As above.
  }
  return {};
}

/**
 * The code with `change` in place of the scene's `own` fields; null for a code of nothing. The fields that stay keep their
 * places, so the same setup gives the same address.
 */
export function writeCode(before: string | undefined, own: readonly string[], change: Readonly<Record<string, unknown>>): string | null {
  const kept = Object.entries(readCode(before)).filter(([key]) => !own.includes(key));
  const all = Object.fromEntries([...kept, ...Object.entries(change)]);
  return Object.keys(all).length ? toBase64Url(JSON.stringify(all)) : null;
}
