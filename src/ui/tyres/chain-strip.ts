// The chain of effects as a strip: what was changed → the patch → the friction → the car, each with its pictogram and
// one number, and after them what else is felt or why nothing moved. It stands in one of the shell's cards of state
// (ctx.status.card), so on a phone the shell folds it into its strip, whose words are the whole chain in one line.
//
// Every page of the section shows it: give a card to `new ChainStrip(card)` and a chain of src/tyres/chain.ts to show().

import './chain.css';
import { TYRE_NAMES } from '../../data/tyre-names.ts';
import { t } from '../../i18n/t.ts';
import type { StatusCard } from '../../shell/section.ts';
import { moved, PUDDLE, type Chain, type Effect, type OnlyWhere, type TyreChange } from '../../tyres/chain.ts';
import type { Axle } from '../../tyres/shod.ts';
import { mpsToKmh } from '../../shared/units.ts';
import { degrees, esc, inSentence, num, signed, sizeText, surfaceName } from './words.ts';

const icon = (paths: string): string => `<svg class="ty-pic" width="26" height="26" viewBox="0 0 26 26" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;

/** A tyre from behind, a gauge, drops: what the hand is on. */
export const CHANGE_ICONS: Readonly<Record<TyreChange['of'], string>> = {
  type: '<rect x="6" y="3" width="14" height="20" rx="4"/><path d="M6 9l7 3 7-3M6 15l7 3 7-3"/>',
  width: '<rect x="8" y="3" width="10" height="13" rx="3"/><path d="M4 21h18M7 18l-3 3 3 3M19 18l3 3-3 3"/>',
  profile: '<circle cx="13" cy="13" r="10"/><circle cx="13" cy="13" r="5.5"/><path d="M13 3v4.5"/>',
  pressure: '<path d="M5 20a10 10 0 1 1 16 0"/><path d="M13 14l4.5-5"/><circle cx="13" cy="14" r="1.5"/>',
  tread: '<path d="M3 7h20M3 7v11h4v-7h3v7h6v-7h3v7h4V7"/>',
  water: '<path d="M13 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z"/>',
  temperature: '<path d="M10.5 15V6a2.5 2.5 0 0 1 5 0v9a4.5 4.5 0 1 1-5 0z"/><path d="M13 9v9"/>',
  surface: '<path d="M8 3L3 23M18 3l5 20M13 4v3M13 11v4M13 19v4"/>',
  speed: '<path d="M5 20a10 10 0 1 1 16 0"/><path d="M13 14l4.5-5"/>',
};
const PATCH_ICON = '<circle cx="13" cy="9" r="7"/><path d="M8 18h10M6 22h14"/>';
export const FRICTION_ICON = '<circle cx="13" cy="13" r="10"/><path d="M13 13V6M10.5 8.5L13 6l2.5 2.5"/>';
const CAR_ICONS: Readonly<Record<Chain['car']['of'], string>> = {
  bend: '<path d="M4 23C4 11 11 4 23 4"/><path d="M12 23c0-7 4-11 11-11"/>',
  floats: '<circle cx="13" cy="9" r="6"/><path d="M3 19c2.5-2 4-2 6.5 0s4 2 6.5 0 4-2 6.5 0"/><path d="M5 23.5h16"/>',
  sameRevs: '<path d="M5 20a10 10 0 1 1 16 0"/><path d="M13 14l4.5-5"/>',
  response: '<circle cx="13" cy="13" r="10"/><circle cx="13" cy="13" r="2.5"/><path d="M3.5 11.5h7M15.5 11.5h7M13 15.5V23"/>',
};

const percent = (change: number): string => {
  const points = 100 * change;
  return t('{n} %', { n: signed(points, Math.abs(points) < 9.95 ? 1 : 0) });
};

/** An effect as its cell writes it: there is no per cent of nothing, as of the friction of a tyre that was afloat. */
const share = ({ before, change }: Effect): string => (before === 0 && change !== 0 ? t('було 0') : percent(change));

/** What a strip of effects is made of: a pictogram, one number, and its words. */
export interface Cell {
  readonly icon: string;
  readonly number: string;
  readonly words: string;
}

/** Whether one thing was changed, on one axle or on both alike; else the strip names the first of the changes, and its
 *  figures are of them all. */
export const oneChange = ({ changed: [first, ...rest] }: Chain): boolean => rest.every((next) => {
  if (first!.of === 'width' && next.of === 'width') return next.after.widthMm - next.before.widthMm === first!.after.widthMm - first!.before.widthMm;
  return first!.of === 'profile' && next.of === 'profile' && next.after.aspect - next.before.aspect === first!.after.aspect - first!.before.aspect;
});

/** The one axle whose tyres were changed; null where all four were, and the larger of the two changes is told. */
const axleOf = ({ changed }: Chain): Axle | null => {
  const [first] = changed;
  return changed.length === 1 && (first!.of === 'width' || first!.of === 'profile' || first!.of === 'pressure') ? (first!.axle ?? null) : null;
};
const byAxle = (axle: Axle | null, both: string, front: string, rear: string): string => (axle === null ? both : axle === 0 ? front : rear);

/** What was changed: the first of the changes tells, of its own axle where the other's was not the same. */
function changeCell(chain: Chain): Cell {
  const [first] = chain.changed;
  if (!first) return { icon: CHANGE_ICONS.type, number: '0', words: t('нічого не змінено') };
  const of = (number: string, words: string): Cell => ({ icon: CHANGE_ICONS[first.of], number, words });
  const axle = oneChange(chain) ? axleOf(chain) : ('axle' in first && first.axle !== undefined ? first.axle : null);
  switch (first.of) {
    case 'type': return of(TYRE_NAMES[first.after], t('були {type}', { type: inSentence(first.before) }));
    case 'width': return of(t('{n} мм', { n: signed(first.after.widthMm - first.before.widthMm) }), byAxle(axle, t('ширина шин'), t('ширина спереду'), t('ширина ззаду')));
    case 'profile': return of(sizeText(first.after), t('був {size}', { size: sizeText(first.before) }));
    case 'pressure': return of(t('{n} бар', { n: signed(first.after - first.before, 1) }), byAxle(axle, t('тиск'), t('тиск спереду'), t('тиск ззаду')));
    case 'tread': return of(t('{n} мм', { n: signed(first.after - first.before, 1) }), t('протектор'));
    case 'water': return of(t('{n} мм', { n: signed(first.after - first.before, 1) }), t('вода на дорозі'));
    case 'temperature': return of(t('{n} °C', { n: signed(first.after - first.before) }), t('дорога, тепер {at}', { at: degrees(first.after) }));
    case 'surface': return of(surfaceName(first.after), t('було: {road}', { road: surfaceName(first.before).toLowerCase() }));
    case 'speed': return of(t('{n} км/год', { n: signed(mpsToKmh(first.after) - mpsToKmh(first.before)) }), t('швидкість'));
  }
}

function patchCell(chain: Chain): Cell {
  const { patch } = chain;
  const axle = axleOf(chain);
  const words = !moved(patch) ? t('пляма та сама')
    : patch.of === 'length' ? byAxle(axle, t('довжина плями'), t('довжина плями спереду'), t('довжина плями ззаду'))
      : patch.of === 'dry' ? byAxle(axle, t('суха пляма'), t('суха пляма спереду'), t('суха пляма ззаду'))
        : byAxle(axle, t('просідання'), t('просідання спереду'), t('просідання ззаду'));
  return { icon: PATCH_ICON, number: share(patch), words };
}

const frictionCell = (chain: Chain): Cell => ({
  icon: FRICTION_ICON,
  number: share(chain.friction),
  words: moved(chain.friction) ? byAxle(axleOf(chain), t('тертя'), t('тертя спереду'), t('тертя ззаду')) : t('тертя те саме'),
});

function carCell(chain: Chain, car = chain.car): Cell {
  const axle = axleOf(chain);
  const words = !moved(car) ? t('авто те саме')
    : car.of === 'bend' ? t('межа в повороті')
      : car.of === 'floats' ? byAxle(axle, t('швидкість спливання'), t('швидкість спливання спереду'), t('швидкість спливання ззаду'))
        : car.of === 'sameRevs' ? t('швидкість на тих самих обертах')
          : byAxle(axle, t('відгук на кермо'), t('відгук передніх шин'), t('відгук задніх шин'));
  return { icon: CAR_ICONS[car.of], number: share(car), words };
}

const ONLY_WORDS: Readonly<Record<OnlyWhere, () => string>> = {
  inWater: () => t('На мокрій дорозі без калюж протектор у моделі нічого не міняє.'),
  afloat: () => t('Шини вже спливли, тож тримати нічим.'),
  noLaw: () => t('Тут модель такого зв’язку не враховує.'),
  little: () => t('Тут ця зміна майже нічого не дає.'),
};

/** What stands after the chain: the second outcome, and what the figures do not cover. */
export function chainNote(chain: Chain): string {
  const second = chain.outcomes[1];
  const also = second ? carCell(chain, second) : null;
  const { only, outcomes } = chain;
  return [
    // The one cell that did move is not denied.
    only === 'little' && [chain.patch, chain.car].some(moved) ? t('Решта тут майже не міняється.') : only ? ONLY_WORDS[only]() : '',
    also ? t('А ще {what}: {n}.', { what: also.words, n: also.number }) : '',
    outcomes.some((effect) => effect.of === 'floats' && effect.puddle) ? t('Калюжа {n} мм.', { n: num(PUDDLE) }) : '',
  ].filter(Boolean).join(' ');
}

const cellsOf = (chain: Chain): readonly Cell[] => [changeCell(chain), patchCell(chain), frictionCell(chain), carCell(chain)];

/** The chain in one line, for a phone's folded strip and for whoever does not see the pictograms. */
export function chainText(chain: Chain): string {
  const { car, friction, patch } = chain;
  const change = changeCell(chain);
  const by = (effect: Effect): { n: string } => ({ n: share(effect) });
  const off = percent(Math.abs(car.change)).slice(1);
  const outcome = !moved(car) ? t('авто те саме')
    : car.of === 'bend' ? t('межа {n}', by(car))
      : car.of === 'floats' ? (car.change < 0 ? t('спливає на {n} раніше', { n: off }) : t('спливає на {n} пізніше', { n: off }))
        : car.of === 'sameRevs' ? t('швидкість {n}', by(car)) : t('відгук {n}', by(car));
  return [
    change.number,
    !moved(patch) ? t('пляма та сама') : patch.of === 'dry' ? t('суха пляма {n}', by(patch)) : patch.of === 'length' ? t('пляма {n}', by(patch)) : t('просідання {n}', by(patch)),
    moved(friction) ? t('тертя {n}', by(friction)) : t('тертя те саме'),
    outcome,
  ].join(' → ');
}

const cellsHtml = (cells: readonly Cell[], note: string): string => `<ol class="ty-chain">${cells
  .map(({ icon: paths, number, words }) => `<li>${icon(paths)}<span><b>${esc(number)}</b><small>${esc(words)}</small></span></li>`)
  .join('')}</ol><p class="ty-chain-note">${esc(note)}</p>`;

export const chainHtml = (chain: Chain): string => cellsHtml(cellsOf(chain), chainNote(chain));

/** A strip of effects in a card of state: `line` is all of it for a phone's folded strip. */
export interface EffectStrip {
  readonly line: string;
  readonly cells: readonly Cell[];
  readonly note: string;
}

export class ChainStrip {
  private readonly card: StatusCard;
  private html = '';

  constructor(card: StatusCard) {
    this.card = card;
  }

  /** `whose` names the tyres the chain is of, where the page shows others beside them. */
  show(chain: Chain | null, whose = ''): void {
    this.draw(chain && {
      line: whose ? `${whose}: ${chainText(chain)}` : chainText(chain),
      cells: cellsOf(chain),
      note: [whose && t('Тут ланцюжок про {type}.', { type: whose.charAt(0).toLowerCase() + whose.slice(1) }), chainNote(chain)].filter(Boolean).join(' '),
    });
  }

  /** The same strip with a page's own effects. */
  draw(strip: EffectStrip | null): void {
    this.card.show(strip !== null);
    if (!strip) return;
    const { line: title } = strip;
    const html = cellsHtml(strip.cells, strip.note);
    if (html === this.html) return;
    this.html = html;
    // The card's own line is what the shell folds into the strip; the cells stand after it.
    this.card.set({ title });
    this.card.el.querySelector('.ty-chain-box')?.remove();
    const box = document.createElement('div');
    box.className = 'ty-chain-box';
    box.innerHTML = html;
    this.card.el.append(box);
  }
}
