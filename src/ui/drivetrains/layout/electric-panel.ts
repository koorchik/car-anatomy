// The rows of the panel 'Setup' a car with a motor on each axle has in place of the device between its wheels: the
// program that shares the thrust, the most torque of each motor, how far the torque lags behind its command, how hard the
// motors brake the car and how much power the battery takes then. The masses and 'As from the factory' under them are the
// page's own (setup-panel.ts). Every change goes through the page's edit(), so through editElectric(); the panel only
// shows what came out.

import { ELECTRIC_RANGES, type ElectricNumber, type ElectricSetup } from '../../../drive-layout/edit-electric.ts';
import { SPLIT_MODES, type SplitMode } from '../../../drivetrain/control/motors.ts';
import { t } from '../../../i18n/t.ts';
import { num } from '../words.ts';
import type { PanelHost } from './setup-panel.ts';

const NUMBERS = Object.keys(ELECTRIC_RANGES) as ElectricNumber[];

const MODE_NAMES: Record<SplitMode, () => string> = {
  load: () => t('За навантаженням'),
  '50:50': () => '50:50',
  rear: () => t('Лише задній'),
  front: () => t('Лише передній'),
};
export const modeName = (mode: SplitMode): string => MODE_NAMES[mode]();

const MODE_NOTES: Record<SplitMode, () => string> = {
  load: () => t('Кожна вісь отримує таку саму частку сили, яку частку ваги зараз несе.'),
  '50:50': () => t('Порівну, хоч яка вага на осях. Слабший мотор стримує обидва.'),
  rear: () => t('Передній мотор без струму: авто стає задньопривідним.'),
  front: () => t('Задній мотор без струму: авто стає передньопривідним.'),
};
export const modeNote = (mode: SplitMode): string => MODE_NOTES[mode]();

export const modeChips = (id: string): string =>
  `<div class="dlp-presets" id="${id}" role="group" aria-label="${t('Програма моторів')}">${SPLIT_MODES.map((m) => `<button type="button" class="chip" data-v="${m}" aria-pressed="false">${modeName(m)}</button>`).join('')}</div>`;

/** The mode a click on the chips asks for. */
export const chipMode = (event: Event): SplitMode | undefined => (event.target as HTMLElement).closest<HTMLElement>('button[data-v]')?.dataset.v as SplitMode | undefined;

export function pressChips(box: HTMLElement, value: string): void {
  for (const button of box.querySelectorAll<HTMLElement>('button[data-v]')) button.setAttribute('aria-pressed', String(button.dataset.v === value));
}

const LABELS: Record<ElectricNumber, () => string> = {
  frontNm: () => t('Найбільший момент переднього мотора'),
  rearNm: () => t('Найбільший момент заднього мотора'),
  lagS: () => t('Запізнення моменту'),
  regenG: () => t('Рекуперація без педалі'),
  regenKw: () => t('Батарея приймає не більше'),
};

const slider = (key: ElectricNumber): string => {
  const { min, max, step } = ELECTRIC_RANGES[key];
  return `<div class="dl-ctl" id="dle-${key}-row">
      <label class="dl-ctl-head" for="dle-${key}"><span>${LABELS[key]()}</span><output id="dle-${key}-value" for="dle-${key}"></output></label>
      <span class="dl-track"><input type="range" id="dle-${key}" min="${min}" max="${max}" step="${step}" /></span>
      <p class="dl-note" id="dle-${key}-note"></p>
    </div>`;
};

export const electricPanelHtml = (): string => `<div id="dle-panel" hidden>
    <p class="dl-note" id="dle-as-made"></p>
    <div class="dl-ctl" id="dle-mode-row">
      <label class="dl-ctl-head" for="dle-mode"><span>${t('Програма моторів')}</span></label>
      <select id="dle-mode">${SPLIT_MODES.map((m) => `<option value="${m}">${modeName(m)}</option>`).join('')}</select>
      <p class="dl-note" id="dle-mode-note"></p>
    </div>
    ${NUMBERS.map(slider).join('')}
  </div>`;

export class ElectricPanel {
  private readonly host: PanelHost;

  constructor(host: PanelHost) {
    this.host = host;
    host.el<HTMLSelectElement>('dle-mode').addEventListener('change', (event) => host.edit({ electric: { mode: (event.target as HTMLSelectElement).value as SplitMode } }));
    for (const key of NUMBERS) host.el<HTMLInputElement>(`dle-${key}`).addEventListener('input', (event) => host.edit({ electric: { [key]: Number((event.target as HTMLInputElement).value) } }));
  }

  /** Shows the rows of a car with motors that act in the scene shown, or hides them all. */
  write(): void {
    const { host } = this;
    const { electric } = host.setup;
    host.el('dle-panel').hidden = !electric;
    if (!electric) return;
    const acting: ReadonlyArray<keyof ElectricSetup> = host.current?.motorControls ?? ['mode', ...NUMBERS];
    for (const key of ['mode', ...NUMBERS] as const) host.el(`dle-${key}-row`).hidden = !acting.includes(key);
    host.el('dle-as-made').hidden = acting.length > 0;
    if (acting.length === 0) host.put('dle-as-made', t('Мотори й програма на старті такі, як із заводу. Змінити їх можна в сценах «Потік потужності» й «Хто перший», а тут діють лише висота центра мас і розподіл ваги.'));
    const own = host.stock.electric!;
    host.el<HTMLSelectElement>('dle-mode').value = electric.mode;
    host.put('dle-mode-note', modeNote(electric.mode));
    const nm = (key: 'frontNm' | 'rearNm'): [string, string] => [
      t('{nm} Н·м', { nm: num(electric[key]) }),
      electric[key] === own[key] ? t('цифра з посібника Tesla. Потужність лишається тією самою') : t('у цього авто {nm} Н·м. Потужність лишається тією самою', { nm: num(own[key]) }),
    ];
    const texts: Record<ElectricNumber, [string, string]> = {
      frontNm: nm('frontNm'),
      rearNm: nm('rearNm'),
      lagS: [t('{n} мс', { n: num(1000 * electric.lagS) }), t('за цей час момент проходить 63 % шляху. Типове значення — оцінка за 10 мс, які Porsche називає для своїх моторів')],
      regenG: [t('{g} g', { g: num(electric.regenG, 2) }), t('так мотори сповільнюють авто, коли педаль відпущено. Типове значення — оцінка')],
      regenKw: [t('{n} кВт', { n: num(electric.regenKw) }), t('що швидше їде авто, то більша потужність потрібна для такого самого сповільнення. Типове значення — оцінка, і тут воно нічого не обмежує. Tesla своєї цифри не публікує, а сторонні джерела пишуть про 60–77 кВт у Model 3 (не звірено): з такою межею на великій швидкості авто сповільнюється слабше, ніж у місті')],
    };
    for (const key of NUMBERS) {
      const [value, note] = texts[key];
      const input = host.el<HTMLInputElement>(`dle-${key}`);
      if (Number(input.value) !== electric[key]) input.value = String(electric[key]);
      input.setAttribute('aria-valuetext', value);
      host.put(`dle-${key}-value`, value);
      host.put(`dle-${key}-note`, note);
    }
  }
}
