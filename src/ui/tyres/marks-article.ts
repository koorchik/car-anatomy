// «What is written on a tyre»: a sidewall drawn with every mark that can stand on one, each explained as it is opened, the
// code of any other tyre typed in, and the classes of the EU label with their limits. The numbers of the rules are data
// (src/data/tyre-marks.ts), the code is read by the same decoder the 3D wheel is built from (decodeSidewall), and the
// tyre is nobody's: no brand stands on it.

import { EU_LABEL, MARKED_TYRE, MARK_SOURCES, UTQG_TRACTION, type ClassLimits } from '../../data/tyre-marks.ts';
import { plural, t } from '../../i18n/t.ts';
import { TYRE_TYPES } from '../../tyres/types.ts';
import { decodeSidewall, isInchSize, type Construction, type SidewallCode } from '../../vehicle/tyre-sidewall.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';
import './marks.css';
import { esc, mm, num } from './words.ts';

const MARKS = ['size', 'service', 'ms', 'snow', 'maker', 'dot', 'grades'] as const;
type Mark = (typeof MARKS)[number];

const source = (id: keyof typeof MARK_SOURCES): string => `<a href="${esc(MARK_SOURCES[id].url)}" target="_blank" rel="noopener">${esc(MARK_SOURCES[id].title)}</a>`;
const sources = (...ids: (keyof typeof MARK_SOURCES)[]): string => `<p class="ty-note">${t('Джерело: {link}', { link: ids.map(source).join(', ') })}</p>`;

const DATE_CODE = `${String(MARKED_TYRE.week).padStart(2, '0')}${String(MARKED_TYRE.year).slice(-2)}`;
const GRADES = `TREADWEAR ${MARKED_TYRE.treadwear} TRACTION ${MARKED_TYRE.traction} TEMPERATURE ${MARKED_TYRE.temperature}`;

/** The code parted where the size ends and the load begins, with a space there or without: '235/55 R19' and '105V XL'. */
export function codeParts(code: string): readonly [size: string, service: string] {
  const m = /^(.*?[RDB-]\s*-?\s*\d{2}(?:\.\d)?(?:\s*C(?![A-Z]))?)\s*(.*)$/.exec(code.trim().toUpperCase());
  return m ? [m[1]!, m[2]!] : [code.trim(), ''];
}

// ---- The drawing: the upper part of a sidewall, its marks along two arcs round the hub

const VIEW = { width: 340, height: 200, hub: 262, tread: 254, wall: 238, big: 196, small: 158, rim: 134 };
const arc = (r: number): string => {
  const half = VIEW.width / 2;
  const reach = Math.min(half + 24, r * 0.985);
  const drop = Math.sqrt(r * r - reach * reach);
  return `M${(half - reach).toFixed(1)} ${(VIEW.hub - drop).toFixed(1)}A${r} ${r} 0 0 1 ${(half + reach).toFixed(1)} ${(VIEW.hub - drop).toFixed(1)}`;
};
/** Something that stands upright on the arc of radius `r`, `turn` degrees from the top. */
const standing = (mark: Mark, turn: number, r: number, inside: string): string =>
  `<g class="ty-mark" data-mark="${mark}" transform="rotate(${turn} ${VIEW.width / 2} ${VIEW.hub}) translate(${VIEW.width / 2} ${VIEW.hub - r})">${inside}</g>`;
/** Three peaks with a snowflake in them, as the winter mark is drawn on a sidewall. */
const SNOW = '<path d="M-15 2l7-13 3 4 5-10 5 10 3-4 7 13z"/><path d="M0-8v8M-3.5-6l7 4M3.5-6l-7 4"/>';

export function sidewallSvg(code: string): string {
  const [size, service] = codeParts(code);
  const long = size.length + service.length > 18;
  return `<svg class="ty-sidewall" viewBox="0 0 ${VIEW.width} ${VIEW.height}" role="img" aria-label="${esc(t('Боковина шини з написами: {code}', { code }))}">
      <defs><path id="typ-arc-big" d="${arc(VIEW.big)}"/><path id="typ-arc-small" d="${arc(VIEW.small)}"/></defs>
      <circle class="ty-wall-tread" cx="${VIEW.width / 2}" cy="${VIEW.hub}" r="${VIEW.tread}"/>
      <circle class="ty-wall" cx="${VIEW.width / 2}" cy="${VIEW.hub}" r="${VIEW.wall}"/>
      <circle class="ty-wall-rim" cx="${VIEW.width / 2}" cy="${VIEW.hub}" r="${VIEW.rim}"/>
      <text class="ty-mark-big${long ? ' long' : ''}"><textPath href="#typ-arc-big" startOffset="50%" text-anchor="middle"><tspan class="ty-mark" data-mark="size">${esc(size)}</tspan>${service ? ` <tspan class="ty-mark" data-mark="service">${esc(service)}</tspan>` : ''}</textPath></text>
      ${standing('maker', -44, VIEW.big, '<text text-anchor="middle">N0</text>')}
      ${standing('ms', 40, VIEW.big, '<text text-anchor="middle">M+S</text>')}
      ${standing('snow', 51, VIEW.big, SNOW)}
      <text class="ty-mark-small"><textPath href="#typ-arc-small" startOffset="50%" text-anchor="middle"><tspan class="ty-mark" data-mark="dot">DOT ··· ······ ${DATE_CODE}</tspan><tspan dx="12" class="ty-mark" data-mark="grades">${GRADES}</tspan></textPath></text>
    </svg>`;
}

// ---- The words

const CONSTRUCTION: Readonly<Record<Construction, () => string>> = { radial: () => t('радіальний'), bias: () => t('діагональний'), 'bias-belted': () => t('діагональний із брекером') };

/** What a code says, for the two marks it is made of. */
export function sizeWords(read: SidewallCode): string {
  const { size: { widthMm, aspect, rimIn }, construction, sidewallMm, outerDiameterMm, aspectAssumed } = read;
  return [
    t('Ширина {width}. Боковина — {aspect} % від неї, тобто {wall} заввишки.', { width: mm(widthMm), aspect: num(aspect), wall: mm(sidewallMm) }),
    aspectAssumed ? t('Цього відсотка в написі немає: узято звичайний для старих шин.') : '',
    t('Каркас {kind}. Обід {rim}″, тобто {rimMm}, а все колесо {outer} у діаметрі.', { kind: CONSTRUCTION[construction](), rim: num(rimIn, rimIn % 1 ? 1 : 0), rimMm: mm(25.4 * rimIn), outer: mm(outerDiameterMm) }),
  ].filter(Boolean).join(' ');
}

export function serviceWords(read: SidewallCode): string {
  const { loadIndex, loadKg, speedSymbol, speedKmh, speedAbove } = read;
  const load = loadIndex === null ? '' : loadKg === null ? t('Індексу навантаження {index} немає в нашій таблиці.', { index: loadIndex }) : t('{index} — індекс навантаження: {kg} кг на одну шину.', { index: loadIndex, kg: num(loadKg) });
  const speed = speedSymbol === null || speedKmh === null
    ? ''
    : speedAbove
      ? t('{symbol} — індекс швидкості: понад {v} км/год.', { symbol: speedSymbol, v: num(speedKmh) })
      : t('{symbol} — індекс швидкості: до {v} км/год.', { symbol: speedSymbol, v: num(speedKmh) });
  return [load, speed].filter(Boolean).join(' ') || t('У цьому написі індексів навантаження й швидкості немає.');
}

const weekText = (week: number): string => t('{n}-й тиждень', { n: week });

const ENTRIES: Readonly<Record<Mark, { title(): string; body(): string }>> = {
  size: { title: () => t('Розмір'), body: () => '<p id="typ-mark-size"></p>' },
  service: {
    title: () => t('Навантаження й швидкість'),
    body: () => `<p id="typ-mark-service"></p>
      <p>${t('XL означає посилену шину: вона витримує більше навантаження, ніж звичайна того самого розміру, і це вже враховано в індексі.')}</p>
      <p class="ty-note">${t('Таблиці індексів — ETRTO, у переказі Вікіпедії: {link}', { link: source('indices') })}</p>`,
  },
  ms: {
    title: () => t('M+S: болото і сніг'),
    body: () => `<p>${t('Mud and snow. Каже лише, що рисунок протектора крупний. Випробування на снігу за цим знаком немає, тож про зиму він не каже нічого.')}</p>
      <p>${t('У Німеччині з 1 жовтня 2024 року самого M+S для снігу й льоду вже не досить: потрібна сніжинка.')}</p>${sources('winter', 'germany')}`,
  },
  snow: {
    title: () => t('Сніжинка на тлі гори (3PMSF)'),
    body: () => `<p>${t('Шина пройшла випробування на снігу проти еталонної. Саме за цим знаком упізнають зимову й справжню всесезонну. Про лід він не каже нічого: для нього в етикетки ЄС є окремий знак.')}</p>${sources('winter', 'label')}`,
  },
  maker: {
    title: () => t('N0, N1…: версія для Porsche'),
    body: () => `<p>${t('Літеру N отримує шина, яку зробили за вимогами Porsche, підігнали під модель авто й перевірили на ній.')}</p>
      <p>${t('Цифра, як видно з прикладу, розрізняє версії: 718 Cayman GT4 отримав шини нової специфікації N1, і Porsche писала, що в неї нова суміш протектора, краща на сухому.')}</p>${sources('porsche', 'gt4')}`,
  },
  dot: {
    title: () => t('DOT: коли зроблено'),
    body: () => `<p>${t('Останні чотири цифри — тиждень і рік. {code}: {week} {year} року. Перед ними стоять код заводу й код, яким виробник позначає шину, а на старіших шинах замість другого код розміру.', { code: DATE_CODE, week: weekText(MARKED_TYRE.week), year: MARKED_TYRE.year })}</p>${sources('dot')}`,
  },
  grades: {
    title: () => t('TREADWEAR, TRACTION, TEMPERATURE'),
    body: () => `<p>${t('Американські оцінки (UTQG). TREADWEAR {n}: на випробувальному маршруті шина зношується в {times} повільніше за шину з числом 100.', { n: MARKED_TYRE.treadwear, times: timesText(MARKED_TYRE.treadwear / 100) })}</p>
      <p>${t('TRACTION — тертя заблокованого колеса на мокрому асфальті й мокрому бетоні: AA понад {aa} і {aaConcrete}, A понад {a} і {aConcrete}, B понад {b} і {bConcrete}, інакше C. TEMPERATURE — чи витримує шина нагрів на стенді, від A до C.', tractionLimits())}</p>
      <p>${t('Оцінки ставить сам виробник, а закон вимагає, щоб шина до них дотягувала. Тож число може бути й нижчим за те, на що вона здатна.')}</p>
      <p>${t('Чого тут немає: поворотів, розгону, спливання на воді й найбільшого зчеплення перед блокуванням. Тож за літерою A не видно, як шина поводиться з ABS. А зимові з глибоким протектором цих оцінок не мають зовсім.')}</p>${sources('utqg')}`,
  },
};

/** What each traction grade must be over, on asphalt and on concrete. */
function tractionLimits(): Record<string, string> {
  const { AA, A, B } = UTQG_TRACTION;
  return {
    aa: num(AA.asphalt, 2), aaConcrete: num(AA.concrete, 2),
    a: num(A.asphalt, 2), aConcrete: num(A.concrete, 2),
    b: num(B.asphalt, 2), bConcrete: num(B.concrete, 2),
  };
}

function timesText(n: number): string {
  return plural(n, { one: t('{n} раз', { n }), few: t('{n} рази', { n }), many: t('{n} разів', { n }) });
}

/** '6,6–7,7', or the open end of the best and of the worst class. */
function limits([from, to]: ClassLimits, digits: number): string {
  if (from === null) return t('до {n}', { n: num(to!, digits) });
  return to === null ? t('від {n}', { n: num(from, digits) }) : `${num(from, digits)}–${num(to, digits)}`;
}

const labelHtml = (): string => `<h3>${t('Етикетка ЄС')}</h3>
    <p>${t('Це наклейка на новій шині, а не напис на боковині. Обидва головні класи йдуть від A, найкращого, до E.')}</p>
    <table class="ty-table ty-label">
      <thead><tr><th scope="col">${t('Клас')}</th><th scope="col">${t('Опір кочення, Н на кН ваги')}</th><th scope="col">${t('Гальмування на мокрому, індекс G')}</th></tr></thead>
      <tbody>${EU_LABEL.map(({ id, rolling, wetGrip }) => `<tr data-class="${id}"><th scope="row">${id}</th><td>${limits(rolling, 1)}</td><td>${limits(wetGrip, 2)}</td></tr>`).join('')}</tbody>
    </table>
    <p class="ty-note" id="typ-label-type"></p>
    <ul>
      <li>${t('Шум: A, якщо шина принаймні на 3 дБ тихіша за дозволене, B, якщо в межах дозволеного, C, якщо гучніша. Поруч стоять самі децибели.')}</li>
      <li>${t('Сніжинка на тлі гори: шина пройшла випробування на снігу. Окремий знак із льодом: пройшла й на льоду.')}</li>
      <li>${t('Чого на етикетці немає: сухої дороги, поворотів, спливання й того, на скільки кілометрів шини вистачить.')}</li>
    </ul>${sources('label')}`;

export const marksHtml = (): string => `<h3 id="typ-marks-title" tabindex="-1">${t('Що написано на шині')}</h3>
    <p>${t('Приклад без марки: всесезонна шина, на якій зібрано всі позначки одразу. Торкнися напису.')}</p>
    <div class="ty-marks">
    <label class="ty-ctl ty-code"><span class="ty-ctl-head"><span>${t('Напис твоєї шини')}</span></span>
      <input type="text" id="typ-code" value="${esc(MARKED_TYRE.code)}" spellcheck="false" autocomplete="off" autocapitalize="characters" /></label>
    <p class="ty-note" id="typ-code-note" role="status"></p>
    <div id="typ-sidewall"></div>
    <div id="typ-marks-list">${MARKS.map((mark) => `<details class="ty-mark-entry" data-mark="${mark}" name="typ-mark"><summary>${ENTRIES[mark].title()}</summary>${ENTRIES[mark].body()}</details>`).join('')}</div>
    </div>
    ${labelHtml()}`;

/** The article at work: a mark tapped on the drawing opens its explanation, one opened lights its mark, and a code typed in is drawn and read. */
export class MarksArticle {
  private readonly root: HTMLElement;

  constructor(root: HTMLElement) {
    this.root = root;
    root.innerHTML = marksHtml();
    const input = this.find<HTMLInputElement>('#typ-code');
    input.addEventListener('input', () => this.read(input.value));
    this.find('#typ-sidewall').addEventListener('click', (event) => {
      const mark = (event.target as Element).closest('[data-mark]')?.getAttribute('data-mark');
      if (mark) this.open(mark as Mark);
    });
    for (const entry of this.entries()) entry.addEventListener('toggle', () => this.light());
    this.draw(MARKED_TYRE.code, decodeSidewall(MARKED_TYRE.code)!);
    this.find<HTMLDetailsElement>('details[data-mark="size"]').open = true;
  }

  /** The class of rolling resistance the model gives this type. */
  setType(type: TyreId): void {
    const { value } = TYRE_TYPES[type].rolling;
    this.find('#typ-label-type').textContent = t('Опір кочення шин цього типу модель бере з класу {id}: це оцінка.', { id: value });
    for (const row of this.root.querySelectorAll<HTMLElement>('.ty-label tr[data-class]')) row.classList.toggle('ty-here', row.dataset.class === value);
  }

  private find<T extends Element = HTMLElement>(selector: string): T {
    return this.root.querySelector<T>(selector)!;
  }

  private entries(): NodeListOf<HTMLDetailsElement> {
    return this.root.querySelectorAll<HTMLDetailsElement>('details[data-mark]');
  }

  /** The visitor's code, beside the example's other marks; one that is no size leaves the last good one on the drawing and says so. */
  private read(code: string): void {
    const read = decodeSidewall(code);
    this.find('#typ-code-note').textContent = read ? (code.trim().toUpperCase() === MARKED_TYRE.code ? '' : t('Решта позначок на малюнку — з прикладу.')) : isInchSize(code) ? t('Це розмір у дюймах, а ми розбираємо лише метричний.') : t('Не схоже на розмір шини. Приклад: {code}', { code: MARKED_TYRE.code });
    if (read) this.draw(code.trim().toUpperCase(), read);
  }

  private draw(code: string, read: SidewallCode): void {
    this.find('#typ-sidewall').innerHTML = sidewallSvg(code);
    this.find('#typ-mark-size').textContent = sizeWords(read);
    this.find('#typ-mark-service').textContent = serviceWords(read);
    this.light();
  }

  private open(mark: Mark): void {
    const entry = this.find<HTMLDetailsElement>(`details[data-mark="${mark}"]`);
    entry.open = true;
    entry.scrollIntoView({ block: 'nearest' });
  }

  private light(): void {
    const open = [...this.entries()].find((entry) => entry.open)?.dataset.mark;
    for (const mark of this.root.querySelectorAll('.ty-sidewall [data-mark]')) mark.classList.toggle('on', mark.getAttribute('data-mark') === open);
  }
}
