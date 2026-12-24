// What a finger does to a page on a phone, for ux-walk.ts: a swipe over a designer's parameters scrolls them and leaves
// the design alone wherever it begins, while a drag along a slider still sets it (src/shell/touch-sliders.ts); and the
// tap that opens a system's card on the car presses nothing that the card has moved under the finger
// (src/shell/part-ui.ts). Real touches through the DevTools protocol: a synthetic event would not make the browser
// scroll, take the pointer, or click after a tap. Both return what is wrong, in words.

import { sleep, type openTab } from './cdp.ts';

type Tab = Awaited<ReturnType<typeof openTab>>;

async function read<T>(tab: Tab, expression: string): Promise<T | null> {
  const { result } = await tab.send<{ result: { value?: T } }>('Runtime.evaluate', { expression, returnByValue: true });
  return result.value ?? null;
}

/** One finger down at the first point, along the line and up at the last. */
async function finger(tab: Tab, from: [number, number], to: [number, number] = from): Promise<void> {
  const at = (type: string, points: Array<[number, number]>): Promise<unknown> => tab.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y]) => ({ x, y })) });
  await tab.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await at('touchStart', [from]);
  await sleep(40);
  const steps = from === to ? 0 : 12;
  for (let i = 1; i <= steps; i++) {
    await at('touchMove', [[from[0] + ((to[0] - from[0]) * i) / steps, from[1] + ((to[1] - from[1]) * i) / steps]]);
    await sleep(16);
  }
  await at('touchEnd', []);
}

interface Slider {
  name: string;
  value: string;
  x: number;
  y: number;
  /** Sideways from there, still on the slider, px. */
  along: number;
}

/** The panel's sliders in reach of a swipe up, a finger's place on each far from its thumb. */
const SLIDERS = `[...document.querySelectorAll('#panel input[type="range"]')].flatMap((el, i) => {
  const r = el.getBoundingClientRect();
  const x = r.left + r.width * ((el.value - el.min) / (el.max - el.min) > 0.5 ? 0.15 : 0.85);
  const y = r.top + r.height / 2;
  el.dataset.walk = i;
  if (el.disabled || r.width < 80 || y < 200 || document.elementFromPoint(x, y) !== el) return [];
  return [{ name: String(i), value: el.value, x, y, along: x > r.left + r.width / 2 ? -r.width * 0.3 : r.width * 0.3 }];
})`;

/** The address and the value of one slider, after the page's delayed write of the design's code. */
async function state(tab: Tab, slider: Slider): Promise<{ hash: string; value: string } | null> {
  return read(tab, `({ hash: location.hash, value: document.querySelector('[data-walk="${slider.name}"]')?.value ?? '' })`);
}

/** With the designer's parameters open: swipes that begin on a slider, then a drag along one. */
export async function swipeParameters(tab: Tab): Promise<string[]> {
  const wrong: string[] = [];
  const next = async (): Promise<Slider | null> => {
    for (let i = 0; i < 12; i++) {
      const sliders = (await read<Slider[]>(tab, SLIDERS)) ?? [];
      const slider = sliders[sliders.length - 1];
      if (slider) return slider;
      // The rows with sliders may stand lower down.
      await read(tab, `document.querySelectorAll('#panel, #panel *').forEach((el) => { if (/auto|scroll/.test(getComputedStyle(el).overflowY)) el.scrollBy(0, 120); })`);
      await sleep(200);
    }
    return null;
  };
  for (let i = 0; i < 3; i++) {
    const slider = await next();
    if (!slider) return ['no slider among the parameters'];
    const before = await state(tab, slider);
    await finger(tab, [slider.x, slider.y], [slider.x + 4, slider.y - 160]);
    await sleep(900);
    const after = await state(tab, slider);
    if (after?.hash !== before?.hash) wrong.push('a swipe that began on a slider changed the design');
    else if (after?.value !== before?.value) wrong.push(`a swipe left a slider at ${after?.value}, not ${before?.value}`);
  }
  const slider = await next();
  if (slider) {
    const before = await state(tab, slider);
    await finger(tab, [slider.x, slider.y], [slider.x + slider.along, slider.y + 3]);
    await sleep(900);
    if ((await state(tab, slider))?.hash === before?.hash) wrong.push('a drag along a slider changed nothing');
  }
  return wrong;
}

/** Where the car's parts will have the row of tools over them once a system's card is open; the engine's first. */
const UNDER_THE_ROW = `(() => {
  const row = document.querySelector('[data-region="tool-row"]').getBoundingClientRect();
  const bottom = innerHeight - Math.min(innerHeight * 0.42, 320) - 6;
  const points = [];
  for (let y = bottom - 8; y > bottom - row.height + 4; y -= 8) {
    for (let x = 24; x < 340; x += 8) {
      const part = __app.stage.pick(x, y);
      if (part && document.elementFromPoint(x, y)?.id === 'stage') points.push({ x, y, engine: part.system === 'engine' });
    }
  }
  return points.find((p) => p.engine) ?? points[0] ?? null;
})()`;

/** On the car's overview: the first tap names a system, the second opens its card, and nothing else is pressed. */
export async function tapSystem(tab: Tab): Promise<string[]> {
  // The orbit runs out for about a second: a point taken meanwhile has another part under it by the second tap.
  await read(tab, '__app.stage.setOrbit(false)');
  await sleep(1500);
  const at = await read<{ x: number; y: number }>(tab, UNDER_THE_ROW);
  if (!at) return ['no part of the car stands where the row of tools comes'];
  await read(tab, `(() => { window.__clicked = []; addEventListener('click', (e) => { if (e.target.id !== 'stage') __clicked.push(e.target.id || e.target.className || e.target.tagName); }, true); })()`);
  await finger(tab, [at.x, at.y]);
  await sleep(600);
  await finger(tab, [at.x, at.y]);
  await sleep(1000);
  const now = await read<{ focus: boolean; menu: string | null; clicked: string[]; over: boolean }>(
    tab,
    `(() => {
      const r = document.querySelector('[data-region="tool-row"]').getBoundingClientRect();
      return { focus: /[?&]focus=/.test(location.hash), menu: document.querySelector('.tool-group.open')?.dataset.group ?? null, clicked: __clicked, over: r.top < ${at.y} && r.bottom > ${at.y} };
    })()`,
  );
  const wrong: string[] = [];
  if (!now?.focus) wrong.push("the second tap on the car opened no system's card");
  else if (!now.over) wrong.push('the row of tools did not come under the finger: the walk taps elsewhere now');
  if (now?.menu) wrong.push(`the tap on the car opened the menu «${now.menu}»`);
  if (now?.clicked.length) wrong.push(`the tap on the car also pressed ${now.clicked.join(', ')}`);
  return wrong;
}
