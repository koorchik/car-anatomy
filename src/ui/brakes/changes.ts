// The key `b` of a brakes page's address, which its scenes share: the change alone, as JSON of named fields in base64url,
// like the designers' codes. A field a later stage adds keeps the links given out before it, and one this page does not
// know is left alone.

import { fromBase64Url, toBase64Url } from '../../shared/base64url.ts';

/** The fields `b` of an address holds, of every scene that wrote into it; none in a link cut short or mistyped. */
export function readChanges(b: string | undefined): Record<string, unknown> {
  if (!b) return {};
  try {
    const read: unknown = JSON.parse(fromBase64Url(b));
    return typeof read === 'object' && read !== null && !Array.isArray(read) ? { ...read } : {};
  } catch {
    return {};
  }
}

/** `b` with these fields set and the others as they are; undefined takes a field out. Null when nothing is left to write. */
export function writeB(b: string | undefined, fields: Readonly<Record<string, unknown>>): string | null {
  const out = readChanges(b);
  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined) delete out[key];
    else out[key] = value;
  }
  return Object.keys(out).length ? toBase64Url(JSON.stringify(out)) : null;
}

/** `b` with a scene's fields as they now are: a value the factory's own is not written, and what the other scenes put there stays. */
export const writeChanges = <T extends object>(b: string | undefined, setup: T, factory: T, fields: ReadonlyArray<keyof T & string>): string | null =>
  writeB(b, Object.fromEntries(fields.map((field) => [field, setup[field] === factory[field] ? undefined : setup[field]])));
