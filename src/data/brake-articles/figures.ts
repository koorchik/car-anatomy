// Numbers the sentences of the brakes' articles need, written in the page's language. They are taken from the records and
// the core, never typed: an article says the ratio of two pistons and does not keep it.

import { numberLocale } from '../../i18n/locale.ts';

export const figure = (value: number, digits = 0): string => value.toLocaleString(numberLocale, { minimumFractionDigits: digits, maximumFractionDigits: digits });

/** Metres of the record as millimetres. */
export const millimetres = (metres: number, digits = 0): string => figure(metres * 1000, digits);
