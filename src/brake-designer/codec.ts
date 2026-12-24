// A design in a link: the donor and only what differs from the brakes it came with, as base64url JSON, so links stay short
// and a page's own address says what its visitor changed. Decoding tolerates anything: a text that is not base64url
// JSON gives null, and any object goes through resolveBrakes. No t().

import { fromBase64Url, toBase64Url } from '../shared/base64url.ts';
import { resolveBrakes } from './constraints.ts';
import { factoryBrakes } from './defaults.ts';
import { DESIGN_KEYS, type BrakeDesign } from './design.ts';

/** What differs from the donor's own brakes. */
export function changesOf(d: BrakeDesign): Partial<BrakeDesign> {
  const own = factoryBrakes(d.car);
  return Object.fromEntries(DESIGN_KEYS.filter((key) => d[key] !== own[key]).map((key) => [key, d[key]]));
}

export const encodeBrakes = (d: BrakeDesign): string => toBase64Url(JSON.stringify({ car: d.car, ...changesOf(d) }));

/** The design of a link, resolved; null when the text is not a design at all. */
export function decodeBrakes(text: string): BrakeDesign | null {
  let raw: unknown;
  try {
    raw = JSON.parse(fromBase64Url(text));
  } catch {
    return null;
  }
  return typeof raw === 'object' && raw !== null && !Array.isArray(raw) ? resolveBrakes(raw) : null;
}
