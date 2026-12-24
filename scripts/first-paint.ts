// What a visitor on a slow connection sees and when: opens pages of the built site in headless Chrome over a throttled
// network, a slow processor and an empty cache, and writes down the first paint, the moment a name, the page's own name
// and its text can be read, the moment the 3D is on the screen, and how much the layout jumped on the way (CLS).
//
//   npm run build && npx vite preview --port 5300 --strictPort &
//   node scripts/first-paint.ts --url http://127.0.0.1:5300/ [--port 9310] [--runs 3] [--lang en] [#/how ...]
//
// Options: --json <file> (every run, with its waterfall)   --net 1600,400   --sizes 1440x900,390x844
//          --shots <ms,ms,...> (screenshots at those moments, into --out)   --out .tmp/first-paint   --waterfall
// Times are ms from the navigation's start, the median of the runs. A machine busy with other work makes them longer, so
// compare two builds measured one right after the other.

import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { launchChrome, openTab, sleep, type Cdp } from './cdp.ts';

const REPO = resolve(import.meta.dirname, '..');

/** Kbit/s and the round trip that goes with it, ms. */
const LATENCY: Record<string, number> = { 1600: 150, 400: 400 };

const args = process.argv.slice(2);
const option = (name: string, fallback: string): string => {
  const at = args.indexOf(name);
  return at < 0 ? fallback : args.splice(at, 2)[1]!;
};
const flag = (name: string): boolean => {
  const at = args.indexOf(name);
  if (at >= 0) args.splice(at, 1);
  return at >= 0;
};
const url = option('--url', 'http://127.0.0.1:5300/');
const port = Number(option('--port', '9310'));
const runs = Number(option('--runs', '3'));
const lang = option('--lang', 'uk');
const json = option('--json', '');
const nets = option('--net', '1600,400').split(',');
const sizes = option('--sizes', '1440x900,390x844').split(',').map((s) => s.split('x').map(Number) as [number, number]);
const shots = option('--shots', '').split(',').filter(Boolean).map(Number);
const out = resolve(option('--out', join(REPO, '.tmp', 'first-paint')));
const chrome = option('--chrome', process.env.CHROME ?? 'google-chrome');
const waterfall = flag('--waterfall');
const pages = args.length ? args : ['#/', '#/how', '#/engines/v8-cross', '#/car/bmw-m3-e30', '#/suspensions'];

/** Runs in the page before its own code: looks at every frame until the 3D stands. */
const PROBE = `(() => {
  const seen = (window.__paint = { fcp: null, name: null, text: null, model: null, cls: 0, shifts: [], names: [] });
  const now = () => Math.round(performance.now());
  new PerformanceObserver((list) => { for (const e of list.getEntries()) if (e.name === 'first-contentful-paint') seen.fcp = Math.round(e.startTime); }).observe({ type: 'paint', buffered: true });
  new PerformanceObserver((list) => {
    for (const e of list.getEntries()) {
      if (e.hadRecentInput) continue;
      seen.cls += e.value;
      seen.shifts.push({ at: Math.round(e.startTime), value: +e.value.toFixed(4), of: e.sources.slice(0, 4).map((s) => (s.node?.id ? '#' + s.node.id : s.node?.className || s.node?.nodeName) + ' ' + [s.previousRect.x, s.previousRect.y, s.previousRect.width, s.previousRect.height, '>', s.currentRect.x, s.currentRect.y, s.currentRect.width, s.currentRect.height].map((n) => (typeof n === 'number' ? Math.round(n) : n)).join(' ')) });
    }
  }).observe({ type: 'layout-shift', buffered: true });
  const inSight = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4 || r.bottom <= 0 || r.right <= 0 || r.top >= innerHeight || r.left >= innerWidth) return false;
    return el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  };
  // A frame's callbacks run before it is drawn, and the drawing may wait seconds for the graphics card: what a frame finds
  // counts from the start of the next one, when it is on the screen.
  let found = [];
  const once = (key) => { if (seen[key] === null) found.push(() => (seen[key] ??= now())); };
  const look = () => {
    for (const drawn of found.splice(0)) drawn();
    const h1 = [...document.querySelectorAll('h1')].find((el) => el.textContent.trim().length > 1 && inSight(el));
    if (h1) {
      const name = h1.textContent.trim();
      once('name');
      if (name !== last) { last = name; found.push(() => seen.names.push({ at: now(), name })); }
    }
    if (seen.text === null) {
      let chars = 0;
      for (const p of document.querySelectorAll('p, li, dt, dd')) if (inSight(p)) chars += p.textContent.trim().length;
      if (chars >= 200) once('text');
    }
    const info = window.__app?.stage?.renderer?.info?.render;
    if (info && info.triangles > 5000) once('model');
    requestAnimationFrame(look);
  };
  let last = '';
  requestAnimationFrame(look);
})()`;

interface Seen {
  fcp: number | null;
  name: number | null;
  text: number | null;
  model: number | null;
  cls: number;
  shifts: Array<{ at: number; value: number; of: string[] }>;
  names: Array<{ at: number; name: string }>;
}
interface Line {
  file: string;
  start: number;
  end: number;
  kb: number;
}
interface Result extends Seen {
  page: string;
  net: string;
  size: string;
  /** The page's own name: the last the title settled on. */
  own: number | null;
  kb: number;
  files: Line[];
  errors: string[];
}

async function visit(cdp: Cdp, page: string, net: string, [width, height]: [number, number], first: boolean): Promise<Result> {
  const tab = await openTab(cdp);
  const { send } = tab;
  const size = `${width}x${height}`;
  await send('Network.enable');
  await send('Network.setCacheDisabled', { cacheDisabled: true });
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 600 });
  if (width < 600) await send('Emulation.setTouchEmulationEnabled', { enabled: true });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: PROBE });
  await send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const throughput = (Number(net) * 1000) / 8;
  await send('Network.emulateNetworkConditions', { offline: false, latency: LATENCY[net] ?? 150, downloadThroughput: throughput, uploadThroughput: throughput });
  const target = new URL(url);
  target.searchParams.set('lang', lang);
  target.hash = page.replace(/^#/, '');
  const began = Date.now();
  await send('Page.navigate', { url: target.href });
  const taken = [...shots];
  const evaluate = async <T>(expression: string): Promise<T> => (await send<{ result: { value: T } }>('Runtime.evaluate', { expression, returnByValue: true })).result.value;
  const limit = began + 90_000;
  const isHome = page === '#/';
  let settled = 0;
  while (Date.now() < limit) {
    if (first && taken.length && Date.now() - began >= taken[0]!) {
      const at = taken.shift()!;
      const { data } = await send<{ data: string }>('Page.captureScreenshot', { format: 'png' });
      writeFileSync(join(out, `${page.replace(/\W+/g, '-').replace(/^-|-$/g, '') || 'home'}-${net}-${size}-${at}.png`), Buffer.from(data, 'base64'));
    }
    const seen = await evaluate<Seen | undefined>('window.__paint');
    if (seen && (isHome ? seen.text !== null : seen.model !== null) && (settled ||= Date.now()) && Date.now() - settled > 2500 && !taken.length) break;
    await sleep(80);
  }
  const seen = await evaluate<Seen>('window.__paint');
  const files = await evaluate<Line[]>(`performance.getEntriesByType('resource').map((e) => ({ file: e.name.split('/').at(-1), start: Math.round(e.startTime), end: Math.round(e.responseEnd), kb: +(e.transferSize / 1000).toFixed(1) }))`);
  await tab.close();
  const kb = files.filter((f) => seen.model === null || f.start < seen.model).reduce((sum, f) => sum + f.kb, 0);
  return { page, net, size, ...seen, own: seen.names.at(-1)?.at ?? null, kb: Math.round(kb), files, errors: tab.errors };
}

const median = (values: Array<number | null>): number | null => {
  const known = values.filter((v) => v !== null).sort((a, b) => a - b);
  return known.length ? known[Math.floor((known.length - 1) / 2)]! : null;
};
const seconds = (ms: number | null): string => (ms === null ? '—' : (ms / 1000).toFixed(1)).padStart(6);

mkdirSync(out, { recursive: true });
const browser = await launchChrome(chrome, join(REPO, '.tmp', `first-paint-profile-${port}`), port);
const all: Result[] = [];
try {
  console.log(`${'page'.padEnd(26)}${'kbit/s'.padStart(7)} ${'screen'.padEnd(9)} paint   name    own   text     3D    CLS   kB`);
  for (const page of pages) {
    for (const net of nets) {
      for (const size of sizes) {
        const mine: Result[] = [];
        for (let i = 0; i < runs; i++) mine.push(await visit(browser.cdp, page, net, size, i === 0));
        all.push(...mine);
        const of = (key: 'fcp' | 'name' | 'own' | 'text' | 'model'): string => seconds(median(mine.map((r) => r[key])));
        const cls = Math.max(...mine.map((r) => r.cls)).toFixed(3);
        console.log(`${page.padEnd(26)}${net.padStart(7)} ${size.join('x').padEnd(9)}${of('fcp')} ${of('name')} ${of('own')} ${of('text')} ${of('model')}  ${cls} ${String(mine[0]!.kb).padStart(4)}`);
        for (const error of new Set(mine.flatMap((r) => r.errors))) console.log(`    ${error}`);
        if (waterfall) for (const f of mine[0]!.files) console.log(`    ${String(f.start).padStart(6)} ${String(f.end).padStart(6)} ${f.kb.toFixed(1).padStart(6)} ${f.file}`);
      }
    }
  }
} finally {
  browser.stop();
  if (json) writeFileSync(json, JSON.stringify(all, null, 1));
}
