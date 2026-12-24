import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { CATALOGUE } from '../src/data/engines.ts';
import { ENGINE_VARIANTS } from '../src/data/engine-variants.ts';
import { DICTIONARIES, RECORD_TEXTS, type DictionaryName, type RecordTextName } from '../src/i18n/dictionaries.ts';
import { ENGINE_TEXT_EN } from '../src/i18n/en/engines.ts';
import { LOADER_EN } from '../src/i18n/en/loader.ts';
import { VARIANT_TEXT_EN } from '../src/i18n/en/variants.ts';
import { dictionariesBefore, filesUnder, importsOf } from './import-graph.ts';

const CYRILLIC = /[\u0400-\u04FF]/;
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : path.endsWith('.ts') ? [path] : [];
  });
// The catalogue is written in the source language and has its own English files.
const SOURCE_DATA = ['src/data/engines.ts', 'src/data/engine-variants.ts'];
// So are the gearbox pages, one data file per page with its English in src/i18n/en/gearbox-<page>.ts.
// What the register of sources writes for the pages has names of documents in it, and those stay in their own language.
const SOURCE_DATA_DIRS = ['src/data/gearboxes/', 'src/data/stated/'];
// The words the designers share are code in src/i18n/, not a dictionary: they are checked as the pages are.
const SHARED_WORDS = ['src/i18n/designer-actions.ts'];
const files = walk('src').filter((f) => (!f.startsWith('src/i18n/') || SHARED_WORDS.includes(f)) && !SOURCE_DATA.includes(f) && !SOURCE_DATA_DIRS.some((d) => f.startsWith(d)));
const CALL = /\bt\(\s*(['"])((?:\\.|(?!\1).)*)\1/gs;
const unescape = (text: string): string => text.replace(/\\(['"\\])/g, '$1').replace(/\\n/g, '\n');
const placeholders = (text: string): string[] => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!).sort();

// Every dictionary of src/i18n/dictionaries.ts, by name. LOADER_EN comes with t() itself and is always there.
const NAMES = Object.keys(DICTIONARIES) as DictionaryName[];
const DICTS = Object.fromEntries(await Promise.all(NAMES.map(async (name) => [name, await DICTIONARIES[name].load()] as const))) as Record<DictionaryName, Readonly<Record<string, string>>>;
const ENGLISH: Record<string, string> = Object.assign({}, LOADER_EN, ...NAMES.map((name) => DICTS[name]));
const homeOf = (key: string): string => [...(key in LOADER_EN ? ['loader'] : []), ...NAMES.filter((name) => key in DICTS[name])].join(', ') || 'none';
// What the site registers before each file it loads can run. A file the site does not load (the model viewer's,
// the tests') may count on every dictionary.
const BEFORE = dictionariesBefore('src/main.ts');

describe('dictionaries', () => {
  it.each(NAMES)('%s names the module it loads', async (name) => {
    const module = (await import(/* @vite-ignore */ `../${DICTIONARIES[name].module}`)) as Record<string, unknown>;
    expect(Object.values(module)).toContain(DICTS[name]);
  });

  it('give no source text two different translations', () => {
    const seen = new Map<string, { english: string; where: string }>();
    const clashes: string[] = [];
    for (const [where, dict] of [['loader', LOADER_EN] as const, ...NAMES.map((name) => [name, DICTS[name]] as const)]) {
      for (const [key, english] of Object.entries(dict)) {
        const before = seen.get(key);
        if (before && before.english !== english) clashes.push(`${key}: ${before.where} and ${where}`);
        seen.set(key, { english, where });
      }
    }
    expect(clashes).toEqual([]);
  });
});

describe('the English of the engine and gearbox records', () => {
  const RECORDS = Object.keys(RECORD_TEXTS) as RecordTextName[];
  const readers = filesUnder('src').flatMap((file) => [...readFileSync(file, 'utf8').matchAll(/recordText\('([^']+)'\)/g)].map((m) => ({ file, name: m[1]! })));

  it.each(RECORDS)('%s names the module it loads', async (name) => {
    const module = (await import(/* @vite-ignore */ `../${RECORD_TEXTS[name].module}`)) as Record<string, unknown>;
    expect(Object.values(module)).toContain(await RECORD_TEXTS[name].load());
  });

  it('is read by the records', () => {
    expect(new Set(readers.map((r) => r.name))).toEqual(new Set(RECORDS));
    expect(readers.map((r) => r.file)).toContain('src/data/engines.ts');
  });

  // The records take their English once, as their module loads: a chunk that brought them without it would leave them
  // Ukrainian for every page after it.
  it.each(readers)('$file has $name before any chunk of the site runs it', ({ file, name }) => {
    expect([...BEFORE.get(file)!]).toContain(name);
  });

  it('comes only through withDictionaries(), so a Ukrainian visitor downloads none of it', () => {
    const OWN = ['src/i18n/t.ts', 'src/i18n/dictionaries.ts'];
    const past = filesUnder('src').filter((f) => !OWN.includes(f) && !f.startsWith('src/i18n/en/'))
      .flatMap((f) => importsOf(f).filter((e) => e.to.startsWith('src/i18n/en/') && !/\/apply(-gearbox)?\.ts$/.test(e.to)).map((e) => `${f} → ${e.to}`));
    expect(past).toEqual([]);
    // What applies the text is code, and brings none of it.
    for (const f of ['src/i18n/en/apply.ts', 'src/i18n/en/apply-gearbox.ts']) expect(importsOf(f), f).toEqual([]);
  });
});

describe.each(files)('%s', (file) => {
  const source = readFileSync(file, 'utf8');
  const keys = [...source.matchAll(CALL)].map((m) => unescape(m[2]!));

  it('has no Ukrainian outside t()', () => {
    const left = source.replace(CALL, 't(').split('\n').filter((line) => CYRILLIC.test(line));
    expect(left).toEqual([]);
  });

  it('has English for every string, with the same placeholders', () => {
    for (const key of keys) {
      expect(ENGLISH[key], `no English for: ${key}`).toBeDefined();
      expect(placeholders(ENGLISH[key]!), key).toEqual(placeholders(key));
    }
  });

  it('finds its English among the dictionaries registered before it runs', () => {
    const before = BEFORE.get(file);
    if (!before) return;
    const english = Object.assign({}, LOADER_EN, ...[...before].map((name) => DICTS[name as DictionaryName]));
    const missing = keys.filter((key) => key in ENGLISH && !(key in english)).map((key) => `${key} (in ${homeOf(key)}; here: loader${[...before].map((n) => `, ${n}`).join('')})`);
    expect(missing).toEqual([]);
  });
});

describe('English', () => {
  it('has no Ukrainian left in it', () => {
    const texts = [...Object.values(ENGLISH), JSON.stringify(ENGINE_TEXT_EN), JSON.stringify(VARIANT_TEXT_EN)];
    for (const text of texts) expect(CYRILLIC.test(text), text.slice(0, 200)).toBe(false);
  });

  it('has no dictionary entry that nothing uses', () => {
    const used = new Set(files.flatMap((file) => [...readFileSync(file, 'utf8').matchAll(CALL)].map((m) => unescape(m[2]!))));
    expect(Object.keys(ENGLISH).filter((key) => !used.has(key))).toEqual([]);
  });

  it.each(CATALOGUE.map((e) => e.id))('page %s has its article', (id) => {
    const text = ENGINE_TEXT_EN[id];
    expect(text, id).toBeDefined();
    const source = CATALOGUE.find((e) => e.id === id)!;
    expect(text!.article.pros).toHaveLength(source.article.pros.length);
    expect(text!.article.cons).toHaveLength(source.article.cons.length);
    expect(text!.article.cars).toHaveLength(source.article.cars.length);
    expect(!!text!.verifyNote).toBe(!!source.verifyNote);
    if (ENGINE_VARIANTS[id]) expect(VARIANT_TEXT_EN[id], `${id} facts`).toBeDefined();
  });

  it('every real engine has its text', () => {
    for (const [page, { variants }] of Object.entries(ENGINE_VARIANTS)) {
      for (const variant of variants) {
        const text = VARIANT_TEXT_EN[`${page}/${variant.id}`];
        expect(text, `${page}/${variant.id}`).toBeDefined();
        expect(text!.cars).toHaveLength(variant.cars.length);
      }
    }
  });
});

/** In a fresh set of modules in English, every dictionary registered, as the site does before the code it is for. */
async function registerAll(): Promise<void> {
  const fresh = await import('../src/i18n/dictionaries.ts');
  await fresh.withDictionaries([...(Object.keys(fresh.DICTIONARIES) as DictionaryName[]), ...(Object.keys(fresh.RECORD_TEXTS) as RecordTextName[])], async () => {});
}

describe('the site running in English', () => {
  it('shows no Ukrainian in any article, diagnosis or control', async () => {
    vi.resetModules();
    vi.stubGlobal('location', { search: '?lang=en' });
    try {
      await registerAll();
      const { ENGINES, engineById, pageChoices } = await import('../src/data/engines.ts');
      const { articleHtml } = await import('../src/ui/article.ts');
      const { buildEngine } = await import('../src/engine/kinematics.ts');
      const { PARAM_GROUPS } = await import('../src/ui/designer/params.ts');
      const { designFromSpec, ODD_PRESETS } = await import('../src/designer/presets.ts');
      const { diagnose } = await import('../src/designer/diagnostics.ts');
      const { evaluate } = await import('../src/designer/physics.ts');
      const { assessReliability } = await import('../src/designer/reliability.ts');
      const clean = (text: string, where: string): void => {
        expect(CYRILLIC.test(text), `${where}: ${text.match(/.{0,40}[\u0400-\u04FF].{0,40}/)?.[0]}`).toBe(false);
      };
      for (const page of ENGINES) {
        for (const choice of pageChoices(page.id)) {
          const spec = engineById(choice.id)!;
          // A link to a source may have any address, the text around it may not.
          clean(articleHtml(buildEngine(spec)).replace(/href="[^"]*"/g, ''), choice.id);
          clean(spec.title + spec.example, choice.id);
          const design = { ...designFromSpec(spec), factory: null };
          const perf = evaluate(design);
          clean(JSON.stringify(diagnose(design, perf)), `${choice.id} diagnoses`);
          clean(JSON.stringify(assessReliability(design, perf).items.map((i) => [i.name, i.detail, i.failure, i.fix])), `${choice.id} limits`);
        }
      }
      for (const preset of ODD_PRESETS) {
        const design = preset.design();
        const perf = evaluate(design);
        clean(preset.name + preset.note, preset.id);
        clean(JSON.stringify(diagnose(design, perf)), `${preset.id} diagnoses`);
      }
      for (const group of PARAM_GROUPS) {
        clean(group.title + group.intro, group.id);
        for (const param of group.params) clean(param.label + param.help, param.key);
      }
    } finally {
      vi.unstubAllGlobals();
      vi.resetModules();
    }
  });
});

describe('the catalogues and their tables «All …» running in English', () => {
  it('have no Ukrainian left', async () => {
    vi.resetModules();
    vi.stubGlobal('location', { search: '?lang=en' });
    try {
      await registerAll();
      const { SECTIONS } = await import('../src/shell/registry.ts');
      const { catalogueBodyHtml, catalogueHeadHtml } = await import('../src/shell/catalogue-table.ts');
      const { foundHtml, tableToolsHtml } = await import('../src/shell/table-search.ts');
      const tables: Record<string, string> = {};
      for (const entry of SECTIONS) {
        const catalogue = await entry.catalogue();
        const words = catalogue.words;
        const data = await catalogue.table();
        const items = catalogue.items().flatMap((item) => [item.title(), item.short?.() ?? '', item.group?.() ?? '', ...item.variants.map((v) => v.title())]);
        tables[entry.id] = [catalogue.types({ n: 1, of: 2 }), catalogueHeadHtml(words, catalogue.count()), tableToolsHtml(data), foundHtml([], 'x', null), catalogueBodyHtml(data, null), ...Object.values(words).map((word) => word()), ...items].join(' ');
      }
      for (const [name, html] of Object.entries(tables)) {
        const text = html.replace(/href="[^"]*"/g, '');
        expect(CYRILLIC.test(text), `${name}: ${text.match(/.{0,40}[\u0400-\u04FF].{0,40}/)?.[0]}`).toBe(false);
      }
      expect(tables.gearboxes).toContain('All transmissions');
    } finally {
      vi.unstubAllGlobals();
      vi.resetModules();
    }
  });
});

describe('the gearbox catalogue running in English', () => {
  it('has no Ukrainian left in any record', async () => {
    vi.resetModules();
    vi.stubGlobal('location', { search: '?lang=en' });
    try {
      await registerAll();
      const { ALL_GEARBOXES } = await import('../src/data/gearboxes.ts');
      for (const record of ALL_GEARBOXES) expect(CYRILLIC.test(JSON.stringify(record)), record.id).toBe(false);
    } finally {
      vi.unstubAllGlobals();
      vi.resetModules();
    }
  });

  it('has no Ukrainian left in any page article', async () => {
    vi.resetModules();
    vi.stubGlobal('location', { search: '?lang=en' });
    try {
      await registerAll();
      const { GEARBOX_PAGES } = await import('../src/data/gearboxes.ts');
      for (const page of GEARBOX_PAGES) if (page.article) expect(CYRILLIC.test(JSON.stringify(page.article)), page.id).toBe(false);
      expect(GEARBOX_PAGES.find((p) => p.id === 'manual-rwd')?.article?.lead).toMatch(/countershaft/);
    } finally {
      vi.unstubAllGlobals();
      vi.resetModules();
    }
  });
});
