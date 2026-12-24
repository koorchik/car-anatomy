// The site shows no Russian cars, car brands or engine makers, and links to no Russian websites: not in the catalogue,
// articles, part cards, presets or source links, in either language. Everything a visitor sees comes from src/ and
// index.html, so the test searches their text. Ukrainian makers (ЗАЗ, МеМЗ, ЛуАЗ, КрАЗ) are welcome and not listed.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { noteOffences, offences } from './no-russian-rule.ts';

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : /\.(?:ts|css|html|json|svg|md|mjs|py)$/.test(path) ? [path] : [];
  });
const files = [...walk('src'), 'index.html'];
// The working notes: no Russian car as an example and no Russian source either (the owner, 2026-12-23).
// (The CLAUDE.md of a folder of src is among the files above, under the stricter rule.)
const notes = [...walk('docs'), 'CLAUDE.md', 'dev/CLAUDE.md', 'scripts/CLAUDE.md', 'README.md'];

describe('no Russian cars', () => {
  it('the search would find what it is for', () => {
    expect(offences("cars: ['ВАЗ-2101', 'ВАЗ-21013'], name: 'VAZ-2101 (Lada)', «Нива» і Volga")).toEqual(['ВАЗ', 'VAZ', 'Lada', 'Нива', 'Volga']);
    expect(offences("sources: ['https://auto.ru/catalog/', 'https://ru.wikipedia.org/wiki/x', 'https://www.zr.ru']")).toEqual(['https://auto.ru', 'https://ru.wikipedia.org', 'https://www.zr.ru']);
    expect(offences("'https://zr.ru?id=1', 'https://en.avtotachki.com/dvigatel/', 'https://www.drive2.com/r/x'")).toEqual(['https://zr.ru', 'https://en.avtotachki.com', 'https://www.drive2.com']);
    expect(offences("'https://www.auto-data.net/en/lada-2107-1.5-71hp', 'https://uk.wikipedia.org/wiki/%D0%92%D0%90%D0%97-2101'")).toEqual(['ВАЗ', 'lada']);
    expect(offences('ValveState, газ, нива, лада, PLURAL, натуральний, ЗАЗ-1102 «Таврія», МеМЗ-245, https://www.auto-data.net/ru-x')).toEqual([]);
    expect(offences("'https://uk.wikipedia.org/wiki/Природний_газ', 'https://en.wikipedia.org/wiki/Natural_gas_vehicle', 'https://www.ultimatespecs.com/car-specs/Brazil', 'https://magazine.example.com/thesaurus', 'https://ru.example.com.ua/'")).toEqual([]);
  });

  it('knows a name in another case, an id and the magazine, and lets a note state the rule', () => {
    expect(offences("понижена передача «Ниви», `i4/vaz-2101`, «За рулём» 1978, стаття «За рулем»")).toEqual(['Ниви', 'За рулём', '«За рулем»', 'vaz-2101']);
    expect(offences('Водій сидить за рулем. За рулем видно тахометр; жнива, ниви')).toEqual([]);
    expect(noteOffences('власник: «не треба мені російських автомобілів, типу ВАЗ»\nдалі ВАЗ-2101')).toEqual(['ВАЗ']);
  });

  it.each(notes)('%s names none and rests on no Russian site', (file) => {
    expect(noteOffences(readFileSync(file, 'utf8'))).toEqual([]);
  });

  it.each(files)('%s names none and links to no Russian site', (file) => {
    expect(offences(readFileSync(file, 'utf8'))).toEqual([]);
  });
});
