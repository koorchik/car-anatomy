// What counts as a Russian car or a Russian site, for every test that keeps them out (no-russian-cars, sources).

// Case-sensitive names that in car text mean a Russian or Soviet-Russian maker or model. Ukrainian words that only
// look alike in lower case («нива», «лада», «газ» as gas) do not match, and Latin «ValveState» is not «Vesta».
const BRANDS = [
  'ВАЗ', 'АвтоВАЗ', 'Лада', 'ЛАДА', 'Жигулі', 'Жигули', 'Нива', 'Волга', 'ГАЗ', 'ГАЗель', 'Газель', 'УАЗ', 'Москвич',
  'АЗЛК', 'ЗІЛ', 'ЗИЛ', 'КамАЗ', 'КАМАЗ', 'ЗМЗ', 'УМЗ', 'ЯМЗ', 'ІЖ', 'ИЖ', 'Урал', 'Аурус', 'ТагАЗ', 'Соллерс',
  'Пріора', 'Приора', 'Гранта', 'Веста', 'Побєда', 'Победа',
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
const decoded = (url: string): string => {
  try {
    return decodeURI(url);
  } catch {
    return url;
  }
};

/** Every distinct link to a Russian site in the text, for the working notes, where a car may still be named. */
export const russianSites = (text: string): string[] => [
  ...new Set([text, ...[...text.matchAll(LINK)].map(([url]) => decoded(url))].flatMap((part) => [...part.matchAll(SITE)].map((m) => m[0]))),
];

/** Every distinct offending name or site in the text. */
export const offences = (text: string): string[] => {
  const links = [...text.matchAll(LINK)].map(([url]) => decoded(url));
  const found = [text, ...links].flatMap((part) => [...part.matchAll(BRAND), ...part.matchAll(SITE)]);
  const lowerCase = links.flatMap((link) => [...link.matchAll(LINK_BRAND)]);
  return [...new Set([...found, ...lowerCase].map((m) => m[0]))];
};
