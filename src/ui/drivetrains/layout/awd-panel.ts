// The rows of the panel 'Setup' a car with both axles driven has in place of the one device between its wheels: what
// stands between the axles with its figures, what each axle has, the transfer case's range and the brakes' traction
// control. The masses and 'As the factory made it' under them are the page's own (setup-panel.ts). Every change goes
// through the page's edit(), so through editFour(); the panel only shows what came out.

import { FOUR_AXLE_DEVICES, FOUR_RANGES, hangingAxle, shownNumbers, type FourAxleDevice, type FourNumber, type FourWheelSetup } from '../../../drive-layout/edit-awd.ts';
import { DEMO_VISCOUS, ownShareRange, TORSEN_TBR, type CentreMode } from '../../../drivetrain/awd-rig.ts';
import type { Range } from '../../../drivetrain/awd.ts';
import type { CentreDef } from '../../../drivetrain/awd-car.ts';
import { levelNm } from '../../../drivetrain/control/centre-level.ts';
import { t } from '../../../i18n/t.ts';
import { lagText, num, pct, splitLabel } from '../words.ts';
import type { SceneHost } from './scene.ts';
import { deviceName } from './setup-panel.ts';

const NUMBERS = Object.keys(FOUR_RANGES) as FourNumber[];

/** What stands between the axles, by its name; a device the car does not have says it is there for comparison. */
export function centreName(mode: CentreMode, s: FourWheelSetup): string {
  if (s.car.twinClutch) return t('Спільний вал без диференціала');
  if (s.car.partTime) return mode === 'locked' ? t('4WD: задній міст увімкнено') : t('2WD: тягне лише перед');
  const hung = hangingAxle(s);
  if (hung && mode === 'coupling') return hung === 'rear' ? t('Муфта до задньої осі') : t('Муфта до передньої осі');
  if (hung && mode === 'open') return t('Муфту розімкнено');
  switch (mode) {
    case 'self-locking':
      return t('Диференціал із самоблоком');
    case 'open':
      return s.car.levels ? t('Диференціал із муфтою DCCD') : s.car.modes.includes('self-locking') ? t('Ті самі шестерні без самоблока') : t('Вільний диференціал');
    case 'locked':
      return t('Диференціал заблоковано');
    case 'torsen':
      return t('Torsen 50:50, для порівняння');
    case 'coupling':
      return t('Муфта, для порівняння');
    case 'viscous':
      return t('В’язкісна муфта, як у 911 поколінь 993 і 996');
  }
}

/** `lock`: how far the car's own centre moves the front axle's share each way, on a car whose gears lock by themselves. */
function centreNote(s: FourWheelSetup, lock: Pick<CentreDef, 'lockToFront' | 'lockToRear'> | null): string {
  if (s.car.twinClutch) return t('Вал до заднього моста завжди крутиться разом із передньою віссю. Скільки моменту отримають задні колеса, вирішують їхні дві муфти.');
  if (s.car.partTime) {
    return s.centre === 'locked'
      ? t('Зубчаста муфта з’єднує обидва мости в один вал, диференціала між ними немає. На сухому асфальті так не їздять: на повороті вали закручуються.')
      : t('Задній міст від’єднано, його колеса просто котяться.');
  }
  const hung = hangingAxle(s);
  if (hung === 'rear') return s.centre === 'coupling' ? t('Передня вісь зв’язана з коробкою напряму, а задня отримує момент через пакет дисків.') : t('Задню вісь від’єднано: авто передньопривідне.');
  if (hung && s.centre !== 'viscous') return s.centre === 'coupling' ? t('Задня вісь зв’язана з коробкою напряму, а передня отримує момент через пакет дисків.') : t('Передню вісь від’єднано: авто задньопривідне.');
  switch (s.centre) {
    case 'self-locking': {
      const [least, most] = ownShareRange({ ...lock, frontShare: s.split });
      return t('Шестерні ділять момент у сталій пропорції, а тертя між ними віддає більше тій осі, що тримає дорогу. Передня отримує від {least} до {most} % моменту.', { least: pct(least), most: pct(most) });
    }
    case 'viscous':
      return t('Керувати нею нічим: диски в силіконовій рідині передають {c} Н·м на кожен рад/с різниці швидкостей валів, а після довгого ковзання рідина гріється, і вони майже замикаються. У моделі момент росте рівномірно з різницею швидкостей. Справжня рідина, коли її перемішувати швидше, рідшає, тож за малої різниці передає більшу частку моменту, ніж тут. Числа — оцінки.', { c: num(DEMO_VISCOUS.nmPerRadS) });
    case 'open':
      return s.car.levels ? t('Шестерні ділять момент у сталій пропорції, а муфта поруч із ними стримує різницю швидкостей осей.') : t('Шестерні ділять момент у сталій пропорції: вісь на льоду лишає без тяги й другу.');
    case 'locked':
      return t('Обидва вали крутяться як один: тягне та вісь, що тримає дорогу.');
    case 'torsen':
      return t('Вісь, що тримає дорогу, отримує до {n} разів більший момент. У цьому авто такого немає.', { n: num(TORSEN_TBR) });
    case 'coupling':
      return t('Передня вісь тягне завжди, задня — через муфту. У цьому авто такої немає.');
  }
}

const LABELS: Record<FourNumber, () => string> = {
  split: () => t('Поділ моменту шестернями'),
  level: () => t('Рівень DCCD'),
  couplingNm: () => t('Найбільший момент муфти'),
  lagS: () => t('Запізнення муфти'),
  overspeed: () => t('Випередження осі за муфтою'),
  lead: () => t('Випередження корпусу муфт'),
};

const slider = (key: FourNumber): string => {
  const { min, max, step } = FOUR_RANGES[key];
  return `<div class="dl-ctl" id="dla-${key}-row">
      <label class="dl-ctl-head" for="dla-${key}"><span>${LABELS[key]()}</span><output id="dla-${key}-value" for="dla-${key}"></output></label>
      <span class="dl-track"><input type="range" id="dla-${key}" min="${min}" max="${max}" step="${step}" /></span>
      <p class="dl-note" id="dla-${key}-note"></p>
    </div>`;
};

const axleRow = (axle: 'front' | 'rear', label: string): string => `<div class="dl-ctl" id="dla-${axle}-row">
      <label class="dl-ctl-head" for="dla-${axle}-device"><span>${label}</span></label>
      <select id="dla-${axle}-device">${FOUR_AXLE_DEVICES.map((d) => `<option value="${d}">${deviceName(d)}</option>`).join('')}</select>
    </div>`;

export const fourPanelHtml = (): string => `<div id="dla-panel" hidden>
    <div class="dl-ctl">
      <label class="dl-ctl-head" for="dla-centre"><span>${t('Між осями')}</span></label>
      <select id="dla-centre"></select>
      <p class="dl-note" id="dla-centre-note"></p>
    </div>
    ${NUMBERS.map(slider).join('')}
    <div class="dl-ctl" id="dla-control-row">
      <label class="dl-ctl-head" for="dla-control"><span>${t('Коли муфта стискається')}</span></label>
      <select id="dla-control"><option value="predictive">${t('Одразу, від газу')}</option><option value="slip" id="dla-control-slip"></option></select>
    </div>
    <div class="dl-ctl" id="dla-range-row">
      <span class="dl-ctl-head"><span>${t('Роздавальна коробка')}</span></span>
      <div class="dlp-presets" id="dla-range" role="group" aria-label="${t('Роздавальна коробка')}">
        <button type="button" class="chip" data-v="high" aria-pressed="true">${t('Пряма')}</button>
        <button type="button" class="chip" data-v="low" aria-pressed="false">${t('Знижена')}</button>
      </div>
      <p class="dl-note" id="dla-range-note"></p>
    </div>
    ${axleRow('front', t('У передньому мосту'))}
    ${axleRow('rear', t('У задньому мосту'))}
    <div class="dl-ctl" id="dla-rear-lock-row">
      <label class="check"><input type="checkbox" id="dla-rear-lock" />${t('Заблокувати задній диференціал')}</label>
      <p class="dl-note" id="dla-rear-lock-note"></p>
    </div>
    <div class="dl-ctl" id="dla-creeper-row">
      <label class="check"><input type="checkbox" id="dla-creeper" />${t('Знижувальна передача')}</label>
      <p class="dl-note" id="dla-creeper-note"></p>
    </div>
    <div class="dl-ctl" id="dla-edl-row">
      <label class="check"><input type="checkbox" id="dla-edl" />${t('Гальма стримують колесо, що буксує (EDL)')}</label>
      <p class="dl-note">${t('Диференціал тоді віддає момент другому колесу моста. Закон цього регулятора ілюстративний.')}</p>
    </div>
    <div class="dl-ctl" id="dla-brakes-row">
      <label class="check"><input type="checkbox" id="dla-brakes" />${t('Гальма допомагають повертати')}</label>
      <p class="dl-note">${t('На повороті вони підгальмовують внутрішнє колесо, а на прямій нічого не роблять. Закон роботи гальм ілюстративний.')}</p>
    </div>
  </div>
  <p class="dl-note" id="dla-by-step" hidden></p>`;

export class FourPanel {
  private readonly host: SceneHost;
  private modes = '';

  constructor(host: SceneHost) {
    this.host = host;
    const select = (id: string, change: (v: string) => Partial<FourWheelSetup>): void =>
      host.el<HTMLSelectElement>(id).addEventListener('change', (event) => host.edit({ four: change((event.target as HTMLSelectElement).value) }));
    select('dla-centre', (v) => ({ centre: v as CentreMode }));
    select('dla-control', (v) => ({ control: v as FourWheelSetup['control'] }));
    select('dla-front-device', (v) => ({ frontDevice: v as FourAxleDevice }));
    select('dla-rear-device', (v) => ({ rearDevice: v as FourAxleDevice }));
    for (const key of NUMBERS) host.el<HTMLInputElement>(`dla-${key}`).addEventListener('input', (event) => host.edit({ four: { [key]: Number((event.target as HTMLInputElement).value) } }));
    host.el('dla-range').addEventListener('click', (event) => {
      const range = (event.target as HTMLElement).closest<HTMLElement>('button[data-v]')?.dataset.v;
      if (range) host.edit({ four: { range: range as Range } });
    });
    host.el('dla-brakes').addEventListener('change', (event) => host.edit({ four: { brakeVectoring: (event.target as HTMLInputElement).checked } }));
    host.el('dla-rear-lock').addEventListener('change', (event) => host.edit({ four: { rearLock: (event.target as HTMLInputElement).checked } }));
    // The car's one lever has the rear axle in before the creeper.
    host.el('dla-creeper').addEventListener('change', (event) => {
      const creeper = (event.target as HTMLInputElement).checked;
      host.edit({ four: { creeper, ...(creeper ? { centre: 'locked' } : {}) } });
    });
    host.el('dla-edl').addEventListener('change', (event) => host.edit({ four: { edl: (event.target as HTMLInputElement).checked } }));
  }

  /** Shows the rows of a car with both axles driven, or hides them all: `by step`, the scene shown sets the car itself. */
  write(): void {
    const { host } = this;
    const { four } = host.setup;
    host.el('dla-panel').hidden = !four;
    if (!four) return;
    const own = host.stock.four!;
    const modes = four.car.modes.map((mode) => `<option value="${mode}">${centreName(mode, four)}</option>`).join('');
    const centre = host.el<HTMLSelectElement>('dla-centre');
    if (modes !== this.modes) centre.innerHTML = this.modes = modes;
    centre.value = four.centre;
    // One thing to choose from is no choice: the note says what stands there.
    centre.hidden = four.car.modes.length < 2;
    const { link } = host.records.driveline;
    host.put('dla-centre-note', centreNote(four, link?.kind === 'centre' ? link.centre : null));
    const { levels } = four.car;
    const texts: Record<FourNumber, [string, string]> = {
      split: [splitLabel(four.split), four.split === own.split ? t('перед : зад, як у цього авто') : t('у цього авто {split}', { split: splitLabel(own.split) })],
      level: [
        num(four.level),
        four.level === 0
          ? t('муфту відпущено: лишилися самі шестерні')
          : four.level === levels?.levels
            ? t('повне блокування: осі крутяться разом')
            : t('муфта тримає до {nm} Н·м (оцінка)', { nm: num(levels ? levelNm(levels, four.level) : 0) }),
      ],
      couplingNm: [t('{nm} Н·м', { nm: num(four.couplingNm) }), four.car.couplingGiven ? t('Типове значення — з документів виробника') : t('Виробник цієї цифри не публікує: типове значення — оцінка')],
      lagS: [t('{s} с', { s: lagText(four.lagS) }), t('за цей час муфта набирає 63 % потрібного моменту. Типове значення — оцінка')],
      overspeed: [
        t('{n} %', { n: num(100 * four.overspeed, 1) }),
        four.overspeed === 0
          ? t('вали крутяться однаково, доки не ковзають шини')
          : hangingAxle(four) === 'rear'
            ? t('на стільки повільніше крутиться вал до задньої осі, коли всі колеса котяться')
            : t('на стільки повільніше крутиться вал до передньої осі, понад різницю головних передач. Оцінка'),
      ],
      lead: [
        t('{n} %', { n: num(100 * four.lead, 1) }),
        four.lead === 0
          ? t('корпус крутиться нарівні з передньою віссю: на звичайному повороті зовнішнє колесо його переганяє, і муфта не може штовхати колесо')
          : t('на стільки корпус муфт крутиться швидше за передню вісь. У цього авто {own} %', { own: num(100 * own.lead, 1) }),
      ],
    };
    host.put('dla-control-slip', hangingAxle(four) === 'front' ? t('Після ковзання задньої осі') : t('Після ковзання передньої осі'));
    const shown = shownNumbers(four);
    for (const key of NUMBERS) {
      const [value, note] = texts[key];
      host.el(`dla-${key}-row`).hidden = !shown.includes(key);
      const input = host.el<HTMLInputElement>(`dla-${key}`);
      if (Number(input.value) !== four[key]) input.value = String(four[key]);
      input.setAttribute('aria-valuetext', value);
      host.put(`dla-${key}-value`, value);
      host.put(`dla-${key}-note`, note);
    }
    host.el('dla-rear-row').hidden = four.car.twinClutch;
    host.el('dla-brakes-row').hidden = !four.car.twinClutch;
    host.el<HTMLInputElement>('dla-brakes').checked = four.brakeVectoring;
    host.el('dla-control-row').hidden = four.centre !== 'coupling';
    host.el<HTMLSelectElement>('dla-control').value = four.control;
    host.el('dla-range-row').hidden = !four.car.lowRange;
    for (const button of host.el('dla-range').querySelectorAll<HTMLElement>('button[data-v]')) button.setAttribute('aria-pressed', String(button.dataset.v === four.range));
    const { transfer } = host.records.driveline;
    if (transfer) host.put('dla-range-note', t('Знижена передача {low}: шестерні дають колесам у стільки ж разів більшу силу, доки її тримають шини, а швидкість менша. Авто знову рушає з місця.', { low: num(transfer.low, 3) }));
    host.el<HTMLSelectElement>('dla-front-device').value = four.frontDevice;
    host.el<HTMLSelectElement>('dla-rear-device').value = four.rearDevice;
    host.el<HTMLInputElement>('dla-edl').checked = four.edl;
    // A car of the seventies with levers for its locks has no brakes that work by themselves.
    host.el('dla-edl-row').hidden = four.car.partTime;
    // Its own lock has a switch; a welded axle beside it would say the same twice.
    host.el<HTMLSelectElement>('dla-rear-device').querySelector<HTMLOptionElement>('option[value="locked"]')!.hidden = four.car.rearLock;
    host.el('dla-rear-lock-row').hidden = !four.car.rearLock;
    const lock = host.el<HTMLInputElement>('dla-rear-lock');
    lock.checked = four.rearLock;
    lock.disabled = four.rearDevice !== own.rearDevice;
    host.put('dla-rear-lock-note', lock.disabled ? t('Блокування є лише в заводському диференціалі.') : t('Обидва задні колеса крутяться як одне: рятує, коли одне висить або стоїть на льоду.'));
    const { crawler } = host.records.gearbox.published;
    host.el('dla-creeper-row').hidden = !four.car.creeper;
    host.el<HTMLInputElement>('dla-creeper').checked = four.creeper;
    if (four.car.creeper && crawler) host.put('dla-creeper-note', t('Передатне число {creeper} замість {first} на першій передачі: сила більша, швидкість менша. Вмикається лише разом із заднім мостом, і авто рушає знову з місця.', { creeper: num(crawler, 1), first: num(host.records.gearbox.published.ratios[0]!, 1) }));
  }
}
