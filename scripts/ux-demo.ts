// The room of an open demonstration (src/shell/demo-room.ts), for ux-walk.ts: every step of the card is walked with its
// Next, and at each the step's words must stand in sight over the card's buttons without scrolling (three lines of them on
// a phone held sideways), under the page's name and over the dash, with the right panel and the first visit's hint away;
// on a computer nothing of the card scrolls, a lab's controls neither. The model keeps a strip of the stage, and whatever
// control the step's words name in «…» is in reach with the card open. Closed, the card must give the title's rows, the
// dash and the model's place back. Returns what is wrong, in words.

import { LOW_WIDTH, PHONE_HEIGHT, PHONE_QUERY, phoneLayout } from '../src/shell/phone.ts';
import { sleep, type openTab } from './cdp.ts';

type Tab = Awaited<ReturnType<typeof openTab>>;

interface StepRoom {
  step: string;
  last: boolean;
  /** A phone held sideways, too low for the longest steps, or for any over a dash in use: there the card may scroll. */
  sideways: boolean;
  phone: boolean;
  /** Lines of the step's words in sight, and all it has. */
  lines: number;
  of: number;
  /** How much of the card is out of sight, px. */
  over: number;
  /** The stage left to the model beside or above the card, px: its width and height. */
  stage: [number, number];
  /** The controls its words name that a visitor cannot reach now. */
  unreached: string[];
  /** The words end over the buttons at the card's foot, and begin under its head. */
  wordsFit: boolean;
  /** The card stands under the page's name and over the dash and the tools. */
  cardFits: boolean;
  panel: boolean;
  hint: boolean;
}

const STEP = `(() => {
  const shown = (el) => !!el && el.checkVisibility({ visibilityProperty: true });
  const box = (el) => el.getBoundingClientRect();
  const card = document.querySelector('#demo-card');
  const words = card.querySelector('.demo-card-text');
  const foot = card.querySelector('.demo-card-foot');
  const next = card.querySelector('[data-demo-move="next"]');
  const hit = (el) => { if (!shown(el)) return false; const b = box(el); const h = document.elementFromPoint((b.left + b.right) / 2, (b.top + b.bottom) / 2); return !!h && (el.contains(h) || h.closest('label') === el); };
  const within = (el, sel) => el.closest(sel);
  // A control waits behind its button (a tool's menu, a panel), scrolls into sight where it stands, or is in sight.
  const reach = (el) => {
    const group = within(el, '.tool-group');
    if (group && !shown(el)) return hit(group.querySelector('.tool-menu-open'));
    const panel = within(el, '.results-panel');
    if (panel) return panel.classList.contains('closed') ? hit(document.querySelector('#results-open')) : shown(panel);
    if (within(el, '#panel')) return hit(document.querySelector('#panel-open')) || hit(document.querySelector('#panel-toggle-closed'));
    return hit(el) || (shown(el) && !!within(el, '.demo-card, .dash, .cylinder-dash'));
  };
  const said = (text) => (text || '').replace(/[▾▴⋯‹›]/g, '').replace(/\\s+/g, ' ').trim().toLowerCase();
  const names = [...card.querySelector('.demo-card-text').textContent.matchAll(/[«“]([^»”]+)[»”]/g)].map((m) => m[1]);
  const controls = [...document.querySelectorAll('button, a[href], label, summary, .results-panel :is(h2, h3), #results-open, #panel-open')].filter((el) => !el.closest('[data-section-away], [data-gbx-page-away], [data-brk-away], #home'));
  const unreached = names.filter((name) => { const named = controls.filter((el) => said(el.textContent) === said(name)); return named.length > 0 && !named.some(reach); });
  const line = parseFloat(getComputedStyle(words).lineHeight);
  const tools = box(document.querySelector('.tool-row'));
  const dash = [...document.querySelectorAll('.dash, .cylinder-dash')].find(shown);
  const phone = matchMedia('${PHONE_QUERY}').matches;
  const sideways = matchMedia('(max-height: ${PHONE_HEIGHT}px) and (min-width: ${LOW_WIDTH}px)').matches;
  // On a phone held sideways the name is in the top bar, and the card stands right under it.
  const name = box(document.querySelector(sideways ? '.topbar' : '.engine-name'));
  // A tall card has the tool row beside it, and reaches down to the dash.
  const floor = !phone && tools.left < box(card).right ? tools.top : dash ? box(dash).top : innerHeight;
  return {
    step: (card.querySelector('.demo-card-title').textContent || '').trim(),
    sideways,
    phone,
    lines: (Math.min(box(words).bottom, box(foot).top) - box(words).top) / line,
    of: Math.round(box(words).height / line),
    over: card.scrollHeight - card.clientHeight,
    stage: box(card).width >= innerWidth - 1 ? [innerWidth, tools.top - name.bottom] : [innerWidth - box(card).right, floor - name.bottom],
    unreached,
    last: !next || next.disabled || !shown(next),
    wordsFit: card.scrollTop === 0 && box(words).bottom <= box(foot).top + 1 && box(words).top >= box(card).top,
    cardFits: box(card).top >= name.bottom - 1 && box(card).bottom <= floor + 1,
    panel: !document.querySelector('#panel').classList.contains('closed'),
    hint: shown(document.querySelector('.parts-callout')),
  };
})()`;

const CLOSED = `(() => ({
  open: !document.querySelector('#demo-card').hidden,
  nav: !!document.querySelector('.item-nav'),
  button: !!document.querySelector('[data-action="demos"]'),
  dash: parseFloat(getComputedStyle(document.body).getPropertyValue('--dash-h')),
}))()`;

/** The room the shell has framed the model in (Stage.resize). */
const FRAMED = 'window.__app.stage.insets';

/** The least of the stage a card leaves the model, px: beside it, or over a sheet. */
const MODEL_ROOM = 100;

async function read<T>(tab: Tab, expression: string): Promise<T | null> {
  const { result } = await tab.send<{ result: { value?: T } }>('Runtime.evaluate', { expression, returnByValue: true });
  return result.value ?? null;
}

const press = (tab: Tab, move: string): Promise<unknown> => tab.send('Runtime.evaluate', { expression: `document.querySelector('[data-demo-move="${move}"]')?.click()` });

/** Walks the open demonstration's steps and closes it. More steps than any has would be a Next that never ends. */
export async function walkDemo(tab: Tab, [width, height]: [number, number]): Promise<string[]> {
  const wrong: string[] = [];
  for (let i = 0; i < 20; i++) {
    const at = await read<StepRoom>(tab, STEP);
    if (!at) return [...wrong, 'no demonstration card to walk'];
    const name = `step ${i + 1} «${at.step}»`;
    if (!at.wordsFit && !at.sideways) wrong.push(`${name}: its words do not fit the card`);
    if (at.lines < Math.min(3, at.of) - 0.05) wrong.push(`${name}: ${at.lines.toFixed(1)} of its ${at.of} lines in sight`);
    if (!at.phone && at.over > 2) wrong.push(`${name}: ${at.over}px of the card are out of sight`);
    if (Math.min(...at.stage) < MODEL_ROOM) wrong.push(`${name}: ${at.stage.map(Math.round).join('×')}px are left to the model`);
    if (at.unreached.length) wrong.push(`${name}: it names ${at.unreached.map((c) => `«${c}»`).join(', ')}, out of reach with the card open`);
    if (!at.cardFits) wrong.push(`${name}: the card runs over the title, the tools or the dash`);
    if (at.panel) wrong.push(`${name}: the right panel is open`);
    if (at.hint) wrong.push(`${name}: the first visit's hint is over the stage`);
    if (at.last) break;
    await press(tab, 'next');
    await sleep(700);
  }
  await press(tab, 'close');
  await sleep(500);
  const after = await read<{ open: boolean; nav: boolean; button: boolean; dash: number }>(tab, CLOSED);
  if (!after || after.open) wrong.push('«Закрити» does not close the card');
  else if (!after.nav || !after.button) wrong.push("the title's rows do not come back once the card is closed");
  else if (!after.dash) wrong.push('the dash does not come back once the card is closed');
  // Laid out once more, the page frames the model where it stood already.
  type Insets = Record<'left' | 'right' | 'top' | 'bottom', number>;
  const framed = await read<Insets>(tab, FRAMED);
  const mobile = phoneLayout(width, height);
  for (const h of [height - 1, height]) {
    await tab.send('Emulation.setDeviceMetricsOverride', { width, height: h, deviceScaleFactor: 1, mobile });
    await sleep(300);
  }
  const again = await read<Insets>(tab, FRAMED);
  if (framed && again && (['left', 'right', 'top', 'bottom'] as const).some((side) => Math.abs(framed[side] - again[side]) > 1)) wrong.push(`the model is framed for another room once the card is closed: ${JSON.stringify(framed)}, then ${JSON.stringify(again)}`);
  return wrong;
}
