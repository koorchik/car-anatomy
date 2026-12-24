// The strip of power of a car with a motor on each axle (stage V8d): battery → motors → axles → four wheels. It is the
// strip of awd-strip.ts without the trunk: from the battery on there are two bands, the front axle's above, and nothing
// joins them but the battery at one end and the road at the other. Each runs its own way, so an axle that brakes the
// car has a pale band with its arrow at the battery. Every width and figure is the meter's (ElectricPowerFlow,
// electric-flow.ts). A pure function from the powers to SVG, for the page and the test.

import type { ElectricPowerFlow } from '../../../drive-layout/electric-flow.ts';
import { t } from '../../../i18n/t.ts';
import { DRIVE_OVERLAY, POWER } from '../../../scene/palette.ts';
import { kw, type StripSize, type StripWheel } from './strip.ts';

export interface ElectricStripAxle {
  /** Past each node, W, with the sign of the flow: what the battery gives this motor, T·ω at its rotor, T·ω past its gears. */
  batteryW: number;
  motorW: number;
  axleW: number;
  /** Past the brakes. */
  wheels: [StripWheel, StripWheel];
}

export interface ElectricStrip {
  axles: [ElectricStripAxle, ElectricStripAxle];
  motorLossW: number;
  gearLossW: number;
  brakeW: number;
  tyreLossW: number;
  pushW: number;
}

const sum = (a: ArrayLike<number>): number => Array.from(a).reduce((s, v) => s + v, 0);

export function electricStrip(flow: Readonly<ElectricPowerFlow>): ElectricStrip {
  const wheel = (k: number): StripWheel => ({ w: flow.wheelW[k]! - flow.brakeW[k]!, slideW: flow.tyreW[k]!, pushW: flow.pushW[k]! });
  const axle = (a: 0 | 1): ElectricStripAxle => ({
    batteryW: flow.batteryW[a]!,
    motorW: flow.motorW[a]!,
    axleW: flow.motorW[a]! - flow.gearW[a]!,
    wheels: [wheel(2 * a), wheel(2 * a + 1)],
  });
  return { axles: [axle(0), axle(1)], motorLossW: sum(flow.motorLossW), gearLossW: sum(flow.gearW), brakeW: sum(flow.brakeW), tyreLossW: sum(flow.tyreW), pushW: sum(flow.pushW) };
}

const HEAD = 38;
const FOOT = 18;
/** Nodes closer than this have no room for a loss and its name on one line, px: the name goes under it. */
const LINE_PX = 84;
const LINE = 13;
/** What the last figure's name takes past the fourth span, px. */
const PUSH_PX = 58;
/** The two bands and the gaps between their wheels leave this much of the height to the widths. */
const BAND = 0.66;
const GAP = 10;
const LEAST_PX = 1.5;
const NOTHING_W = 20;
const ARROW = 11;
const f1 = (v: number): string => v.toFixed(1);

/** The strip as SVG for a place of this size; `wheelNames` are the four wheels' short names, FL, FR, RL, RR. */
export function electricStripSvg(s: ElectricStrip, fullW: number, { width, height }: StripSize, wheelNames: readonly string[]): string {
  const span = Math.min(width / 4.75, (width - PUSH_PX) / 4);
  const twoLines = span < LINE_PX;
  const foot = height - FOOT - (twoLines ? LINE : 0);
  const tall = (foot - HEAD) * BAND;
  const px = (w: number): number => (Math.abs(w) < NOTHING_W ? 0 : Math.min(tall, Math.max(LEAST_PX, (tall * Math.abs(w)) / fullW)));
  const parts: string[] = [];
  const text = (x: number, y: number, words: string, cls: string): void => void parts.push(`<text x="${f1(x)}" y="${f1(y)}" class="${cls}">${words}</text>`);
  const node = (i: number, name: string, w: number): void => {
    parts.push(`<rect x="${f1(i * span)}" y="${HEAD - 3}" width="2" height="${f1(foot - HEAD - 4)}" class="dlp-strip-node"/>`);
    text(i * span + 1, 13, name, 'dlp-strip-name');
    text(i * span + 1, 30, t('{n} кВт', { n: kw(w) }), 'dlp-strip-kw');
  };
  const lost = (i: number, w: number, name: string): void => {
    const x = i * span + 4;
    const loss = `<tspan class="dlp-strip-loss">${w > 50 ? '−' : ''}${kw(w)}</tspan>`;
    text(x, height - 4 - (twoLines ? LINE : 0), twoLines ? `${loss}<tspan x="${f1(x)}" dy="${LINE}">${name}</tspan>` : `${loss} ${name}`, 'dlp-strip-lost');
  };

  const [motorX, axleX, wheelX, tip] = [span, 2 * span, 3 * span, width - 26];
  let y = HEAD;
  s.axles.forEach((axle, a) => {
    const back = axle.motorW < -NOTHING_W;
    const band = (d: string, color: string = POWER): void => void parts.push(`<path d="${d}" fill="${color}"${back && color === POWER ? ' class="dlp-strip-back"' : ''}/>`);
    const [b, m, x] = [px(axle.batteryW), px(axle.motorW), px(axle.axleW)];
    if (m > 0) {
      // Every node is a step: what the motor and the gears turn into heat is the difference of the widths.
      const steps = `H${f1(motorX)}V${f1(y + m)}H${f1(axleX)}V${f1(y + x)}H${f1(wheelX)}V${f1(y)}`;
      if (back) {
        const from = ARROW + 2;
        band(`M${f1(from)} ${f1(y)}V${f1(y + b)}${steps}Z`);
        band(`M2 ${f1(y + b / 2)}L${f1(from)} ${f1(y - 3)}V${f1(y + b + 3)}Z`);
      } else band(`M0 ${f1(y)}V${f1(y + b)}${steps}Z`);
    }
    text(motorX + 6, y + Math.max(b, m) + 13, t('{n} кВт', { n: kw(axle.motorW) }), 'dlp-strip-lost');
    let at = y;
    axle.wheels.forEach((wheel, k) => {
      const h = px(wheel.w);
      if (h <= 0) return;
      const own = wheel.w < 0;
      const push = own ? h : Math.min(h, px(Math.max(0, wheel.pushW)));
      const slides = !own && wheel.slideW > NOTHING_W ? Math.min(h - push, px(wheel.slideW)) : 0;
      if (own) band(`M${f1(wheelX)} ${f1(at)}H${f1(tip)}V${f1(at + h)}H${f1(wheelX)}Z`);
      else if (push > 0) band(`M${f1(wheelX)} ${f1(at)}H${f1(tip - ARROW)}V${f1(at - 3)}L${f1(tip)} ${f1(at + push / 2)}L${f1(tip - ARROW)} ${f1(at + push + 3)}V${f1(at + push)}H${f1(wheelX)}Z`);
      if (slides > 0) band(`M${f1(wheelX)} ${f1(at + push)}H${f1(wheelX + span)}L${f1(wheelX + span - Math.min(slides, 12))} ${f1(at + push + slides)}H${f1(wheelX)}Z`, DRIVE_OVERLAY.slipPast);
      text(tip + 4, at + h / 2 + 4, wheelNames[2 * a + k]!, 'dlp-strip-lost');
      at += Math.max(h, 9) + 3;
    });
    y = Math.max(at, y + Math.max(b, m) + 16) + GAP;
  });
  node(0, t('Батарея'), s.axles[0].batteryW + s.axles[1].batteryW);
  node(1, t('Мотори'), s.axles[0].motorW + s.axles[1].motorW);
  node(2, t('Осі'), s.axles[0].axleW + s.axles[1].axleW);
  node(3, t('Колеса'), sum(s.axles.flatMap((axle) => axle.wheels.map((w) => w.w))));
  text(4 * span + 1, 13, s.pushW < -NOTHING_W ? t('Гальмує') : t('Штовхає'), 'dlp-strip-name');
  text(4 * span + 1, 30, t('{n} кВт', { n: kw(s.pushW) }), 'dlp-strip-kw');
  lost(0, s.motorLossW, t('у моторах'));
  lost(1, s.gearLossW, t('шестерні'));
  lost(2, s.brakeW, t('гальма'));
  lost(3, s.tyreLossW, t('ковзання'));
  return parts.join('');
}

/** The strip in a sentence, for a screen reader. */
export const electricStripLabel = (s: ElectricStrip): string =>
  t('Потік потужності: батарея {battery} кВт, передній мотор {front} кВт, задній {rear} кВт, авто штовхають {push} кВт', {
    battery: kw(s.axles[0].batteryW + s.axles[1].batteryW),
    front: kw(s.axles[0].motorW),
    rear: kw(s.axles[1].motorW),
    push: kw(s.pushW),
  });
