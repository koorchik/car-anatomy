// A gearbox design in a link: only what differs from LINK_BASE, so links stay short. Decoding tolerates
// anything: unknown keys are dropped, wrong types fall back to the default, and resolveGearboxDesign checks the rest
// as it checks everything a link carries, so a broken or old link never breaks the page.

import { resolveGearboxDesign } from './constraints.ts';
import { DEFAULT_GEARBOX_DESIGN, type GearboxDesign } from './design.ts';
import { nameInLink, nameOnPage } from '../i18n/site-names.ts';
import { fromBase64Url, toBase64Url } from '../shared/base64url.ts';

/**
 * What a field left out of a link means. It never changes, or every link and saved design that left the field out would
 * open as another gearbox: when a default in DEFAULT_GEARBOX_DESIGN changes, the value it had stays here. The E30's
 * tyres were 225/45 R16 until its record took the 205/55 R15 of the homologation form.
 */
const LINK_BASE: GearboxDesign = Object.freeze({ ...DEFAULT_GEARBOX_DESIGN, tyreSize: '225/45 R16' });

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

export function encodeGearboxDesign(d: GearboxDesign): string {
  const diff: Record<string, unknown> = {};
  const base = LINK_BASE as unknown as Record<string, unknown>;
  for (const [key, value] of Object.entries(d)) if (!same(value, base[key])) diff[key] = key === 'name' ? nameInLink(d.name) : value;
  return toBase64Url(JSON.stringify(diff));
}

/** Fields that may be null or hold an object or a list; resolveGearboxDesign checks what is inside. */
const LOOSE = new Set(['ratios', 'pairs', 'mainPair', 'reverse', 'finalPair', 'cones', 'factory']);

/** Null when the text is not a design at all; otherwise a resolved design. */
export function decodeGearboxDesign(text: string): GearboxDesign | null {
  let raw: unknown;
  try {
    raw = JSON.parse(fromBase64Url(text));
  } catch {
    return null;
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const out = { ...LINK_BASE } as unknown as Record<string, unknown>;
  const base = LINK_BASE as unknown as Record<string, unknown>;
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!Object.hasOwn(base, key)) continue;
    if (LOOSE.has(key) || typeof value === typeof base[key]) out[key] = value;
  }
  out.name = nameOnPage(out.name as string);
  // A link that changes the number of gears without its lists gets the default lists resized by the resolver.
  return resolveGearboxDesign(out as unknown as GearboxDesign);
}
