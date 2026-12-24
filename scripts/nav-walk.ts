// Opens every item and every real example of every section's catalogue (src/shell/registry.ts) at a desktop's width, one
// after another as a visitor who clicks 'Next' does, and checks that the clicks land: ItemNav stands at one height on all
// pages of a section and its 'Next' in one place, the name is on one line, the level of types is said, and the chips of
// the real examples keep two rows with the one shown among them, a page's own chips (a car's
// systems) one, which they keep when opened. The suite runs without a browser, so this is run by hand on a change of the
// title block, beside ux-walk.ts.
//
//   npx vite --port 5200 --strictPort &
//   node scripts/nav-walk.ts [--url http://127.0.0.1:5200/] [--port 9300] [--size 1440x900] [--lang uk] [section...]

import { registerHooks } from 'node:module';
import { join, resolve } from 'node:path';
import { SECTIONS } from '../src/shell/registry.ts';
import { launchChrome, openTab, sleep } from './cdp.ts';
import { phoneLayout } from '../src/shell/phone.ts';

// A catalogue's module may reach a widget that brings its styles (car-designer/title.ts); Node has none to load.
registerHooks({ load: (url, context, next) => (url.endsWith('.css') ? { format: 'module', source: '', shortCircuit: true } : next(url, context)) });

const options = { url: 'http://127.0.0.1:5200/', port: 0, chrome: process.env.CHROME ?? 'google-chrome', size: '1440x900', lang: 'uk' };
const wanted: string[] = [];
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  const key = argv[i]!.replace(/^--/, '') as keyof typeof options;
  if (!argv[i]!.startsWith('--')) wanted.push(argv[i]!);
  else if (!(key in options) || argv[i + 1] === undefined) throw new Error(`Unknown option or no value: ${argv[i]}`);
  else Object.assign(options, { [key]: key === 'port' ? Number(argv[++i]) : argv[++i] });
}
const [width, height] = options.size.split('x').map(Number) as [number, number];

interface Shown {
  h1: string;
  h1Lines: number;
  cut: boolean;
  navTop: number;
  nextLeft: number;
  types: string;
  chipRows: number;
  /** Lines of a page's own chips (PageAction.chips), 0 without them. */
  ownRows: number;
  /** How much taller the title block gets when those are opened, px: they lie over the stage and take none of its height. */
  ownGrows: number;
  /** A neighbour's name wider than its button. */
  stepCut: boolean;
  /** A row of chips without the current one in sight. */
  lost: boolean;
}

const PROBE = `(() => {
  const el = (s) => document.querySelector('#title-shared ' + s);
  const at = (e) => e.getBoundingClientRect();
  const h1 = el('h1'), nav = el('.item-nav'), next = el('.item-next');
  if (!h1 || !nav) return null;
  const own = [...document.querySelectorAll('.action-chips .chip')].filter((c) => !c.hidden);
  const chips = [...document.querySelectorAll('.variant-chips .chip')].filter((c) => !c.hidden);
  const more = document.querySelector('.action-chips [data-chip-more]:not([hidden])'), block = document.querySelector('.engine-name');
  const height = () => at(block).height, folded = height();
  const ownRows = new Set(own.map((c) => Math.round(at(c).top))).size;
  more?.click();
  const ownGrows = Math.round(height() - folded);
  more?.click();
  return {
    ownGrows, h1: h1.textContent, h1Lines: Math.round(at(h1).height / parseFloat(getComputedStyle(h1).lineHeight)), cut: h1.scrollWidth > h1.clientWidth + 1,
    navTop: Math.round(at(nav).top * 10) / 10, nextLeft: next ? Math.round(at(next).left) : -1, types: el('.item-types')?.textContent ?? '',
    stepCut: [...document.querySelectorAll('.item-short')].some((s) => { const b = s.parentElement; const r = document.createRange(); r.selectNodeContents(b); const t = at(r), o = at(b); return b.scrollWidth > b.clientWidth || t.left < o.left || t.right > o.right; }),
    ownRows,
    chipRows: new Set(chips.map((c) => Math.round(at(c).top))).size, lost: chips.length > 0 && !chips.some((c) => c.hasAttribute('aria-current')),
  };
})()`;

const profile = join(resolve(import.meta.dirname, '..'), '.tmp', `nav-walk-${process.pid}`);
const browser = await launchChrome(options.chrome, profile, options.port);
let failed = 0;
try {
  for (const entry of SECTIONS) {
    if (wanted.length && !wanted.includes(entry.id)) continue;
    const items = (await entry.catalogue()).items();
    const pages = [...new Set(items.flatMap((item) => [item.href, ...item.variants.map((v) => v.href)]))];
    const tab = await openTab(browser.cdp);
    const read = async (): Promise<Shown | null> => (await tab.send<{ result: { value?: Shown | null } }>('Runtime.evaluate', { expression: PROBE, returnByValue: true })).result.value ?? null;
    await tab.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: phoneLayout(width, height) });
    await tab.send('Page.navigate', { url: new URL(`?lang=${options.lang}${pages[0]}`, options.url).href });
    for (let i = 0; i < 100 && !(await read()); i++) await sleep(250);
    await sleep(2000);
    let first: Shown | null = null;
    const faultsOf = (shown: Shown | null): string[] => {
      if (!shown) return ['no title block'];
      const faults: string[] = [];
      if (first && shown.navTop !== first.navTop) faults.push(`ItemNav at ${shown.navTop}, not ${first.navTop}`);
      if (first && shown.nextLeft !== first.nextLeft) faults.push(`«Next» at ${shown.nextLeft}, not ${first.nextLeft}`);
      if (shown.h1Lines !== 1) faults.push(`h1 on ${shown.h1Lines} lines`);
      if (shown.cut) faults.push(`h1 cut: ${shown.h1}`);
      if (shown.stepCut) faults.push('a neighbour’s name cut on its button');
      if (!shown.types) faults.push('no line of types');
      if (shown.chipRows > 2) faults.push(`${shown.chipRows} rows of chips`);
      if (shown.ownRows > 1) faults.push(`${shown.ownRows} rows of the page’s own chips`);
      if (shown.ownGrows) faults.push(`the page’s own chips, opened, push the page ${shown.ownGrows}px down`);
      if (shown.lost) faults.push('the example shown is folded away');
      return faults;
    };
    for (const page of pages) {
      await tab.send('Runtime.evaluate', { expression: `location.hash = ${JSON.stringify(page)}` });
      await sleep(250);
      let shown = await read();
      let faults = faultsOf(shown);
      // The page may still be coming: what is wrong must stay wrong.
      for (let i = 0; i < 30 && faults.length; i++) {
        await sleep(500);
        shown = await read();
        faults = faultsOf(shown);
      }
      first ??= shown;
      if (faults.length) {
        failed++;
        console.log(`FAIL ${page}: ${faults.join('; ')}`);
      }
    }
    for (const error of tab.errors) console.log(`FAIL ${entry.id}: ${error.slice(0, 300)}`);
    failed += tab.errors.length;
    console.log(`${entry.id}: ${pages.length} pages, ItemNav at ${first?.navTop}, «Next» at ${first?.nextLeft}, ${first?.types}`);
    await tab.close();
  }
} finally {
  browser.stop();
}
process.exitCode = failed ? 1 : 0;
