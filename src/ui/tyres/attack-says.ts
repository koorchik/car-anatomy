// What the page of the laps against the clock says in words: a lap's time, what the run came to, and the cells of the
// strip of effects. Pure, so that the tests read the same sentences the visitor does.

import { TYRE_NAMES } from '../../data/tyre-names.ts';
import { t } from '../../i18n/t.ts';
import type { Celsius, Seconds } from '../../shared/units.ts';
import type { AttackLap, AttackPace } from '../../tyres/attack.ts';
import { treadState, type TreadState } from '../../tyres/warmth.ts';
import type { AttackChain } from './attack-chain.ts';
import { hottestWheel } from './attack-moment.ts';
import { coldBar, type AttackSettings } from './attack-state.ts';
import type { LapMark, Strip } from './attack-strip.ts';
import { CHANGE_ICONS, FRICTION_ICON, type Cell, type EffectStrip } from './chain-strip.ts';
import { bar, degrees, inSentence, num, signed } from './words.ts';

/** A time on the lap as m:ss,ss. */
export function clockText(time: Seconds, digits = 2): string {
  const whole = Number(time.toFixed(digits));
  const minutes = Math.floor(whole / 60);
  const rest = whole - 60 * minutes;
  return `${minutes}:${rest < 10 ? '0' : ''}${num(rest, digits)}`;
}

export const markText = (mark: LapMark): string =>
  ({
    warming: () => t('гріє'),
    'warm-up': () => t('прогрів'),
    best: () => t('рекорд'),
    near: () => '',
    fade: () => t('спад'),
  })[mark]();

export const stateText = (state: TreadState): string =>
  ({
    cold: () => t('холодна'),
    working: () => t('у вікні'),
    overheated: () => t('перегріта'),
  })[state]();

export const paceText = (pace: AttackPace): string => (pace === 'warm' ? t('Два кола гріти') : t('Одразу на межі'));

/** What a finished run came to, and why it went so. */
export function runText({ laps, best, canonical }: Strip, run: readonly AttackLap[], { tyre }: AttackSettings): string {
  if (!best) return '';
  const timed = laps.filter((lap) => lap.mark !== 'warming');
  const [first, last] = [timed[0]!, timed.at(-1)!];
  const says = [t('Найшвидше коло {n}: {time}.', { n: best.number, time: clockText(best.time) })];
  if (first.mark === 'warm-up') says.push(t('Перше на {s} с повільніше: гума ще холодна.', { s: num(first.time - best.time, 1) }));
  if (timed.length === 1) return [...says, t('Додай кіл і подивись, що зробить нагріта гума.')].join(' ');
  const { tread } = hottestWheel(run[last.index]!);
  if (last.mark === 'fade') {
    says.push(treadState(tyre, tread) === 'overheated'
      ? t('Далі гума перегрівається, і останнє коло вже на {s} с повільніше.', { s: num(last.time - best.time, 1) })
      : t('Далі кола повільнішають: останнє гірше на {s} с.', { s: num(last.time - best.time, 1) }));
  } else if (best === last) says.push(t('Гума досі гріється, тож кожне коло трохи швидше за попереднє.'));
  else says.push(t('Після нього час майже не міняється.'));
  if (canonical) {
    const off = Number((best.time - canonical.time).toFixed(1));
    says.push(off === 0 ? t('Це стільки ж, як у колі без тепла.') : off < 0 ? t('Це на {s} с швидше за коло без тепла.', { s: num(-off, 1) }) : t('Це на {s} с повільніше за коло без тепла.', { s: num(off, 1) }));
  }
  return says.join(' ');
}

const LAPS_ICON = '<path d="M21 13a8 8 0 1 1-3-6.2"/><path d="M21 3v5h-5"/>';
const CLOCK_ICON = '<circle cx="13" cy="14" r="9"/><path d="M13 9v5l3 2M10 2.5h6"/>';

const degreesChange = (before: Celsius, after: Celsius): string => t('{n} °C', { n: signed(after - before) });

/** The cell of what was changed. */
function changeCell({ changed, before, after }: AttackChain): Cell {
  switch (changed) {
    case 'tyre': return { icon: CHANGE_ICONS.type, number: TYRE_NAMES[after.tyre], words: t('були {type}', { type: inSentence(before.tyre) }) };
    case 'front': return { icon: CHANGE_ICONS.pressure, number: t('{n} бар', { n: signed(after.front - before.front, 1) }), words: t('спереду, тепер {n}', { n: bar(coldBar(after.tyre, after.front)) }) };
    case 'rear': return { icon: CHANGE_ICONS.pressure, number: t('{n} бар', { n: signed(after.rear - before.rear, 1) }), words: t('ззаду, тепер {n}', { n: bar(coldBar(after.tyre, after.rear)) }) };
    case 'air': return { icon: CHANGE_ICONS.temperature, number: degreesChange(before.air, after.air), words: t('повітря, тепер {at}', { at: degrees(after.air) }) };
    case 'road': return { icon: CHANGE_ICONS.surface, number: degreesChange(before.road, after.road), words: t('дорога, тепер {at}', { at: degrees(after.road) }) };
    case 'laps': return { icon: LAPS_ICON, number: signed(after.laps - before.laps), words: t('скільки кіл, тепер {n}', { n: after.laps }) };
    case 'pace': return { icon: CHANGE_ICONS.speed, number: paceText(after.pace), words: t('було: {pace}', { pace: paceText(before.pace).toLowerCase() }) };
  }
}

/** A change of time: hundredths where it is that small, for a hundredth is what one setting often moves. */
const seconds = (s: Seconds): string => t('{n} с', { n: signed(s, 2) });
const moves = (s: Seconds): boolean => Math.abs(s) >= 0.005;

function noteOf({ changed, others, time }: AttackChain): string {
  return [
    others ? t('Змінилося не лише це.') : '',
    changed === 'front' || changed === 'rear'
      ? t('Тут тиск міняє лише нагрів. Як він міняє тертя, модель кола не знає, тож добирати його за цим часом не варто.')
      : !moves(time) ? t('На найшвидше коло це не впливає.') : '',
  ].filter(Boolean).join(' ');
}

export function chainStrip(chain: AttackChain | null): EffectStrip | null {
  if (!chain) return null;
  const { rubber, time, bestBefore, bestAfter } = chain;
  const change = changeCell(chain);
  const same = bestBefore.number === bestAfter.number;
  const cells: Cell[] = [
    change,
    rubber
      ? { icon: FRICTION_ICON, number: t('{n} °C', { n: signed(rubber.change, Math.abs(rubber.change) < 9.95 ? 1 : 0) }), words: t('гума на колі {n}', { n: rubber.lap.number }) }
      : { icon: FRICTION_ICON, number: '—', words: t('такого кола раніше не було') },
    { icon: CLOCK_ICON, number: seconds(time), words: t('найшвидше коло, {time}', { time: clockText(bestAfter.time) }) },
    { icon: LAPS_ICON, number: t('коло {n}', { n: bestAfter.number }), words: same ? t('найшвидше, як і було') : t('найшвидше, було {n}', { n: bestBefore.number }) },
  ];
  const line = [change.number, rubber ? t('гума {n}', { n: cells[1]!.number }) : '', t('час {n}', { n: cells[2]!.number }), cells[3]!.number].filter(Boolean).join(' → ');
  return { line, cells, note: noteOf(chain) };
}
