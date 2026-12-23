// A driveline design in a link: the donor and what differs from it as made, so a link of a small change is short.
// Decoding tolerates anything: unknown keys are dropped, and resolveDriveline checks the rest as it checks any link, so
// a broken or an old one never breaks the page. No DOM, no text.

import { DESIGN_KEYS, factoryDesign, resolveDriveline } from './constraints.ts';
import type { DesignKey, DrivelineDesign } from './design.ts';
import { fromBase64Url, toBase64Url } from '../../shared/base64url.ts';

export function encodeDriveline(d: DrivelineDesign): string {
  const factory = factoryDesign(d.donor);
  const diff = Object.fromEntries(DESIGN_KEYS.filter((k) => k === 'donor' || d[k] !== factory[k]).map((k) => [k, d[k]]));
  return toBase64Url(JSON.stringify(diff));
}

/** Null when the text is no design at all; otherwise a resolved one. */
export function decodeDriveline(text: string): DrivelineDesign | null {
  let raw: unknown;
  try {
    raw = JSON.parse(fromBase64Url(text));
  } catch {
    return null;
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const own = raw as Record<string, unknown>;
  const known = Object.fromEntries(DESIGN_KEYS.filter((k) => Object.hasOwn(own, k)).map((k): [DesignKey, unknown] => [k, own[k]]));
  const factory = factoryDesign(typeof known.donor === 'string' ? known.donor : '');
  return resolveDriveline({ ...factory, ...known });
}
