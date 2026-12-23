// What counts as a Russian car or a Russian site, for every test that keeps them out (no-russian-cars, sources).
//
// One exception, of the owner's making (docs/sources.md, «Російські джерела»): Soviet-era manuals of the Ukrainian cars
// (LuAZ, ZAZ, MeMZ) are sources whoever printed them, so a publisher in Moscow is no offence. An address on a Russian site
// still is, and such a manual then has none.

// Case-sensitive names that in car text mean a Russian or Soviet-Russian maker or model. Ukrainian words that only
// look alike in lower case («нива», «лада», «газ» as gas) do not match, and Latin «ValveState» is not «Vesta».
const BRANDS = [
  'ВАЗ', 'АвтоВАЗ', 'Лада', 'ЛАДА', 'Жигулі', 'Жигулів', 'Жигули', 'Нива', 'Ниви', 'Ниві', 'Ниву', 'Нивою', 'Волга', 'ГАЗ', 'ГАЗель', 'Газель', 'УАЗ', 'Москвич',
  'АЗЛК', 'ЗІЛ', 'ЗИЛ', 'КамАЗ', 'КАМАЗ', 'ЗМЗ', 'УМЗ', 'ЯМЗ', 'ІЖ', 'ИЖ', 'Урал', 'Аурус', 'ТагАЗ', 'Соллерс',
  'Пріора', 'Приора', 'Гранта', 'Веста', 'Побєда', 'Победа',
  // The magazine whose archive lies on a Russian site. In Ukrainian «за рулем» is a plain phrase, so only the title counts.
  'За рулём', '«За рулем»',
  'VAZ', 'AvtoVAZ', 'AutoVAZ', 'Lada', 'LADA', 'Zhiguli', 'Niva', 'Volga', 'GAZ', 'UAZ', 'Moskvich', 'AZLK', 'ZIL',
  'KamAZ', 'KAMAZ', 'ZMZ', 'UMZ', 'YaMZ', 'IZh', 'Izh', 'Ural', 'Aurus', 'Marussia', 'TagAZ', 'Sollers', 'Priora',
  'Granta', 'Vesta', 'Pobeda',
];
const BRAND = new RegExp(`(?<![\\p{L}\\p{N}])(?:${BRANDS.join('|')})(?![\\p{L}])`, 'gu');
// A link to a Russian site: a .ru, .su or .рф host, the Russian Wikipedia, or a Russian car site on a generic domain.
const SITE =
  /https?:\/\/(?:[^\s'"`/]+\.(?:ru|su|рф|xn--p1ai)|ru\.(?:m\.)?wikipedia\.org|(?:[\w-]+\.)*(?:avtotachki\.com|drive2\.(?:com|net)))(?![\w.-])/gu;
// Inside a link a Latin name is often lower case (auto-data.net/en/lada-2107-…), where no Ukrainian word can clash, and
// Cyrillic is often percent-encoded, so each link is decoded and searched again, Latin names without regard to case.
const LINK = /https?:\/\/[^\s'"`]+/gu;
const LATIN = BRANDS.filter((name) => /^[A-Za-z]/.test(name));
const LINK_BRAND = new RegExp(`(?<![a-z0-9])(?:${LATIN.join('|')})(?![a-z])`, 'gi');
// An id of a record is lower case outside a link too: «vaz-2101».
const ID = /(?<![a-z0-9])(?:vaz|lada|niva|uaz|gaz|moskvich)-\d+/g;
const decoded = (url: string): string => {
  try {
    return decodeURI(url);
  } catch {
    return url;
  }
};

/** Every distinct offending name or site in the text. */
export const offences = (text: string): string[] => {
  const links = [...text.matchAll(LINK)].map(([url]) => decoded(url));
  const found = [text, ...links].flatMap((part) => [...part.matchAll(BRAND), ...part.matchAll(SITE)]);
  found.push(...text.replace(LINK, '').matchAll(ID));
  const lowerCase = links.flatMap((link) => [...link.matchAll(LINK_BRAND)]);
  return [...new Set([...found, ...lowerCase].map((m) => m[0]))];
};

/** The owner's own words that set the rule, quoted in the build order: the one line of the notes that may name a car. */
const RULE = 'не треба мені російських автомобілів';

/** The offences of the working notes: the same rule as the site's, but the line that states it may name what it bans. */
export const noteOffences = (text: string): string[] =>
  offences(text.split('\n').filter((line) => !line.includes(RULE)).join('\n'));
