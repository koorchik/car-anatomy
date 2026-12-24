// Ukrainian text is the source and its own key: t('Запустити двигун'). English lives in src/i18n/en/: LOADER_EN, the few
// words the loader itself says (the menu's names, the page on its way), comes with this module; UI_EN, the shell's and
// what every page shares, comes before the first chunk the loader fetches, and a section's or feature's dictionary with
// its own lazy chunk (dictionaries.ts).

import { ENGLISH, registerDictionary } from './english.ts';
import { LOADER_EN } from './en/loader.ts';
import { locale } from './locale.ts';

export { registerDictionary };

registerDictionary('loader', LOADER_EN);

/** Translates a source string. `{name}` in the text is filled from `values`. */
export function t(source: string, values?: Record<string, string | number>): string {
  const text = locale === 'en' ? (ENGLISH[source] ?? source) : source;
  if (!values) return text;
  return text.replace(/\{(\w+)\}/g, (whole, name: string) => (name in values ? String(values[name]) : whole));
}

const PLURAL = new Intl.PluralRules(locale);

/**
 * The form that agrees with the count: Ukrainian has three (1 чайник, 3 чайники, 5 чайників), English two, which
 * take `one` and `many`. Pass each form already through t().
 */
export function plural(count: number, forms: { one: string; few: string; many: string }): string {
  const rule = PLURAL.select(count);
  return rule === 'one' ? forms.one : rule === 'few' ? forms.few : forms.many;
}
