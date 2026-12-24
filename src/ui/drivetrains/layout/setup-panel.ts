// The panel 'Setup' of a layout page: on a car with one driven axle what stands between its wheels, with its figures (one
// with both driven has rows of its own above these, awd-panel.ts), and where the car carries its mass. Every change goes
// through the page's edit() and so through editDriveline(); the panel only shows what came out. Notes say what a figure
// of the car is worth: the maker's, a measurement or an estimate.

import { AXLE_DEVICES, DEVICE_NUMBERS, isStock, SETUP_RANGES, setupBias, setupCoastBias, type AxleDeviceKind, type SetupNumber } from '../../../drive-layout/edit-driveline.ts';
import { t } from '../../../i18n/t.ts';
import { cgHeightNote, frontShareNote } from '../figure-notes.ts';
import { num, pct, weightPct } from '../words.ts';
import type { LayoutScene, SceneHost } from './scene.ts';

/** The page as the panel sees it. */
export interface PanelHost extends SceneHost {
  /** The scene shown; none before the first one. */
  readonly current: LayoutScene | undefined;
}

/** The panel's own figures; the grade and the input torque stand in the dash. */
const NUMBERS = ['lockDrive', 'lockCoast', 'preloadNm', 'tbr', 'cgHeightM', 'frontShare'] as const satisfies readonly SetupNumber[];
type PanelNumber = (typeof NUMBERS)[number];

const DEVICE_NAMES: Record<AxleDeviceKind, () => string> = {
  open: () => t('Вільний диференціал'),
  plate: () => t('Дисковий самоблок'),
  helical: () => t('Гвинтовий самоблок'),
  locked: () => t('Заблокований'),
};
export const deviceName = (kind: AxleDeviceKind | 'twin-clutch'): string => (kind === 'twin-clutch' ? t('Муфта на кожне колесо') : DEVICE_NAMES[kind]());

const DEVICE_NOTES: Record<AxleDeviceKind, () => string> = {
  open: () => t('Ділить момент порівну: колесо на льоду лишає без тяги й друге.'),
  plate: () => t('Диски труться між колесами: те, що тримає дорогу, отримує більший момент.'),
  helical: () => t('Косозубі шестерні під навантаженням труться об корпус. Без навантаження не блокують.'),
  locked: () => t('Обидва колеса крутяться як одне: тягне те, що тримає дорогу.'),
};

const LABELS: Record<PanelNumber, () => string> = {
  lockDrive: () => t('Блокування під тягою'),
  lockCoast: () => t('Блокування під час гальмування двигуном'),
  preloadNm: () => t('Попереднє стиснення'),
  tbr: () => t('Відношення моментів TBR'),
  cgHeightM: () => t('Висота центра мас'),
  frontShare: () => t('Вага на передній осі'),
};

const slider = (key: PanelNumber): string => {
  const { min, max, step } = SETUP_RANGES[key];
  return `<div class="dl-ctl" id="dlp-${key}-row">
      <label class="dl-ctl-head" for="dlp-${key}"><span>${LABELS[key]()}</span><output id="dlp-${key}-value" for="dlp-${key}"></output></label>
      <span class="dl-track"><input type="range" id="dlp-${key}" min="${min}" max="${max}" step="${step}" /></span>
      <p class="dl-note" id="dlp-${key}-note"></p>
    </div>`;
};

export const setupPanelHtml = (): string => `
    <div class="dl-ctl" id="dlp-device-row">
      <label class="dl-ctl-head" for="dlp-device"><span>${t('Між ведучими колесами')}</span></label>
      <select id="dlp-device">${AXLE_DEVICES.map((d) => `<option value="${d}">${deviceName(d)}</option>`).join('')}</select>
      <p class="dl-note" id="dlp-device-note"></p>
    </div>
    ${NUMBERS.map(slider).join('')}
    <button type="button" class="btn" id="dlp-factory">${t('Як із заводу')}</button>`;

export class SetupPanel {
  private readonly host: PanelHost;

  constructor(host: PanelHost) {
    this.host = host;
    host.el<HTMLSelectElement>('dlp-device').addEventListener('change', (event) => host.edit({ device: (event.target as HTMLSelectElement).value as AxleDeviceKind }));
    for (const key of NUMBERS) host.el<HTMLInputElement>(`dlp-${key}`).addEventListener('input', (event) => host.edit({ [key]: Number((event.target as HTMLInputElement).value) }));
    // The road, the grade and the torque are the scene's and stay as the visitor set them.
    host.el('dlp-factory').addEventListener('click', () => {
      const { grounds, grade, input, four } = host.setup;
      host.current?.toFactory?.();
      host.edit({ ...host.stock, grounds, grade, input, tyre: 'weather', ...(four ? { four: { ...host.stock.four!, range: four.range, edl: four.edl } } : {}) });
    });
  }

  write(): void {
    const { host } = this;
    const { setup, stock, car } = host;
    // A car with motors has no device to choose either: its axles have open differentials.
    host.el('dlp-device-row').hidden = setup.four !== undefined || setup.electric !== undefined;
    host.el<HTMLSelectElement>('dlp-device').value = setup.device;
    host.put('dlp-device-note', `${DEVICE_NOTES[setup.device]()}${setup.device === stock.device ? '' : ` ${t('Із заводу тут {device}.', { device: deviceName(stock.device).toLowerCase() })}`}`);
    const own = DEVICE_NUMBERS[setup.device];
    const bias = (v: number): string => t('колесо, що тримає дорогу, отримує до {n} раза більший момент', { n: num(v, 2) });
    const texts: Record<PanelNumber, [string, string]> = {
      lockDrive: [t('{n} %', { n: pct(setup.lockDrive) }), bias(setupBias(setup))],
      lockCoast: [t('{n} %', { n: pct(setup.lockCoast) }), t('{bias}. Працює, коли колеса крутять двигун: у «Потоці потужності» постав ухил униз', { bias: bias(setupCoastBias(setup)) })],
      preloadNm: [t('{nm} Н·м', { nm: num(setup.preloadNm) }), t('на стільки більший момент може отримати одне колесо, навіть коли друге в повітрі. Якщо провертати одне колесо, а друге тримати, самоблок почне проковзувати вже на половині цього моменту')],
      tbr: [num(setup.tbr, 1), bias(setup.tbr)],
      cgHeightM: [
        t('{h} м', { h: num(setup.cgHeightM, 2) }),
        cgHeightNote(car, setup.cgHeightM, stock.cgHeightM),
      ],
      frontShare: [
        t('{n} %', { n: weightPct(setup.frontShare) }),
        frontShareNote(car, setup.frontShare, stock.frontShare),
      ],
    };
    const figure = (key: PanelNumber): boolean => key === 'cgHeightM' || key === 'frontShare' || own.includes(key);
    for (const key of NUMBERS) {
      const [value, note] = texts[key];
      host.el(`dlp-${key}-row`).hidden = !figure(key);
      const input = host.el<HTMLInputElement>(`dlp-${key}`);
      if (document.activeElement !== input || Number(input.value) !== setup[key]) input.value = String(setup[key]);
      input.setAttribute('aria-valuetext', value);
      host.put(`dlp-${key}-value`, value);
      host.put(`dlp-${key}-note`, note);
    }
    host.el<HTMLButtonElement>('dlp-factory').disabled = isStock(setup, stock) && (host.current?.isStock?.() ?? true);
  }
}
