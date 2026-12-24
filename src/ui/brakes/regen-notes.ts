// The words of the scene 'Regeneration': what holds the motors back, what the left panel tells of a record, and the
// legend. The numbers are the record's (regen-figures.ts).

import { ACCEPT_COLD, ACCEPT_FULL_TO, ACCEPT_WARM, acceptedW, HANDOVER_FROM, HANDOVER_TO, REGEN_LEVEL_G, type BlendMode, type BlendScheme, type RegenLimit, type TractionBattery } from '../../brakes/blend.ts';
import type { BlendRecord } from '../../brakes/runs/blend-record.ts';
import { Celsius } from '../../brakes/units.ts';
import { t } from '../../i18n/t.ts';
import { PORTION_J } from '../../scene/brakes/energy-flow.ts';
import { HEAT_LEGEND } from '../../scene/brakes/heat-material.ts';
import { FORCE_M_PER_KN } from '../../scene/brakes/regen-model.ts';
import { BRAKING_SHARE, TRACTION_BATTERY } from '../../scene/palette.ts';
import { energyShares, footN, type Handover } from './regen-figures.ts';
import type { RegenSetup } from './regen-setup.ts';
import { inG, num } from './words.ts';

export const modeName = (id: BlendMode): string => ({ motor: () => t('Лише мотори'), blend: () => t('Змішано'), friction: () => t('Лише гальма') })[id]();

/** A figure keeps its unit at the end of a line. */
const kept = (text: string): string => text.replace(/(\d) (g|°C)(?!\w)/g, '$1\u00a0$2');

export const schemeNote = (id: BlendScheme): string =>
  kept(
    {
      accelerator: () => t('Коли водій відпускає газ, мотори гальмують і дають до {g}. Якщо цього мало, він це помічає й додає ногою.', { g: inG(REGEN_LEVEL_G.accelerator) }),
      'by-wire': () => t('Педаль по дроту, як у Prius: водій тисне одну педаль, а силу ділить електроніка: до {g} дають мотори, решту додає насос. Авто те саме, змінено лише педаль.', { g: inG(REGEN_LEVEL_G['by-wire']) }),
    }[id](),
  );

/** What keeps a battery from taking all it could: it is full, or the worse of nearly full and cold. */
export function batteryShort(battery: TractionBattery, { soc, batteryC }: Pick<RegenSetup, 'soc' | 'batteryC'>): 'full' | 'nearly-full' | 'cold' {
  if (soc >= 1) return 'full';
  return acceptedW(battery, soc, ACCEPT_WARM) < acceptedW(battery, 0, Celsius(batteryC)) ? 'nearly-full' : 'cold';
}

/** Why the motors give what they give at this moment. */
export function limitText(limit: RegenLimit, battery: TractionBattery, setup: Pick<RegenSetup, 'soc' | 'batteryC' | 'scheme'>): string {
  return {
    asked: () => t('дають усе, що треба'),
    level: () => t('дають свій найбільший рівень, {g}', { g: inG(REGEN_LEVEL_G[setup.scheme]) }),
    torque: () => t('момент уже найбільший'),
    power: () => t('потужність уже найбільша'),
    battery: () =>
      ({
        full: () => t('батарея повна й нічого не приймає'),
        'nearly-full': () => t('майже повна батарея приймає мало'),
        cold: () => t('холодна батарея приймає мало'),
      })[batteryShort(battery, setup)](),
    speed: () => t('перед самою зупинкою відпускають'),
    grip: () => t('шини не тримають більше'),
    'anti-lock': () => t('працює ABS, мотори відпустили'),
    off: () => t('вимкнено'),
  }[limit]();
}

const kj = (j: number): string => t('{n} кДж', { n: num(j / 1000) });

/** A line of the energy: its name, its figure and its share of the bar over them. */
const row = (key: string, name: string, j: number): string => `<div><dt><i class="brk-key" data-energy="${key}" aria-hidden="true"></i>${name}</dt><dd>${kj(j)}</dd></div>`;

/** What the record tells: where the energy went, the discs against the same stop on the pads alone (null until it comes, or for good), and the way. */
export function regenFiguresHtml(r: BlendRecord, pads: BlendRecord | null, setup: RegenSetup, padsFailed = false): string {
  const { result } = r;
  const shares = energyShares(result);
  const all = shares.battery + shares.motors + shares.pads + shares.tyres + shares.road;
  const parts = [
    ['battery', t('повернулося в батарею'), shares.battery],
    ['motors', t('втрачено в моторах'), shares.motors],
    ['pads', t('стало теплом у гальмах'), shares.pads],
    ['tyres', t('забрали шини, коли ковзали'), shares.tyres],
    ['road', t('забрали опір повітря й кочення'), shares.road],
  ] as const;
  const bar = parts.map(([key, , j]) => `<i data-energy="${key}" style="width:${((100 * j) / all).toFixed(2)}%"></i>`).join('');
  const own = setup.mode === 'friction';
  const discs = kept(t('спереду {a} °C, ззаду {b} °C', { a: num(result.surface[0]), b: num(result.surface[1]) }));
  const against = own
    ? t('Мотори вимкнено, тож усе дісталося дискам.')
    : pads
      ? kept(t('Те саме гальмування лише колодками: {a} і {b} °C.', { a: num(pads.result.surface[0]), b: num(pads.result.surface[1]) }))
      : padsFailed
        ? t('Те саме гальмування лише колодками порахувати не вдалося.')
        : t('Рахую те саме гальмування лише колодками…');
  const stopped = result.end === 'stopped';
  return `<h3>${t('Куди поділася енергія')}</h3>
    <p class="brk-big"><b>${t('{n} %', { n: num((100 * shares.battery) / all) })}</b></p>
    <p>${t('енергії авто повернулося в батарею за це гальмування')}</p>
    <div class="brk-energy" style="--m:${BRAKING_SHARE.motor};--f:${BRAKING_SHARE.friction}"><div class="brk-energy-bar" aria-hidden="true">${bar}</div>
    <dl class="brk-facts">${parts.filter(([, , j]) => j >= 500).map(([key, name, j]) => row(key, name, j)).join('')}</dl></div>
    <h3>${t('Найбільший нагрів дисків')}</h3>
    <p class="brk-big"><b>${discs}</b></p>
    <p>${against}</p>
    <h3>${t('Шлях')}</h3>
    <p class="brk-big"><b>${stopped ? t('{m} м за {s} с', { m: num(result.metres), s: num(result.seconds, 1) }) : t('ще котиться')}</b></p>
    <p>${stopped ? wayNote(r, pads, setup) : t('За {s} с самі мотори авто не зупинили.', { s: num(result.seconds) })}</p>`;
}

function wayNote(r: BlendRecord, pads: BlendRecord | null, setup: RegenSetup): string {
  if (setup.mode === 'motor') return t('На швидкості, меншій за {v} км/год, мотори вже не гальмують, і далі авто сповільнюють лише повітря й шини.', { v: num(3.6 * HANDOVER_TO) });
  const foot = footN(r);
  const press = foot < 1 ? t('Педалі гальма водій не торкався.') : t('Нога тисне на педаль гальма із силою щонайбільше {n} Н.', { n: num(foot) });
  if (setup.mode === 'friction' || !pads || pads.result.end !== 'stopped') return press;
  const more = r.result.metres - pads.result.metres;
  if (Math.abs(more) < 1) return `${press} ${t('Шлях такий самий, як лише з колодками.')}`;
  return `${press} ${more > 0 ? t('Це на {n} м довше, ніж лише з колодками.', { n: num(more) }) : t('Це на {n} м коротше, ніж лише з колодками.', { n: num(-more) })}`;
}

/** How the hand-over felt. */
export function handoverHtml(h: Handover | null, setup: RegenSetup): string {
  const why = t('Що повільніше крутиться мотор, то менше енергії він дає, а біля нуля вже витрачав би її сам. Тому від {a} до {b} км/год він поступово відпускає.', { a: num(3.6 * HANDOVER_FROM), b: num(3.6 * HANDOVER_TO) });
  let text: string;
  if (h) {
    text = h.slipping
      ? t('Дорога слизька: щойно колодки підхопили, колеса почали блокуватися, і ABS відпустила їх. Тому сповільнення просідає на {n} %.', { n: num(100 * h.sag) })
      : setup.scheme === 'by-wire'
        ? h.sag < 0.06
          ? t('Колодки підхоплюють рівно стільки, скільки відпускають мотори: сповільнення просідає лише на {n} %. Педаль під ногою не рухається.', { n: num(100 * h.sag) })
          : t('Насос додає тиск, щойно мотори відпускають, і сповільнення просідає на {n} %.', { n: num(100 * h.sag) })
        : t('Тут колодки додає сам водій, коли помітить, що авто гальмує слабше. Він запізнюється, і сповільнення на мить просідає на {n} %. Перемкни педаль у «Налаштувати» на «По дроту» й порівняй.', { n: num(100 * h.sag) });
  } else text = setup.mode === 'motor' ? t('Колодки вимкнено, тож підхопити гальмування нічому.') : t('Наприкінці мотори вже не гальмували, тож передавати було нічого.');
  return `<h3>${t('Передача колодкам')}</h3><p>${text}</p><p class="brk-note">${why}</p>`;
}

/** What the scene takes for granted, and what follows for the owner of such a car. */
export const regenNotesHtml = (): string => `<h3>${t('Чому такі диски іржавіють')}</h3>
    <p>${t('Під час спокійної їзди колодки майже не торкаються дисків, і волога встигає зробити своє. Тому час від часу варто загальмувати сильніше.')}</p>
    <h3>${t('Що тут — оцінка')}</h3>
    <p class="brk-note">${t('Скільки приймає повна чи холодна батарея, Tesla не публікує. У моделі потужність заряджання починає падати з {a} % заряду й доходить до нуля на 100 %. На холоді вона так само падає до нуля між {warm} і {cold} °C. Ємність батареї взято з преси. Швидкість, на якій мотори відпускають, і реакція водія — теж оцінки.', { a: num(100 * ACCEPT_FULL_TO), warm: num(ACCEPT_WARM), cold: num(ACCEPT_COLD) })}</p>
    <p class="brk-note">${t('Повзунок задає лише силу гальм. Опір повітря й кочення додаються до неї, тож справжнє сповільнення трохи більше.')}</p>`;

const swatch = (shape: string, color: string, text: string): string => `<li><i class="brk-key" data-shape="${shape}" style="--c:${color}" aria-hidden="true"></i>${text}</li>`;

export function regenLegendHtml(): string {
  const scale = HEAT_LEGEND.scale;
  const last = 300;
  const stops = scale.filter((s) => s.celsius <= last).map((s) => `${s.color} ${((100 * (s.celsius - scale[0]!.celsius)) / (last - scale[0]!.celsius)).toFixed(0)}%`);
  return `<h3>${t('Що намальовано на авто')}</h3>
    <ul class="brk-legend">
      ${swatch('dot', BRAKING_SHARE.motor, t('кулька: {n} кДж, що йдуть через мотор у батарею', { n: num(PORTION_J / 1000) }))}
      ${swatch('dot', BRAKING_SHARE.friction, t('кулька: {n} кДж, що стають теплом диска', { n: num(PORTION_J / 1000) }))}
      ${swatch('bar', BRAKING_SHARE.motor, t('стрілка під колесом: сила від мотора'))}
      ${swatch('bar', BRAKING_SHARE.friction, t('її продовження: сила від колодок'))}
      ${swatch('bar', TRACTION_BATTERY.charge, t('заряд батареї: повна, коли заповнено всю довжину'))}
    </ul>
    <p class="brk-note">${t('1 кН = {n} мм. Батарею й шлях кульок намальовано приблизно.', { n: num(1000 * FORCE_M_PER_KN) })}</p>
    <p class="brk-note">${t('Колір диска показує його температуру:')}</p>
    <div class="brk-regen-scale"><i style="background:linear-gradient(90deg, ${stops.join(', ')})" aria-hidden="true"></i><span>20 °C</span><span>300 °C</span></div>`;
}
