// «About the tyres» of a type's page: what kind of tyre it is, in one paragraph, with the figures the model reckons with
// and what they are worth. The full articles come with the types' pages (stage T2c).

import { t } from '../../i18n/t.ts';
import { modelOpening } from '../../shell/model-note.ts';
import type { FigureStatus } from '../../tyres/types.ts';
import { TYRE_TYPES } from '../../tyres/types.ts';
import { treadMarks } from '../../tyres/warmth.ts';
import { TYRE_GROUPS, type TyreId } from '../../vehicle/vehicle.ts';
import { attackTypeHref } from './attack-pages.ts';
import { mm, num } from './words.ts';

const ARTICLES: Partial<Record<TyreId, () => string>> = {
  street: () => t('Швидка літня шина: м’якша суміш, ніж у звичайної, широкі суцільні ребра протектора посередині й чотири канавки для води. Вона вже тепла на звичайній дорозі, тому тримає з перших метрів, а на снігу й на льоду майже безпорадна.'),
  semi: () => t('Напівслік: шина для треку, на якій дозволено приїхати на трек дорогою. Канавок мало, блоки великі, тож протектор менше гнеться й тримає більше. Платить вона за це холодом і водою: поки гума не прогрілась, вона тримає помітно гірше, ніж уміє.'),
  slick: () => t('Слік: протектор без жодної канавки. Уся пляма працює на сухому, блокам нема куди гнутися. На мокрому воді нема куди дітися, тож шина спливає раніше за будь-яку з канавками, а холодна тримає гірше. Це шина лише для треку.'),
  classic: () => t('Шина старого зразка: вузькі суцільні ребра, висока боковина й гума минулих десятиліть. Тримає менше за сучасну, а наскільки саме, це наша оцінка: відкритих тестів таких шин ми не знайшли. Каркас у них часто діагональний, його можна поставити внизу «Налаштувати».'),
};

const statusWords = (status: FigureStatus): string => ({ measured: t('виміряно'), secondary: t('з вторинного джерела'), estimate: t('оцінка') })[status];

const TRACK: readonly TyreId[] = TYRE_GROUPS.track;

/** A track type's way to its laps, on the page's car; the page keeps the address up with the car (showAttackLink). */
const attackHtml = (id: TyreId): string => (TRACK.includes(id) ? `<p>${t('Для кола головне тепло: гума гріється коло за колом, а холодна тримає гірше.')} <a id="typ-attack" href="${attackTypeHref(id)}">${t('Подивитися цей тип на час')}</a></p>` : '');

export function showAttackLink(link: HTMLElement | null, id: TyreId, car: string): void {
  link?.setAttribute('href', attackTypeHref(id, car));
}

export function typeArticleHtml(id: TyreId): string {
  const { dry, tread, grooves } = TYRE_TYPES[id];
  const { from, to } = treadMarks(id);
  const row = (label: string, value: string, status: FigureStatus): string => `<tr><th scope="row">${label}</th><td>${value}</td><td>${statusWords(status)}</td></tr>`;
  return `<p>${ARTICLES[id]?.() ?? ''}</p>${attackHtml(id)}
    <table class="ty-table ty-facts"><tbody>
      ${row(t('Тертя на сухому'), num(dry.mu.value, 2), dry.mu.status)}
      ${row(t('Протектор працює'), t('{from}…{to} °C', { from: num(from), to: num(to) }), dry.window.status)}
      ${row(t('Новий протектор'), mm(tread.value), tread.status)}
      ${row(t('Протектор, що відводить воду'), t('{n} %', { n: num(100 * grooves.value) }), grooves.status)}
    </tbody></table>
    <p class="ty-note">${t('Тип, а не марка: у межах одного типу шини різних виробників різняться між собою не менше, ніж сусідні типи.')}</p>`;
}

export const typeModelHtml = (): string => `<p class="ty-note">${modelOpening()}</p>`;
