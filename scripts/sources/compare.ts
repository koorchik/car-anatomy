// Does the site's number of today agree with the one found in a document? The record says its unit in the field's name
// (wheelbaseM, powerHp) and the fact in `unit`, so the comparison brings them together where it can and says «unknown»
// where it cannot: a word, a list, a unit it does not know.

export type Agreement = 'agrees' | 'differs' | 'unknown';

/** What the end of a field's name means, in the SI unit of its quantity. */
const FIELD_UNITS: ReadonlyArray<readonly [RegExp, Dimension, number]> = [
  [/Mm$|^(?:bore|stroke|rodLength|lift|e|R|width)$/, 'length', 1e-3],
  [/M2$/, 'area', 1],
  [/Kgm2$/, 'inertia', 1],
  [/M$/, 'length', 1],
  [/Kg$/, 'mass', 1],
  [/Nm$/, 'torque', 1],
  [/Kw$/i, 'power', 1000],
  [/(?:Hp|Ps)$|^hp$/, 'power', 735.49875],
  [/Rpm$/, 'rotation', 1],
  [/Bar$/, 'pressure', 1e5],
  [/Kmh$/, 'speed', 1 / 3.6],
  [/L$/, 'volume', 1],
  [/Deg$/, 'angle', 1],
  [/Share$/, 'share', 1],
];
type Dimension = 'length' | 'area' | 'inertia' | 'mass' | 'torque' | 'power' | 'rotation' | 'pressure' | 'speed' | 'volume' | 'angle' | 'share';
const UNITS: Readonly<Record<string, readonly [Dimension, number]>> = {
  mm: ['length', 1e-3], cm: ['length', 1e-2], m: ['length', 1], in: ['length', 0.0254],
  mm2: ['area', 1e-6], cm2: ['area', 1e-4], m2: ['area', 1],
  kg: ['mass', 1], lb: ['mass', 0.45359237],
  nm: ['torque', 1], 'n·m': ['torque', 1], 'n m': ['torque', 1], 'lb-ft': ['torque', 1.3558179],
  kw: ['power', 1000], hp: ['power', 735.49875], ps: ['power', 735.49875], cv: ['power', 735.49875],
  rpm: ['rotation', 1], '1/min': ['rotation', 1], bar: ['pressure', 1e5], 'km/h': ['speed', 1 / 3.6],
  l: ['volume', 1], litre: ['volume', 1], litres: ['volume', 1], deg: ['angle', 1], '°': ['angle', 1],
  '%': ['share', 0.01], 'share of mass': ['share', 1], share: ['share', 1],
};

/** Half a per cent: documents round, and so does the site. */
const TOLERANCE = 0.005;
const near = (a: number, b: number): boolean => Math.abs(a - b) <= TOLERANCE * Math.max(Math.abs(a), Math.abs(b)) + 1e-9;

const numbers = (value: unknown): number[] | null => {
  if (typeof value === 'number') return [value];
  if (Array.isArray(value)) {
    const all = value.map(numbers);
    return all.every((n) => n !== null) ? all.flat() : null;
  }
  return typeof value === 'string' && /^-?\d+(?:\.\d+)?$/.test(value.trim()) ? [Number(value)] : null;
};

export function agreement(field: string, today: unknown, found: unknown, unit?: string): Agreement {
  if (typeof today === 'string' && typeof found === 'string' && today === found) return 'agrees';
  if (typeof today === 'boolean' && typeof found === 'boolean') return today === found ? 'agrees' : 'differs';
  const a = numbers(today);
  let b = numbers(found);
  // «Six pistons of 30 mm»: one number for a list of the same.
  if (Array.isArray(today) && a && typeof found === 'number') b = a.map(() => found);
  if (!a || !b || a.length === 0 || a.length !== b.length) return 'unknown';
  const name = field.split('.').at(-1)!.replace(/\[\d+\]$/, '');
  const ours = FIELD_UNITS.find(([end]) => end.test(name));
  const theirs = unit ? UNITS[unit.trim().toLowerCase().replace('²', '2')] : undefined;
  if (a.every((x, i) => near(x, b[i]!))) return 'agrees';
  // Without both units a difference may only be one of units.
  if (!ours || !theirs || ours[1] !== theirs[0]) return unit && theirs ? 'unknown' : 'differs';
  return a.every((x, i) => near(x * ours[2], b[i]! * theirs[1])) ? 'agrees' : 'differs';
}

/** One row may answer several fields at once: with a list in their order, or by the ends of their names. */
export function foundFor(fact: { field: string | string[]; found: unknown }, i: number): unknown {
  const fields = [fact.field].flat();
  const { found } = fact;
  if (fields.length === 1 || typeof found !== 'object' || found === null) return found;
  if (Array.isArray(found)) return found.length === fields.length ? (found as unknown[])[i] : found;
  const last = fields[i]!.split('.').at(-1)!.toLowerCase();
  const key = Object.keys(found).find((k) => last === k.toLowerCase() || last.endsWith(k.toLowerCase()));
  return key ? (found as Record<string, unknown>)[key] : found;
}
