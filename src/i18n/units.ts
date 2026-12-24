// A number beside its unit, in the page's language. A text that has the number in it is a key of its own and carries its
// sign itself (t('{n} %') is '{n}%' in English); this is for a value that code puts together. tests/percent.test.ts keeps
// a sign written into a template from coming back.

import { locale } from './locale.ts';

/** A percentage: Ukrainian sets the sign off with a space that never breaks, English writes it right after the number. */
export const percentText = (n: string | number): string => (locale === 'en' ? `${n}%` : `${n}\u00a0%`);

/** Degrees of angle, seconds of arc and times stand right after the number; a per cent as percentText() writes it. */
export const withUnit = (n: string, unit: string | undefined): string =>
  !unit ? n : unit === '%' ? percentText(n) : /^(?:°(?!C)|[″×])/.test(unit) ? `${n}${unit}` : `${n} ${unit}`;
