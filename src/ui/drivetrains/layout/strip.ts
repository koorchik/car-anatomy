// The strip of power under the stage: engine → gearbox → axle → wheels as one band as wide as the power it carries, with
// what is lost on the way leaving it downwards: friction of the slipping clutch, the gears, the plates of the
// differential, the sliding of the tyres. Everything drawn is a number of the meter (PowerFlow, flow-rig.ts), so the
// widths and the captions are the same figures. A pure function from the powers to SVG, for the page and the test.
//
// The band keeps one scale for the whole page, the engine's full power at the speed held. What the shafts store or give
// back is no loss: the band only widens or narrows by it at the next node, and the left panel writes it apart.

import type { PowerFlow } from '../../../drive-layout/flow-rig.ts';
import { t } from '../../../i18n/t.ts';
import { DRIVE_OVERLAY, POWER } from '../../../scene/palette.ts';
import { num } from '../words.ts';

export interface StripLoss {
  id: 'clutch' | 'gears' | 'device' | 'tyres';
  w: number;
}

export interface StripNode {
  id: 'engine' | 'gearbox' | 'axle' | 'wheels';
  /** What comes to the node, W: negative while the car turns the engine and the power runs back. */
  w: number;
  /** What is lost between it and the next one. */
  loss: StripLoss;
}

/** One driven wheel: what its halfshaft brings, how much of it the sliding tyre turns into heat, what pushes the car. */
export interface StripWheel {
  w: number;
  slideW: number;
  pushW: number;
}

/** The strip's figures: what goes from node to node, and what the last of them pushes the car with. */
export interface StripFigures {
  nodes: StripNode[];
  /** The driven wheels, left and right. */
  wheels: [StripWheel, StripWheel];
  pushW: number;
}

const sum = (a: ArrayLike<number>): number => Array.from(a).reduce((s, v) => s + v, 0);

/** The nodes of a car with one driven axle; `driven` are its wheels' slots. */
export function stripFigures(flow: Readonly<PowerFlow>, driven: readonly [number, number]): StripFigures {
  const gearboxIn = flow.engineW - flow.clutchW;
  const axleIn = gearboxIn - flow.gearboxW - flow.finalDriveW;
  return {
    nodes: [
      { id: 'engine', w: flow.engineW, loss: { id: 'clutch', w: flow.clutchW } },
      { id: 'gearbox', w: gearboxIn, loss: { id: 'gears', w: flow.gearboxW + flow.finalDriveW } },
      { id: 'axle', w: axleIn, loss: { id: 'device', w: flow.deviceW } },
      { id: 'wheels', w: sum(flow.wheelW), loss: { id: 'tyres', w: sum(flow.tyreW) } },
    ],
    wheels: driven.map((k) => ({ w: flow.wheelW[k]!, slideW: flow.tyreW[k]!, pushW: flow.pushW[k]! })) as [StripWheel, StripWheel],
    pushW: sum(flow.pushW),
  };
}

const NODE_NAMES: Record<StripNode['id'], () => string> = {
  engine: () => t('Двигун'),
  gearbox: () => t('Коробка'),
  axle: () => t('Диференціал'),
  wheels: () => t('Колеса'),
};
const LOSS_NAMES: Record<StripLoss['id'], () => string> = {
  clutch: () => t('зчеплення'),
  gears: () => t('шестерні'),
  device: () => t('самоблок'),
  tyres: () => t('ковзання'),
};

/** Kilowatts, with a tenth below ten; a power that rounds to nothing reads 0. */
export const kw = (w: number): string => num(w / 1000, Math.abs(w) < 9950 ? 1 : 0);

/** The two lines of words over the band, and the one under it. */
const HEAD = 38;
const FOOT = 18;
/** The tallest band as a share of what is left between them; the rest is for what falls out of it. */
const BAND = 0.8;
/** Between the bands of the two wheels, px. */
const SPLIT = 5;
/** A power that is there at all is still seen: a line of a pixel and a half. */
const LEAST_PX = 1.5;
/** Less than this is no power to draw, W. */
const NOTHING_W = 20;
const ARROW = 13;

const f1 = (v: number): string => v.toFixed(1);

export interface StripSize {
  width: number;
  height: number;
}

/** The strip as SVG for a place of this size; `wheelNames` are the driven wheels' short names, left and right. */
export function stripSvg(figures: StripFigures, fullW: number, { width, height }: StripSize, wheelNames: readonly [string, string]): string {
  const { nodes, wheels, pushW } = figures;
  const span = width / (nodes.length + 0.7);
  const foot = height - FOOT;
  const tall = (foot - HEAD) * BAND;
  // While the car turns the engine the band is the power running back: pale, and its arrow stands at the engine.
  const back = nodes[0]!.w < -NOTHING_W;
  const px = (w: number): number => (w < NOTHING_W ? 0 : Math.min(tall, Math.max(LEAST_PX, (tall * w) / fullW)));
  /** The band of a power that runs the way the engine's does; one against it is no part of the band. */
  const along = (w: number): number => px(back ? -w : w);
  const parts: string[] = [];
  const text = (x: number, y: number, words: string, cls: string): void => void parts.push(`<text x="${f1(x)}" y="${f1(y)}" class="${cls}">${words}</text>`);
  const band = (d: string, color: string): void => void parts.push(`<path d="${d}" fill="${color}"${back && color === POWER ? ' class="dlp-strip-back"' : ''}/>`);
  nodes.forEach(({ id, w, loss }, i) => {
    const x = i * span;
    const end = x + span;
    const own = along(w);
    const lost = loss.w > NOTHING_W ? px(loss.w) : 0;
    const last = i === nodes.length - 1;
    // Where the loss leaves the band, past the words of the node.
    const turn = x + span * 0.62;
    if (!last && own > 0) {
      const next = Math.min(own, along(nodes[i + 1]!.w));
      if (back) band(`M${f1(i === 0 ? x + ARROW : x)} ${HEAD}H${f1(end)}V${f1(HEAD + own)}H${f1(i === 0 ? x + ARROW : x)}Z`, POWER);
      else band(`M${f1(x)} ${HEAD}H${f1(end)}V${f1(HEAD + next)}H${f1(turn + 8)}L${f1(turn)} ${f1(HEAD + own)}H${f1(x)}Z`, POWER);
      if (back && i === 0) band(`M${f1(x + 2)} ${f1(HEAD + own / 2)}L${f1(x + ARROW)} ${f1(HEAD - 4)}V${f1(HEAD + own + 4)}Z`, POWER);
    }
    // The branch is as wide as the power it takes away, on the band's own scale, and falls onto its name.
    if (!last && lost > 0) band(`M${f1(turn - lost)} ${f1(HEAD + Math.max(0, own - lost))}H${f1(turn)}V${f1(foot - 6)}L${f1(turn - lost / 2)} ${f1(foot)}L${f1(turn - lost)} ${f1(foot - 6)}Z`, DRIVE_OVERLAY.heat);
    parts.push(`<rect x="${f1(x)}" y="${HEAD - 3}" width="2" height="${f1(tall + 6)}" class="dlp-strip-node"/>`);
    text(x + 1, 13, NODE_NAMES[id](), 'dlp-strip-name');
    text(x + 1, 30, t('{n} кВт', { n: kw(w) }), 'dlp-strip-kw');
    text(turn - Math.max(lost, 2), height - 4, `<tspan class="dlp-strip-loss">${loss.w > 50 ? '−' : ''}${kw(loss.w)}</tspan> ${LOSS_NAMES[loss.id]()}`, 'dlp-strip-lost');
  });
  // The wheels: a band each, and what its tyre slides away is the red of a tyre past its peak.
  const x = (nodes.length - 1) * span;
  const tip = width - 26;
  let y = HEAD;
  wheels.forEach((wheel, k) => {
    const own = along(wheel.w);
    if (own > 0) {
      const push = back ? own : Math.min(own, px(wheel.pushW));
      // The rest of what is left spins the wheel itself up: the band narrows by it, as at every node.
      const slides = !back && wheel.slideW > NOTHING_W ? Math.min(own - push, px(wheel.slideW)) : 0;
      if (back) band(`M${f1(x)} ${f1(y)}H${f1(tip)}V${f1(y + own)}H${f1(x)}Z`, POWER);
      else if (push > 0) band(`M${f1(x)} ${f1(y)}H${f1(tip - ARROW)}V${f1(y - 4)}L${f1(tip)} ${f1(y + push / 2)}L${f1(tip - ARROW)} ${f1(y + push + 4)}V${f1(y + push)}H${f1(x)}Z`, POWER);
      if (slides > 0) band(`M${f1(x)} ${f1(y + push)}H${f1(x + span * 0.9)}L${f1(x + span * 0.9 - Math.min(slides, 14))} ${f1(y + push + slides)}H${f1(x)}Z`, DRIVE_OVERLAY.slipPast);
      text(tip + 4, y + own / 2 + 4, wheelNames[k]!, 'dlp-strip-lost');
    }
    y += Math.max(own, 8) + SPLIT;
  });
  text(x + span + 1, 13, t('Штовхає'), 'dlp-strip-name');
  text(x + span + 1, 30, t('{n} кВт', { n: kw(pushW) }), 'dlp-strip-kw');
  return parts.join('');
}

/** The strip in a sentence, for a screen reader. */
export const stripLabel = ({ nodes, pushW }: StripFigures): string =>
  t('Потік потужності: двигун {engine} кВт, у коробку {gearbox} кВт, у диференціал {axle} кВт, до коліс {wheels} кВт, авто штовхають {push} кВт', {
    engine: kw(nodes[0]!.w),
    gearbox: kw(nodes[1]!.w),
    axle: kw(nodes[2]!.w),
    wheels: kw(nodes[3]!.w),
    push: kw(pushW),
  });
