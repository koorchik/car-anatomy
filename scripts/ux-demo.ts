// The room of an open demonstration (src/shell/demo-room.ts), for ux-walk.ts: every step of the card is walked with its
// Next, and at each the step's words must stand in sight over the card's buttons without scrolling, under the page's
// name and over the dash, with the right panel and the first visit's hint away; closed, the card must give the title's
// rows and the dash back. Returns what is wrong, in words.

import { LOW_WIDTH, PHONE_HEIGHT, PHONE_QUERY } from '../src/shell/phone.ts';
import { sleep, type openTab } from './cdp.ts';

type Tab = Awaited<ReturnType<typeof openTab>>;

interface StepRoom {
  step: string;
  last: boolean;
  /** A phone held sideways, too low for the longest steps, or for any over a dash in use: there the card may scroll. */
  sideways: boolean;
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
  const dash = [...document.querySelectorAll('.dash, .cylinder-dash')].find(shown);
  const phone = matchMedia('${PHONE_QUERY}').matches;
  const sideways = matchMedia('(max-height: ${PHONE_HEIGHT}px) and (min-width: ${LOW_WIDTH}px)').matches;
  // On a phone held sideways the name is in the top bar, and the card stands right under it.
  const name = box(document.querySelector(sideways ? '.topbar' : '.engine-name'));
  const floor = !phone ? box(document.querySelector('.tool-row')).top : dash ? box(dash).top : innerHeight;
  return {
    step: (card.querySelector('.demo-card-title').textContent || '').trim(),
    sideways,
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

async function read<T>(tab: Tab, expression: string): Promise<T | null> {
  const { result } = await tab.send<{ result: { value?: T } }>('Runtime.evaluate', { expression, returnByValue: true });
  return result.value ?? null;
}

const press = (tab: Tab, move: string): Promise<unknown> => tab.send('Runtime.evaluate', { expression: `document.querySelector('[data-demo-move="${move}"]')?.click()` });

/** Walks the open demonstration's steps and closes it. More steps than any has would be a Next that never ends. */
export async function walkDemo(tab: Tab): Promise<string[]> {
  const wrong: string[] = [];
  for (let i = 0; i < 20; i++) {
    const at = await read<StepRoom>(tab, STEP);
    if (!at) return [...wrong, 'no demonstration card to walk'];
    const name = `step ${i + 1} «${at.step}»`;
    if (!at.wordsFit && !at.sideways) wrong.push(`${name}: its words do not fit the card`);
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
  return wrong;
}
