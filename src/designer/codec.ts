// A design in a link: only what differs from LINK_BASE, so links stay short.

import { resolveDesign } from './constraints.ts';
import { DEFAULT_DESIGN, type Design } from './design.ts';
import { nameInLink, nameOnPage } from '../i18n/site-names.ts';
import { fromBase64Url, toBase64Url } from '../shared/base64url.ts';
import { CrankDegrees, Newtons } from '../shared/units.ts';

/**
 * What a field left out of a link means. It never changes, or every link and saved design that left the field out would
 * open as another engine: when a default in DEFAULT_DESIGN changes, the value it had stays here.
 * @source engines/design-defaults
 */
const LINK_BASE: Design = { ...DEFAULT_DESIGN, springForce: Newtons(700) };

export function encodeDesign(d: Design): string {
  const diff: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(d)) {
    if (key === 'throws') continue;
    if (value !== (LINK_BASE as unknown as Record<string, unknown>)[key]) diff[key] = key === 'name' ? nameInLink(d.name) : value;
  }
  // The crank table is only worth storing when it can't be regenerated from its preset.
  if (d.crankPreset === 'custom') diff.throws = d.throws.map((t) => [Math.round(t.pin * 10) / 10, t.turn]);
  return toBase64Url(JSON.stringify(diff));
}

/** Tolerates anything: unknown keys are dropped, wrong types fall back, and the result is always buildable. */
export function decodeDesign(text: string): Design | null {
  let raw: unknown;
  try {
    raw = JSON.parse(fromBase64Url(text));
  } catch {
    return null;
  }
  return designFromObject(raw);
}

/**
 * A design from any object, as a link's JSON or a design nested in another section's link (the car builder) carries
 * it: unknown keys are dropped, wrong types fall back to the base's, the crank table is read in either form
 * ([pin, turn] pairs of a link or a Design's {pin, turn}), and the result is resolved. Null when it is not an object.
 */
export function designFromObject(raw: unknown): Design | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const input = raw as Record<string, unknown>;
  const out: Design = { ...LINK_BASE, throws: [] };
  const target = out as unknown as Record<string, unknown>;
  for (const [key, value] of Object.entries(input)) {
    if (key === 'throws' || !Object.hasOwn(DEFAULT_DESIGN, key)) continue;
    // Optional fields start as null, so their type can't be compared. resolveDesign checks them instead.
    if (typeof value === typeof target[key] || target[key] === null) target[key] = value;
  }
  if (Array.isArray(input.throws)) {
    out.throws = input.throws.flatMap((t): Design['throws'] => {
      if (Array.isArray(t) && typeof t[0] === 'number') return [{ pin: CrankDegrees(t[0]), turn: t[1] ? 1 : 0 }];
      if (typeof t === 'object' && t !== null && typeof (t as { pin?: unknown }).pin === 'number') return [{ pin: CrankDegrees((t as { pin: number }).pin), turn: (t as { turn?: unknown }).turn ? 1 : 0 }];
      return [];
    });
  }
  out.name = nameOnPage(out.name);
  return resolveDesign(out);
}
