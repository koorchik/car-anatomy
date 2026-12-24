// The words that stand beside the parts in the scene 'Pedal': at each step from the foot to the road its force, and what
// multiplied it there. Pure, for the tests; the numbers are the state's of PedalChain (src/brakes/press.ts), so whoever
// multiplies along the chain gets the next figure.

import type { PedalChain, PedalState } from '../../brakes/press.ts';
import type { BrakeSpec, CircuitIndex } from '../../brakes/spec.ts';
import { circuitOf } from '../../brakes/spec.ts';
import { GAP_SCALE } from '../../scene/brakes/layout.ts';
import { TRAVEL_SCALE } from '../../scene/brakes/drum-layout.ts';
import { NEAR, type PressSpot } from '../../scene/brakes/press-model.ts';
import type { AxleEnd } from '../../brakes/balance.ts';
import { t } from '../../i18n/t.ts';
import type { PressSetup } from './press-setup.ts';
import { num } from './words.ts';

/** A line of a label: what came out of the part, and how. */
export interface ChainLine {
  value: string;
  how: string;
}

export interface ChainLabel {
  spot: PressSpot;
  /** Of a wheel, whose lines stand together. */
  name: string | null;
  lines: ChainLine[];
  /** Beside the name: how much the drawing enlarges the motion there. */
  scale: string | null;
}

/** Newtons as a visitor reads them: 130 N, 2.6 kN. */
export const force = (n: number): string => (Math.abs(n) < 995 ? t('{n} Н', { n: num(n) }) : t('{n} кН', { n: num(n / 1000, 1) }));
export const bar = (pa: number): string => t('{n} бар', { n: num(pa / 1e5) });
/** A figure with one decimal where it has one. */
export const brief = (n: number): string => num(n, Math.abs(n - Math.round(n)) < 0.05 ? 0 : 1);

/** The wheel on the camera's side, by name: with the circuits crosswise the two of an axle no longer do the same. */
export const wheelName = (end: AxleEnd, spec: BrakeSpec): string =>
  spec.circuits === 'diagonal' ? (end === 'front' ? t('Праве переднє') : t('Праве заднє')) : end === 'front' ? t('Спереду') : t('Ззаду');

export interface ChainInput {
  spec: BrakeSpec;
  chain: PedalChain;
  setup: PressSetup;
  state: Readonly<PedalState>;
  footN: number;
  radii: { readonly front: number; readonly rear: number };
}

function wheelLabel(end: AxleEnd, { spec, chain, state, radii }: ChainInput): ChainLabel {
  const w = NEAR[end];
  const { brake, area } = chain.brakes.wheels[w]!;
  const pad = state.padN[w]!;
  const torque = state.torqueNm[w]!;
  const isDisc = brake.kind === 'disc';
  // The torque per newton on a pad is the same at any press: a foot off the pedal still says it.
  const arm = chain.torquePerPadN(w);
  return {
    spot: end,
    name: wheelName(end, spec),
    lines: [
      { value: force(pad), how: t('на колодку, ×{n} см²', { n: num(area * 1e4, 1) }) },
      { value: t('{n} Н·м', { n: num(torque) }), how: isDisc ? t('на диску, ×{n} м', { n: num(arm, 3) }) : t('на барабані, ×{n} м', { n: num(arm, 3) }) },
      { value: force(state.roadN[w]!), how: t('на дорозі, ÷{n} м', { n: num(radii[end], 2) }) },
    ],
    scale: t('рух збільшено ×{n}', { n: isDisc ? GAP_SCALE : TRAVEL_SCALE }),
  };
}

export function chainLabels(input: ChainInput): ChainLabel[] {
  const { spec, setup, state, footN } = input;
  const { booster, master, pedalRatio } = spec;
  const { line } = state;
  const one = (spot: PressSpot, value: string, how: string): ChainLabel => ({ spot, name: null, lines: [{ value, how }], scale: null });
  const out = [one('foot', force(footN), t('нога')), one('rod', force(line.pushrodN), t('шток, важіль ×{n}', { n: brief(pedalRatio) }))];
  if (booster.kind === 'vacuum' || booster.kind === 'electromechanical') {
    // With the foot off the booster still has its gain.
    const by = line.pushrodN > 0 ? line.masterN / line.pushrodN : booster.gain;
    out.push(one('booster', force(line.masterN), setup.boosterFailed ? t('підсилювач не працює, ×1') : t('підсилювач, ×{n}', { n: brief(by) })));
  }
  const bore = brief(master.boreM * 1000);
  const area = num(input.chain.hydraulics.masterArea * 1e4, 1);
  if (booster.kind === 'by-wire' && !setup.boosterFailed) {
    out.push(one('master', t('лише пружина'), t('нога тисне на симулятор')));
    out.push(one('pump', bar(Math.max(line.circuit[0]!, line.circuit[1]!)), t('насос, {n} бар на 100 Н від ноги', { n: num((100 * booster.paPerN) / 1e5) })));
  } else {
    // A circuit with a break has no pressure, and the other one what the piston makes: the master cylinder shows the best
    // of them, and where a booster stands in one line, what came out before it.
    const before = line.masterN / input.chain.hydraulics.masterArea;
    const lost = setup.broken === 'none' ? null : setup.broken === 'first' ? 0 : 1;
    const direct =
      booster.kind !== 'line-vacuum' ? Math.max(line.circuit[0]!, line.circuit[1]!) : lost === 1 - booster.circuit ? before : line.circuit[1 - booster.circuit]!;
    // Pistons that stand at the ends of their strokes keep what their volume gives, and the area no longer says it.
    out.push(one('master', bar(direct), line.floored ? t('обидва поршні на упорі') : t('головний циліндр Ø{d}, ÷ {n} см²', { d: bore, n: area })));
    if (booster.kind === 'by-wire') out.push(one('pump', t('насос не працює'), t('нога тисне на гальма напряму')));
    if (booster.kind === 'line-vacuum') {
      const c: CircuitIndex = booster.circuit;
      const gain = before > 0 ? line.circuit[c]! / before : booster.gain;
      out.push(
        one(
          'lineBooster',
          bar(line.circuit[c]!),
          lost === c ? t('контур підсилювача порожній') : setup.boosterFailed ? t('підсилювач не працює, ×1') : spec.circuits === 'front-rear' ? t('підсилювач лише переднього контуру, ×{n}', { n: brief(gain) }) : t('підсилювач лише першого контуру, ×{n}', { n: brief(gain) }),
        ),
      );
    }
  }
  out.push(wheelLabel('front', input), wheelLabel('rear', input));
  return out;
}

/** Which wheels a circuit holds, for the words about a break. */
export const circuitWheels = (spec: BrakeSpec, c: CircuitIndex): string =>
  spec.circuits === 'front-rear' ? (c === circuitOf('front-rear', 0) ? t('передні колеса') : t('задні колеса')) : c === 0 ? t('ліве переднє й праве заднє колесо') : t('праве переднє й ліве заднє колесо');
