// The setup panel every page of the tyres section shares: the road (its temperature, what lies on it, the water) and the
// tyres (their type, the width of each axle, the profile, the pressure, the tread). A page puts roadSettingsHtml() and
// tyreSettingsHtml() where its own controls leave room, works them with one SetupPanel and hides the control whose
// values its lanes or its tyre already give.
//
// Nothing here has an id: the pages of the section stay mounted side by side, and each works the panel under its root.

import { TYRE_NAMES } from '../../data/tyre-names.ts';
import { t } from '../../i18n/t.ts';
import { onSegment, setSegment } from '../../shell/segmented.ts';
import { diameterChange, widthRange, type WidthReason } from '../../tyres/widths.ts';
import { newTread, nominalPressure } from '../../tyres/shod.ts';
import type { Millimetres } from '../../shared/units.ts';
import { ROAD_SURFACE_IDS, type RoadSurfaceId } from '../../vehicle/surface.ts';
import type { TyreDims } from '../../vehicle/tyre-rating.ts';
import { TYRE_IDS, type TyreId } from '../../vehicle/vehicle.ts';
import type { Control } from './chain-pick.ts';
import { roadTemperature, sizeWith } from './lanes.ts';
import { clampNote } from './says.ts';
import { factorySizes, typesUsed, type CompareState } from './state.ts';
import { DEFAULT_SETTINGS, PRESSURE, profileRange, TEMPERATURE, TREAD, WATER, type TyreSettings } from './state-code.ts';
import { WIDTH_CHANGE } from '../../tyres/widths.ts';
import { bar, degrees, mm, num, signed, sizeText, surfaceName } from './words.ts';

type SliderKey = Exclude<keyof TyreSettings, 'speed'>;

const slider = (key: SliderKey, label: string, { min, max, step }: { min: number; max: number; step: number }): string => `<div class="ty-ctl" data-setup="${key}">
      <label for="ty-set-${key}"><span class="ty-ctl-head"><span>${label}</span><output></output></span>
      <input id="ty-set-${key}" type="range" min="${min}" max="${max}" step="${step}" /></label>
      <p class="ty-note"></p>
    </div>`;

export const roadSettingsHtml = (): string => `${slider('temperature', t('Температура дороги'), TEMPERATURE)}
    <div class="ty-ctl">
      <span class="ty-ctl-head"><span>${t('Дорога')}</span></span>
      <div class="segmented" data-setup-surface role="group" aria-label="${t('Дорога')}">${ROAD_SURFACE_IDS.map((s) => `<button type="button" data-v="${s}" aria-pressed="false">${surfaceName(s)}</button>`).join('')}</div>
    </div>
    ${slider('water', t('Вода на дорозі'), WATER)}`;

export const tyreSettingsHtml = (): string => `<div class="ty-ctl" data-setup="type">
      <label><span class="ty-ctl-head"><span>${t('Тип шин')}</span></span>
      <select>${TYRE_IDS.map((id) => `<option value="${id}">${TYRE_NAMES[id]}</option>`).join('')}</select></label>
    </div>
    ${slider('front', t('Ширина спереду'), WIDTH_CHANGE)}
    ${slider('rear', t('Ширина ззаду'), WIDTH_CHANGE)}
    ${slider('profile', t('Профіль'), { min: -3, max: 3, step: 1 })}
    ${slider('pressure', t('Тиск'), PRESSURE)}
    ${slider('tread', t('Протектор'), TREAD)}`;

/** Why a width goes no further, by the bound it stands at. */
export const boundNote = (why: WidthReason): string =>
  ({
    rim: () => t('Далі шина вже не сяде на цей обід (оцінка).'),
    narrowest: () => t('Вужчих дорожніх шин майже не роблять (оцінка).'),
    widest: () => t('Ширших дорожніх шин майже не роблять (оцінка).'),
    diameter: () => t('Далі немає профілю, з яким діаметр лишився б у межах 3 %.'),
  })[why]();

const percentOff = (share: number): string => (Math.abs(share) < 0.0005 ? t('Діаметр заводський') : t('Діаметр {n} %', { n: signed(100 * share, 1) }));

/** What a slider of an axle's width says and how far it goes: the size, how its diameter compares, and why no further. */
export function widthText(factory: TyreDims, change: Millimetres, profile = 0): { text: string; note: string; min: number; max: number } {
  const { min, max, why } = widthRange(factory);
  const size = sizeWith(factory, change, profile);
  return {
    text: size === factory ? t('{size}, заводська', { size: sizeText(size) }) : sizeText(size),
    note: [percentOff(diameterChange(size, factory)) + '.', change === min ? boundNote(why.min) : change === max ? boundNote(why.max) : ''].filter(Boolean).join(' '),
    min, max,
  };
}

export interface SetupHandlers {
  /** A control moved: the setting it changes and which control it was. */
  change(change: Partial<CompareState>, control: Control): void;
}

export class SetupPanel {
  private readonly root: HTMLElement;

  constructor(root: HTMLElement, handlers: SetupHandlers) {
    this.root = root;
    for (const key of ['temperature', 'water', 'front', 'rear', 'profile', 'pressure', 'tread'] as const) {
      this.input(key).addEventListener('input', (event) => handlers.change({ [key]: Number((event.target as HTMLInputElement).value) }, key));
    }
    onSegment(this.surfaces(), (surface) => handlers.change({ surface: surface as RoadSurfaceId }, 'surface'));
    const type = this.box('type').querySelector<HTMLSelectElement>('select')!;
    type.addEventListener('change', () => handlers.change({ types: [type.value as TyreId] }, 'type'));
  }

  private box(key: string): HTMLElement {
    return this.root.querySelector<HTMLElement>(`[data-setup="${key}"]`)!;
  }

  private input(key: SliderKey): HTMLInputElement {
    return this.box(key).querySelector<HTMLInputElement>('input')!;
  }

  private surfaces(): HTMLElement {
    return this.root.querySelector<HTMLElement>('[data-setup-surface]')!;
  }

  private write(key: SliderKey, value: number, text: string, note: string, range: { min: number; max: number } | null = null): void {
    const box = this.box(key);
    const input = this.input(key);
    if (range) {
      input.min = String(range.min);
      input.max = String(range.max);
      input.disabled = range.min === range.max;
    }
    if (Number(input.value) !== value) input.value = String(value);
    input.setAttribute('aria-valuetext', text);
    const put = (el: HTMLElement, words: string): void => {
      if (el.textContent !== words) el.textContent = words;
    };
    put(box.querySelector('output')!, text);
    put(box.querySelector('.ty-note')!, note);
  }

  /** Shows the settings; `hidden` are the controls the page itself stands for. */
  show(state: CompareState, hidden: readonly Control[]): void {
    for (const key of ['type', 'front', 'rear', 'profile', 'pressure', 'tread'] as const) this.box(key).hidden = hidden.includes(key);
    const { surface } = state;
    const [type] = state.types;
    const road = roadTemperature(surface, state.temperature);
    this.write('temperature', state.temperature, degrees(state.temperature), clampNote({ state, road }));
    setSegment(this.surfaces(), surface);
    this.write('water', state.water, surface !== 'wet' ? t('немає') : state.water > 0 ? mm(state.water, 1) : t('тонка плівка'),
      surface !== 'wet' ? t('Вода стоїть лише на мокрій дорозі: торкнися повзунка, і дорога стане мокрою.') : state.water > 0 ? t('Канавки відводять частину води, решта підіймає шину.') : t('Дорога мокра, але калюж немає, як у тестах мокрого тертя.'));
    this.box('type').querySelector('select')!.value = type!;

    const factory = factorySizes(state.car);
    const width = (key: 'front' | 'rear', axle: 0 | 1): void => {
      const { text, note, min, max } = widthText(factory[axle], state[key], state.profile);
      this.write(key, state[key], text, note, { min, max });
    };
    width('front', 0);
    width('rear', 1);
    const steps = profileRange(factory, state);
    this.write('profile', state.profile, state.profile === 0 ? t('найближчий до заводського діаметра') : t('{n} до найближчого', { n: signed(5 * state.profile) }),
      steps.length === 1 ? t('Інший профіль змінив би діаметр більше ніж на 3 %.') : t('Діаметр не відходить від заводського більше ніж на 3 %: інакше брехав би спідометр.'), { min: steps[0]!, max: steps.at(-1)! });
    const usual = nominalPressure(type!);
    this.write('pressure', state.pressure, state.pressure === DEFAULT_SETTINGS.pressure ? t('{n}, звичайний', { n: bar(usual) }) : bar(usual + state.pressure),
      typesUsed(state).length > 1 ? t('Однаково додаємо або випускаємо в усіх п’яти.') : t('Холодний тиск. Звичайний для цього типу {n} (оцінка).', { n: bar(usual) }));
    const deep = Math.max(...typesUsed(state).map(newTread));
    const tread = state.tread ?? deep;
    this.write('tread', tread, state.tread === null ? t('нові шини') : mm(tread, 1), state.tread === null
      ? (typesUsed(state).length > 1 ? t('Кожен тип має свою глибину, від {a} до {b} мм.', { a: num(Math.min(...typesUsed(state).map(newTread))), b: num(deep) }) : t('У нових цього типу {n}.', { n: mm(deep) }))
      : t('Закон дозволяє їздити до 1,6 мм.'), { min: TREAD.min, max: deep });
  }
}
