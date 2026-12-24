// Walks every ordered pair of screens by the address alone, as a visitor who goes from section to section, and compares
// each arrival with a fresh load of the same address: the dash's height, how far down both side panels reach, whether
// they are open, where the tool row stands, the right panel's heading and the page's h1. What a section leaves behind in
// the shell's shared places shows here and nowhere else: a page alone in a tab is always right. For ux-walk.ts --pairs.

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { openTab, sleep, type Browser } from './cdp.ts';
import { phoneLayout } from '../src/shell/phone.ts';

/** A page of each kind each section has: its catalogue, its designer and its tools, by the ids of ux-walk.ts. And
 * the lift, under another car than the overview's: a mode with a dash, left for a car without one. */
export const PAIR_SCREENS = [
  'eng', 'eng-designer', 'sump', 'cylinder',
  'gbx-manual-rwd', 'gbx-automatic', 'gbx-designer',
  'drv-compare', 'drv-pair', 'drv-mr', 'drv-designer',
  'susp-macpherson', 'susp-designer',
  'ty-compare',
  'brk-fixed', 'brk-stop',
  'car', 'car-lift', 'car-lap', 'car-designer', 'how',
];

export interface PairScreen {
  id: string;
  hash: string;
}

/** What a page's shared places measure. Lengths in px from the window's top, null for what is not on the page. */
interface Places {
  ready: boolean;
  h1: string;
  dash: string;
  right: number | null;
  left: number | null;
  tools: number | null;
  heading: string;
}

const PROBE = `(() => {
  const shown = (el) => !!el && (typeof el.checkVisibility === 'function' ? el.checkVisibility() : el.offsetParent !== null);
  const text = (el) => (el?.textContent ?? '').replace(/\\s+/g, ' ').trim();
  const side = (el) => (shown(el) && !el.classList.contains('closed') ? Math.round(el.getBoundingClientRect().bottom) : null);
  const row = document.querySelector('[data-region="tool-row"]');
  const all = [...document.querySelectorAll('.item-all, #open-table')].find((el) => !el.hidden && el.textContent.trim());
  const h1 = text([...document.querySelectorAll('h1')].find(shown));
  return {
    ready: !!window.__app && !!h1 && !!all,
    h1,
    dash: getComputedStyle(document.body).getPropertyValue('--dash-h').trim(),
    right: side(document.querySelector('#panel')),
    left: side(document.querySelector('.results-panel')),
    tools: shown(row) ? Math.round(row.getBoundingClientRect().top) : null,
    heading: text(document.querySelector('#panel-title')),
  };
})()`;

const NAMES: Record<Exclude<keyof Places, 'ready'>, string> = {
  h1: 'h1',
  dash: '--dash-h',
  right: 'right panel bottom',
  left: 'left panel bottom',
  tools: 'tool row top',
  heading: 'right panel heading',
};

/** What differs from the fresh page, in words; a length may be a pixel off. */
function differences(fresh: Places, now: Places | null): string[] {
  if (!now) return ['the page did not answer'];
  return (Object.keys(NAMES) as Array<keyof typeof NAMES>).flatMap((key) => {
    const [a, b] = [fresh[key], now[key]];
    const same = typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) <= 1 : a === b;
    return same ? [] : [`${NAMES[key]} ${b ?? 'none'}, fresh ${a ?? 'none'}`];
  });
}

type Tab = Awaited<ReturnType<typeof openTab>>;

async function read(tab: Tab): Promise<Places | null> {
  const { result } = await tab.send<{ result: { value?: Places } }>('Runtime.evaluate', { expression: PROBE, returnByValue: true });
  return result.value ?? null;
}

const POLL_MS = 200;
/** A page has settled once it has read the same this many times running, and for as long as it took to come up at all. */
const STEADY = 8;
/** An arrival is right once it has matched the fresh page this many times running, and wrong when patience ends. */
const MATCHES = 3;
const PATIENCE_MS = 30_000;

/** The places of a page once they have stopped changing: lazy chunks, the catalogue's words, the fonts. */
async function settled(tab: Tab): Promise<Places | null> {
  let last: Places | null = null;
  let steady = 0;
  // A mode's own code (the car's lap) comes after the page is up; on a busy machine that takes as long again.
  let up = 0;
  for (let i = 0; i < 900 && steady < Math.max(STEADY, up); i++) {
    await sleep(POLL_MS);
    const now = await read(tab);
    if (!up && now?.ready) up = i;
    steady = now?.ready && last && differences(last, now).length === 0 ? steady + 1 : 0;
    last = now;
  }
  return last;
}

/** Goes to an address within the tab and waits until the page stands as a fresh one; what still differs when patience ends. */
async function arrive(tab: Tab, screen: PairScreen, fresh: Places): Promise<string[]> {
  await tab.send('Runtime.evaluate', { expression: `location.hash = ${JSON.stringify(screen.hash)}` });
  let matches = 0;
  let wrong: string[] = [];
  const until = Date.now() + PATIENCE_MS;
  while (matches < MATCHES && Date.now() < until) {
    await sleep(POLL_MS);
    wrong = differences(fresh, await read(tab));
    matches = wrong.length ? 0 : matches + 1;
  }
  return matches >= MATCHES ? [] : wrong;
}

/**
 * Every ordered pair: from one page, loaded, to each of the others and back to it, so that both a section's first mount
 * and its return are seen after every other one. After a wrong arrival the page is loaded again. Returns how many
 * arrivals were wrong; the shots of those land in `out`.
 */
export async function walkPairs(browser: Browser, options: { url: string; sizes: Array<[number, number]>; out: string }, screens: readonly PairScreen[]): Promise<number> {
  mkdirSync(options.out, { recursive: true });
  const report: Array<{ size: string; path: string; wrong: string[]; errors: string[] }> = [];
  for (const [width, height] of options.sizes) {
    const size = `${width}x${height}`;
    const load = async (screen: PairScreen): Promise<{ tab: Tab; places: Places | null }> => {
      const tab = await openTab(browser.cdp);
      await tab.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: phoneLayout(width, height) });
      await tab.send('Page.navigate', { url: new URL(`?lang=uk${screen.hash}`, options.url).href });
      return { tab, places: await settled(tab) };
    };
    const fresh = new Map<string, Places>();
    for (const screen of screens) {
      const { tab, places } = await load(screen);
      await tab.close();
      if (!places?.ready) throw new Error(`${screen.id} does not load`);
      fresh.set(screen.id, places);
      console.log(`     ${screen.id}@${size}: ${JSON.stringify(places)}`);
    }
    for (const a of screens) {
      let { tab } = await load(a);
      let retries = 2;
      for (let at = 0; at < screens.length; at++) {
        const b = screens[at]!;
        if (a === b) continue;
        let broken = false;
        let lost = false;
        for (const [path, to] of [[`${a.id} > ${b.id}`, b], [`${a.id} > ${b.id} > ${a.id}`, a]] as const) {
          const wrong = await arrive(tab, to, fresh.get(to.id)!);
          const errors = tab.errors.splice(0);
          // The machine's network came or went under the browser: nothing is said of the pages, and the pair goes again.
          lost = errors.some((e) => e.includes('ERR_NETWORK_CHANGED'));
          if (lost && retries-- > 0) break;
          report.push({ size, path, wrong, errors });
          if (!wrong.length && !errors.length) continue;
          broken = true;
          console.log(`FAIL ${path} @${size}: ${[...wrong, ...errors.slice(0, 3).map((e) => e.slice(0, 200))].join('; ')}`);
          const { data } = await tab.send<{ data: string }>('Page.captureScreenshot', { format: 'png' });
          writeFileSync(join(options.out, `${path.replaceAll(' > ', '_')}@${size}.png`), Buffer.from(data, 'base64'));
        }
        // What went wrong here must not be blamed on the next pair.
        if (broken || lost) {
          await tab.close();
          ({ tab } = await load(a));
        }
        if (lost && retries >= 0) at--;
        else retries = 2;
      }
      await tab.close();
      console.log(`     from ${a.id}@${size} to every other and back`);
    }
  }
  writeFileSync(join(options.out, 'pairs.json'), JSON.stringify(report, null, 2));
  const failed = report.filter((r) => r.wrong.length || r.errors.length).length;
  console.log(`\n${report.length - failed} of ${report.length} arrivals stand as a fresh load does; shots in ${options.out}`);
  return failed;
}
