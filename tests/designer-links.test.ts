// The links of every designer go through one base64url (src/shared/base64url.ts). A link a visitor has kept opens the
// design it was copied from, and one whose text is not valid UTF-8 opens nothing.

import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { factoryBuild } from '../src/car-designer/build.ts';
import { decodeBuild, encodeBuild } from '../src/car-designer/codec.ts';
import { resolveBuild } from '../src/car-designer/resolve.ts';
import { decodeDesign, encodeDesign } from '../src/designer/codec.ts';
import { resolveDesign } from '../src/designer/constraints.ts';
import { DEFAULT_DESIGN } from '../src/designer/design.ts';
import { decodeDriveline, encodeDriveline } from '../src/drive-layout/designer/codec.ts';
import { factoryDesign, resolveDriveline } from '../src/drive-layout/designer/constraints.ts';
import { decodeGearboxDesign, encodeGearboxDesign } from '../src/gearbox-designer/codec.ts';
import { resolveGearboxDesign } from '../src/gearbox-designer/constraints.ts';
import { DEFAULT_GEARBOX_DESIGN } from '../src/gearbox-designer/design.ts';
import { decodeChassis, encodeChassis } from '../src/suspension-designer/codec.ts';
import { resolveChassis } from '../src/suspension-designer/constraints.ts';
import { DEFAULT_CHASSIS } from '../src/suspension-designer/defaults.ts';

/** The link says nothing of the valve spring, so it means the one every design had then (LINK_BASE in designer/codec.ts). */
const engine = () => resolveDesign({ ...DEFAULT_DESIGN, springForce: 700, name: 'Мій «турбо» №1 → 9000', bore: 88, stroke: 72 });

/** Each designer with a link made while every codec still had its own base64url, and the design it was made from. */
const DESIGNERS: Array<{ name: string; link: string; design: () => unknown; decode: (text: string) => unknown; encode: (design: never) => string }> = [
  {
    name: 'engine',
    link: 'eyJuYW1lIjoi0JzRltC5IMKr0YLRg9GA0LHQvsK7IOKEljEg4oaSIDkwMDAiLCJib3JlIjo4OCwic3Ryb2tlIjo3Mn0',
    design: engine,
    decode: decodeDesign,
    encode: encodeDesign,
  },
  {
    name: 'gearbox',
    // The link says nothing of the tyres, so it means the ones the E30 had then (LINK_BASE in gearbox-designer/codec.ts).
    link: 'eyJuYW1lIjoi0JrQvtGA0L7QsdC60LAg0LTQu9GPINGC0YDQtdC60YMiLCJmaXJzdFJhdGlvIjozLjF9',
    design: () => resolveGearboxDesign({ ...DEFAULT_GEARBOX_DESIGN, tyreSize: '225/45 R16', name: 'Коробка для треку', firstRatio: 3.1 }),
    decode: decodeGearboxDesign,
    encode: encodeGearboxDesign,
  },
  {
    name: 'suspension',
    link: 'eyJtYXNzS2ciOjE1MDAsImxheW91dFIiOiJsaXZlLWF4bGUiLCJzdGVlcmluZ0dlYXJSIjoicmVjaXJjdWxhdGluZy1iYWxsIn0',
    // Nor does this one of the brakes' split, which the default takes from the car's loads since then (LINK_BASE in suspension-designer/codec.ts).
    design: () => resolveChassis({ ...DEFAULT_CHASSIS, brakeFront: 0.7, massKg: 1500, layoutR: 'live-axle' }),
    decode: decodeChassis,
    encode: encodeChassis,
  },
  {
    // The build carries the engine's own link inside its text.
    name: 'car',
    link: 'eyJkb25vciI6ImJtdy1tMy1lMzAiLCJlbmdpbmUiOnsiY29kZSI6ImV5SnVZVzFsSWpvaTBKelJsdEM1SU1LcjBZTFJnOUdBMExIUXZzSzdJT0tFbGpFZzRvYVNJRGt3TURBaUxDSmliM0psSWpvNE9Dd2ljM1J5YjJ0bElqbzNNbjAifSwiZmluYWxEcml2ZSI6My45fQ',
    design: () => resolveBuild({ ...factoryBuild('bmw-m3-e30'), engine: { design: engine() }, finalDrive: 3.9 }),
    decode: decodeBuild,
    encode: encodeBuild,
  },
  {
    name: 'driveline',
    link: 'eyJkb25vciI6InN1YmFydS13cngtc3RpLXZhIiwiZHJpdmVuIjoicmVhciJ9',
    design: () => resolveDriveline({ ...factoryDesign('subaru-wrx-sti-va'), driven: 'rear' }),
    decode: decodeDriveline,
    encode: encodeDriveline,
  },
];

const linkOf = (bytes: Buffer): string => bytes.toString('base64url');

describe.each(DESIGNERS)('a link of the $name designer', ({ link, design, decode, encode }) => {
  it('made before the codecs shared one base64url opens the same design, and is still written the same', () => {
    expect(decode(link)).toEqual(design());
    expect(encode(design() as never)).toBe(link);
  });

  it('with broken UTF-8 gives null', () => {
    // Good JSON around one byte no UTF-8 text has, and a Cyrillic letter cut in half.
    for (const broken of [[0xff], [0xd0]]) {
      const text = Buffer.concat([Buffer.from('{"name":"'), Buffer.from(broken), Buffer.from('"}')]);
      expect(decode(linkOf(text))).toBeNull();
    }
    expect(decode(linkOf(Buffer.from('{"name":"ok"}')))).not.toBeNull();
  });
});

it('base64 is read and written in one file', () => {
  const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts'));
  const using = files.filter((f) => /\b(atob|btoa)\(/.test(readFileSync(`src/${f}`, 'utf8')));
  expect(using.map((f) => f.replaceAll('\\', '/'))).toEqual(['shared/base64url.ts']);
});
