// The strip of power of a car with both axles driven: engine → gearbox → what stands between the axles → the two axles
// → four wheels. The band of strip.ts, one node longer, that parts into two at the centre and into four at the hubs:
// the front axle's always above, as the car's nose stands first in every table here. Every width and every figure is the
// meter's (FourPowerFlow, awd-flow.ts). A pure function from the powers to SVG, for the page and the test.

import type { FourPowerFlow } from '../../../drive-layout/awd-flow.ts';
import { t } from '../../../i18n/t.ts';
import { DRIVE_OVERLAY, POWER } from '../../../scene/palette.ts';
import { kw, type StripSize, type StripWheel } from './strip.ts';

export interface FourStripLoss {
  id: 'clutch' | 'gears' | 'centre' | 'lock' | 'axles' | 'tyres';
  w: number;
}

export interface FourStrip {
  /** Engine, gearbox, centre: one band; what comes to each and what is lost past it, W. */
  trunk: Array<{ id: 'engine' | 'gearbox' | 'centre'; w: number; loss: FourStripLoss }>;
  /** What the shafts bring to the axles past their final drives, front and rear, and what their devices and the brakes take. */
  axles: [number, number];
  axleLoss: FourStripLoss;
  wheels: [StripWheel, StripWheel, StripWheel, StripWheel];
  tyreLoss: FourStripLoss;
  pushW: number;
}

const sum = (a: ArrayLike<number>): number => Array.from(a).reduce((s, v) => s + v, 0);

/** `ownLock`: a self-locking differential stands between the axles, and not a clutch. */
export function fourStrip(flow: Readonly<FourPowerFlow>, ownLock = false): FourStrip {
  const gearboxIn = flow.engineW - flow.clutchW;
  const centreIn = gearboxIn - flow.gearboxW - flow.finalDriveW;
  return {
    trunk: [
      { id: 'engine', w: flow.engineW, loss: { id: 'clutch', w: flow.clutchW } },
      { id: 'gearbox', w: gearboxIn, loss: { id: 'gears', w: flow.gearboxW + flow.finalDriveW } },
      { id: 'centre', w: centreIn, loss: { id: ownLock ? 'lock' : 'centre', w: flow.centreW } },
    ],
    axles: [flow.axleW[0]! - flow.axleFinalW[0]!, flow.axleW[1]! - flow.axleFinalW[1]!],
    axleLoss: { id: 'axles', w: flow.deviceW + sum(flow.brakeW) },
    wheels: [0, 1, 2, 3].map((k) => ({ w: flow.wheelW[k]! - flow.brakeW[k]!, slideW: flow.tyreW[k]!, pushW: flow.pushW[k]! })) as FourStrip['wheels'],
    tyreLoss: { id: 'tyres', w: sum(flow.tyreW) },
    pushW: sum(flow.pushW),
  };
}

const NODE_NAMES: Record<'engine' | 'gearbox' | 'centre' | 'axles' | 'wheels', () => string> = {
  engine: () => t('Двигун'),
  gearbox: () => t('Коробка'),
  centre: () => t('Між осями'),
  axles: () => t('Осі'),
  wheels: () => t('Колеса'),
};
const LOSS_NAMES: Record<FourStripLoss['id'], () => string> = {
  clutch: () => t('зчеплення'),
  gears: () => t('шестерні'),
  centre: () => t('муфта'),
  lock: () => t('самоблок'),
  axles: () => t('у мостах'),
  tyres: () => t('ковзання'),
};

const HEAD = 38;
const FOOT = 18;
const FOOT_STACKED = 32;
const ONE_LINE = 100;
const BAND = 0.72;
const SPLIT = 6;
const LEAST_PX = 1.5;
const NOTHING_W = 20;
const ARROW = 11;
const f1 = (v: number): string => v.toFixed(1);

/** The strip as SVG for a place of this size; `wheelNames` are the four wheels' short names, FL, FR, RL, RR. */
export function fourStripSvg(s: FourStrip, fullW: number, { width, height }: StripSize, wheelNames: readonly string[]): string {
  const span = width / 5.75;
  // Beside the switch of an axle the nodes stand too close for a loss and its name on one line.
  const stacked = span < ONE_LINE;
  const foot = height - (stacked ? FOOT_STACKED : FOOT);
  const tall = (foot - HEAD) * BAND;
  // While the car turns the engine the power runs back: the band is pale and its arrow stands at the engine.
  const back = s.trunk[0]!.w < -NOTHING_W;
  const px = (w: number): number => (w < NOTHING_W ? 0 : Math.min(tall, Math.max(LEAST_PX, (tall * w) / fullW)));
  const along = (w: number): number => px(back ? -w : w);
  const parts: string[] = [];
  const name = stacked ? 'dlp-strip-name tight' : 'dlp-strip-name';
  const text = (x: number, y: number, words: string, cls: string): void => void parts.push(`<text x="${f1(x)}" y="${f1(y)}" class="${cls}">${words}</text>`);
  const band = (d: string, color: string): void => void parts.push(`<path d="${d}" fill="${color}"${back && color === POWER ? ' class="dlp-strip-back"' : ''}/>`);
  const node = (i: number, id: keyof typeof NODE_NAMES, w: number): void => {
    parts.push(`<rect x="${f1(i * span)}" y="${HEAD - 3}" width="2" height="${f1(tall + 6)}" class="dlp-strip-node"/>`);
    text(i * span + 1, 13, NODE_NAMES[id](), name);
    text(i * span + 1, 30, t('{n} кВт', { n: kw(w) }), 'dlp-strip-kw');
  };
  const named = (x: number, loss: FourStripLoss): void => {
    const watts = `<tspan class="dlp-strip-loss">${loss.w > 50 ? '−' : ''}${kw(loss.w)}</tspan>`;
    if (stacked) text(x, height - 18, watts, 'dlp-strip-lost');
    text(x, height - 4, stacked ? LOSS_NAMES[loss.id]() : `${watts} ${LOSS_NAMES[loss.id]()}`, 'dlp-strip-lost');
  };
  /** What leaves the band past node `i`, as wide as its power, and its name on the foot. */
  const lost = (i: number, loss: FourStripLoss, under: number): void => {
    const turn = (i + 0.62) * span;
    const w = loss.w > NOTHING_W ? px(loss.w) : 0;
    if (w > 0) band(`M${f1(turn - w)} ${f1(under)}H${f1(turn)}V${f1(foot - 6)}L${f1(turn - w / 2)} ${f1(foot)}L${f1(turn - w)} ${f1(foot - 6)}Z`, DRIVE_OVERLAY.heat);
    named(i * span + 4, loss);
  };

  const axlePx = s.axles.map(along) as [number, number];
  s.trunk.forEach(({ id, w, loss }, i) => {
    const x = i * span;
    const own = along(w);
    const next = i < 2 ? Math.min(own, along(s.trunk[i + 1]!.w)) : Math.min(own, axlePx[0] + axlePx[1]);
    const turn = x + span * 0.62;
    if (own > 0) {
      if (back) {
        const from = i === 0 ? x + ARROW : x;
        band(`M${f1(from)} ${HEAD}H${f1(x + span)}V${f1(HEAD + own)}H${f1(from)}Z`, POWER);
        if (i === 0) band(`M${f1(x + 2)} ${f1(HEAD + own / 2)}L${f1(x + ARROW)} ${f1(HEAD - 4)}V${f1(HEAD + own + 4)}Z`, POWER);
      } else band(`M${f1(x)} ${HEAD}H${f1(x + span)}V${f1(HEAD + next)}H${f1(turn + 8)}L${f1(turn)} ${f1(HEAD + own)}H${f1(x)}Z`, POWER);
    }
    lost(i, loss, HEAD + Math.max(0, own - px(loss.w)));
    node(i, id, w);
  });

  // Each axle's own band, the rear one a gap lower, and each of its wheels under the other.
  const [axleX, wheelX, tip] = [3 * span, 4 * span, width - 26];
  let y = HEAD;
  let from = HEAD;
  s.axles.forEach((w, a) => {
    const own = axlePx[a]!;
    const pair = [s.wheels[2 * a]!, s.wheels[2 * a + 1]!];
    const hubs = pair.map((wheel) => along(wheel.w));
    if (own > 0) {
      const end = Math.min(own, hubs[0]! + hubs[1]!);
      // Out of the trunk the two part: a short slope from where the axle's share leaves the band.
      band(`M${f1(axleX)} ${f1(from)}L${f1(axleX + 12)} ${f1(y)}H${f1(wheelX)}V${f1(y + (back ? own : end))}H${f1(axleX + span * 0.7)}L${f1(axleX + span * 0.62)} ${f1(y + own)}H${f1(axleX + 12)}L${f1(axleX)} ${f1(from + own)}Z`, POWER);
    }
    if (Math.abs(w) > NOTHING_W) text(axleX + 16, y + Math.max(own, 0) + 13, t('{n} кВт', { n: kw(w) }), 'dlp-strip-lost');
    from += own;
    let at = y;
    pair.forEach((wheel, k) => {
      const h = hubs[k]!;
      if (h > 0) {
        const push = back ? h : Math.min(h, px(wheel.pushW));
        const slides = !back && wheel.slideW > NOTHING_W ? Math.min(h - push, px(wheel.slideW)) : 0;
        if (back) band(`M${f1(wheelX)} ${f1(at)}H${f1(tip)}V${f1(at + h)}H${f1(wheelX)}Z`, POWER);
        else if (push > 0) band(`M${f1(wheelX)} ${f1(at)}H${f1(tip - ARROW)}V${f1(at - 3)}L${f1(tip)} ${f1(at + push / 2)}L${f1(tip - ARROW)} ${f1(at + push + 3)}V${f1(at + push)}H${f1(wheelX)}Z`, POWER);
        if (slides > 0) band(`M${f1(wheelX)} ${f1(at + push)}H${f1(wheelX + span * 0.9)}L${f1(wheelX + span * 0.9 - Math.min(slides, 12))} ${f1(at + push + slides)}H${f1(wheelX)}Z`, DRIVE_OVERLAY.slipPast);
        text(tip + 4, at + h / 2 + 4, wheelNames[2 * a + k]!, 'dlp-strip-lost');
      }
      at += h > 0 ? Math.max(h, 9) + SPLIT / 2 : 0;
    });
    y = Math.max(at, y + Math.max(own, 0) + (own > 0 ? 16 : 0)) + SPLIT;
  });
  lost(3, s.axleLoss, foot - 12);
  node(3, 'axles', s.axles[0] + s.axles[1]);
  named(wheelX + 4, s.tyreLoss);
  node(4, 'wheels', sum(s.wheels.map((w) => w.w)));
  text(5 * span + 1, 13, t('Штовхає'), name);
  text(5 * span + 1, 30, t('{n} кВт', { n: kw(s.pushW) }), 'dlp-strip-kw');
  return parts.join('');
}

/** The strip in a sentence, for a screen reader. */
export const fourStripLabel = (s: FourStrip): string =>
  t('Потік потужності: двигун {engine} кВт, у коробку {gearbox} кВт, на передню вісь {front} кВт, на задню {rear} кВт, авто штовхають {push} кВт', {
    engine: kw(s.trunk[0]!.w),
    gearbox: kw(s.trunk[1]!.w),
    front: kw(s.axles[0]),
    rear: kw(s.axles[1]),
    push: kw(s.pushW),
  });
