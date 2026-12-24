// What the scene 'Who is first' says of its steps (stage V7c): their names, the choices a step offers with the setup each
// comes to, what a step is about, and what its run came to. Every figure in the results is the recorded run's own
// (timelineFacts), so the captions and the chart cannot part; the tests read them here.

import type { AwdDrive } from '../../../drivetrain/awd.ts';
import type { AxleName } from '../../../drivetrain/driveline.ts';
import { AWD_RIG_RPM } from '../../../drivetrain/awd-rig.ts';
import { GR_FOUR_MODES, modeCapNm, type LagMark, type TimelineFacts, type TimelineScript, type TimelineStep } from '../../../drive-layout/coupling-timeline.ts';
import type { FourWheelSetup } from '../../../drive-layout/edit-awd.ts';
import { t } from '../../../i18n/t.ts';
import { lagText, num, pct } from '../words.ts';
import type { BodyCarId } from '../../../data/ids.ts';
import { KMH_PER_MPS } from '../../../shared/units.ts';

export interface TimelineChoice {
  readonly id: string;
  label(): string;
  /** Beside its line on the chart, when the other choice is the one shown. */
  short(): string;
  readonly change: Partial<FourWheelSetup>;
}

const control = (id: 'slip' | 'predictive', label: () => string, short: () => string): TimelineChoice => ({ id, label, short, change: { centre: 'coupling', control: id } });

/** The choices of a step on a car, the first compared with the others and the second with the first. */
export function choicesOf(step: TimelineStep, ad: AwdDrive): readonly TimelineChoice[] {
  switch (step) {
    case 'launch':
      return [
        control('slip', () => t('Чекає на ковзання'), () => t('чекає')),
        control('predictive', () => t('Стискається від газу'), () => t('від газу')),
      ];
    case 'modes':
      return GR_FOUR_MODES.map(({ id, rear }) => {
        const split = (): string => `${num(100 * (1 - rear))}:${num(100 * rear)}`;
        const name = { normal: 'Normal', sport: 'Sport', track: 'Track' }[id];
        return { id, label: () => `${split()} ${name}`, short: split, change: { centre: 'coupling', control: 'predictive', couplingNm: modeCapNm(ad, rear) } };
      });
    case 'viscous':
      return [
        { id: 'viscous', label: () => t('В’язкісна'), short: () => t('в’язкісна'), change: { centre: 'viscous' } },
        { id: 'coupling', label: () => t('Керована'), short: () => t('керована'), change: { centre: 'coupling' } },
      ];
    case 'brake':
      return [
        { id: 'open', label: () => t('Відпускає на гальмах'), short: () => t('відпущена'), change: { centre: 'coupling', openOnBrake: true } },
        { id: 'closed', label: () => t('Не відпускає'), short: () => t('стиснута'), change: { centre: 'coupling', openOnBrake: false } },
      ];
  }
}

/** Which choice the setup is; -1 when the panel has set something else. */
export const chosen = (choices: readonly TimelineChoice[], four: FourWheelSetup): number =>
  choices.findIndex(({ change }) => (Object.keys(change) as Array<keyof FourWheelSetup>).every((key) => change[key] === four[key]));

/** What a choice is compared with: the first with the second, every other one with the first. */
export const comparedWith = (at: number): number => (at === 0 ? 1 : 0);

const STEP_NAMES: Record<TimelineStep, () => string> = {
  launch: () => t('Колесо на льоду'),
  modes: () => t('Режими GR-Four'),
  viscous: () => t('В’язкісна муфта'),
  brake: () => t('Гальмування'),
};
export const stepName = (step: TimelineStep): string => STEP_NAMES[step]();

const GR_YARIS = 'toyota-gr-yaris';
/** Why a car cannot play a step; null for one that can. */
export const stepOff = (step: TimelineStep, car: BodyCarId): string | null =>
  step === 'modes' && car !== GR_YARIS ? t('«Режими GR-Four» тут неактивні: це режими Toyota, і має їх лише GR Yaris.') : null;

/** What is known of the car's own coupling under braking, after what the first Haldex did. */
const ownBrakeRule = (car: BodyCarId): string =>
  car === GR_YARIS ? t('Чи робить так GR Yaris, Toyota не пише.') : car === 'audi-q5-fy' ? t('Чи робить так муфта Q5, ми не знаємо.') : t('Чи робить так муфта Porsche, ми не знаємо.');

/** What the step is about, before it is played. */
export function stepText(script: TimelineScript, hung: AxleName, ad: AwdDrive, car: BodyCarId): string {
  const at = num(script.atS, 1);
  const input = pct(script.input);
  switch (script.step) {
    case 'launch':
      return hung === 'rear'
        ? t('Авто рушає на {input} % моменту двигуна, а через {at} с переднє ліве колесо потрапляє на лід. Муфта, що чекає на ковзання, стискається тоді, коли передній вал крутиться швидше за задній. Керування від газу стискає диски ще зі старту.', { input, at })
        : t('Авто рушає на {input} % моменту двигуна, а через {at} с заднє ліве колесо потрапляє на лід. Муфта, що чекає на ковзання, стискається тоді, коли задній вал крутиться швидше за передній. Керування від газу стискає диски ще зі старту.', { input, at });
    case 'modes':
      return t('Повний газ, а через {at} с обидва передні колеса потрапляють на лід. Кожен режим тут — межа муфти: частка, яку Toyota називає для задньої осі, від моменту на першій передачі за {rpm} об/хв, які тримає двигун у цій сцені ({nm} Н·м). Поділ, що виходить, — наслідок цієї межі й шин, а не шестерень. Для Toyota ці частки лише базові: система сама змінює їх залежно від дій водія, дороги й ковзання. Модель цього не робить, тож який режим краще тягне на льоду, тут випливає з нашого припущення.', { at, rpm: num(AWD_RIG_RPM), nm: num(modeCapNm(ad, 1)) });
    case 'viscous':
      return t('Те саме колесо на льоду, але на підйомі {grade} %. У Carrera 4 поколінь 993 і 996 передню вісь вела в’язкісна муфта. Момент вона дає лише від різниці швидкостей валів, а після довгого ковзання рідина гріється, диски торкаються, і муфта майже замикається. У моделі момент росте рівномірно з різницею швидкостей, а справжня рідина, коли її перемішувати швидше, рідшає, тож за малої різниці тягне відносно сильніше. Числа муфти — оцінки.', { grade: pct(script.grade) }) + (car === 'porsche-macan-95b' ? ` ${t('У Macan вона стоїть лише для порівняння, на місці його власної.')}` : '');
    case 'brake':
      return `${hung === 'rear'
        ? t('Через {at} с авто виїжджає на сніг, водій відпускає газ і різко гальмує. ABS у моделі немає. Передні гальма сильніші, тож передні колеса блокуються. Муфта Haldex першого покоління під час гальмування відпускала диски (навчальна програма VW 206).', { at })
        : t('Через {at} с авто виїжджає на сніг, водій відпускає газ і різко гальмує. ABS у моделі немає. Передні гальма сильніші, тож передні колеса блокуються. Муфта Haldex першого покоління у VW під час гальмування відпускала диски (навчальна програма 206).', { at })} ${ownBrakeRule(car)}`;
  }
}

/** Torque the plates let through is what they hold, within this share. */
const AT_CAP = 0.03;
const ms = (v: number): string => num(Math.abs(v), 1);
const nm = (v: number): string => num(v);
const kmh = (v: number): string => num(KMH_PER_MPS * v, 1);

export interface TimelineTold {
  readonly script: TimelineScript;
  readonly hung: AxleName;
  readonly four: FourWheelSetup;
  readonly facts: TimelineFacts;
  readonly lag: LagMark | null;
  /** The run it is compared with. */
  readonly other: { readonly name: string; readonly facts: TimelineFacts } | null;
}

/** What the run came to, in its own figures. */
export function stepResult({ script, hung, four, facts: f, lag, other }: TimelineTold): string {
  if (four.centre === 'open') return t('Муфту розімкнено на вкладці «Налаштувати»: осі за нею моменту не дістається.');
  const said: string[] = [];
  const o = other?.facts;
  if (script.step === 'brake') {
    const rims = ({ endRims: [front, rear] }: TimelineFacts): { front: string; rear: string } => ({ front: pct(Math.max(0, front)), rear: pct(Math.max(0, rear)) });
    said.push(t('Наприкінці швидкість ободів передніх коліс — {front} % швидкості авто, задніх — {rear} %.', rims(f)));
    if (o) said.push(t('Для порівняння, «{name}»: {front} % і {rear} %.', { name: other.name, ...rims(o) }));
    const [open, closed] = four.openOnBrake ? [f, o] : [o, f];
    if (open && closed && open.endRims[1] > 0.5 && closed.endRims[1] < 0.2) said.push(t('Стиснуті диски тягнуть задні колеса за заблокованими передніми, а колеса, що не крутяться, не втримують авто від зсуву вбік.'));
    return said.join(' ');
  }
  if (four.centre === 'viscous') {
    said.push(hung === 'front' ? t('До виїзду на лід вперед ішло {before} Н·м.', { before: nm(f.hungNm) }) : t('До виїзду на лід назад ішло {before} Н·м.', { before: nm(f.hungNm) }));
    if (f.hump) said.push(t('Від ковзання муфта передає {slip} Н·м і гріється, а через {t} с після старту диски торкаються: це «горб», до {most} Н·м.', { slip: nm(f.hump.beforeNm), t: num(f.hump.t, 1), most: nm(f.hump.mostNm) }));
    else said.push(t('За цей час рідина не нагрілася досить, щоб диски торкнулися: наприкінці муфта передає {late} Н·м.', { late: nm(f.lateHungNm) }));
    if (o) said.push(t('Керована муфта ще до виїзду на лід передавала {before} Н·м. Швидкість наприкінці {own} км/год проти {other} км/год із нею.', { before: nm(o.hungNm), own: kmh(f.endV), other: kmh(o.endV) }));
    return said.join(' ');
  }
  if (script.step === 'modes') {
    const slips = Math.abs(f.hungNm - f.holdNm) <= AT_CAP * f.holdNm;
    said.push(
      slips
        ? t('На сухому диски ковзають, і назад іде рівно стільки, скільки вони тримають: {nm} Н·м, або {n} %.', { nm: nm(f.hungNm), n: pct(f.hungShare) })
        : t('На сухому диски не ковзають: межа {cap} Н·м більша, ніж беруть задні шини. Поділ вирішують шини, і назад іде {nm} Н·м, або {n} %.', { cap: nm(f.holdNm), nm: nm(f.hungNm), n: pct(f.hungShare) }),
    );
    if (Math.abs(f.lateHungNm - f.lateHoldNm) <= AT_CAP * f.lateHoldNm) said.push(t('На льоду передні колеса буксують, диски ковзають, і назад іде стільки, скільки дозволяє межа муфти: {nm} Н·м, або {n} % моменту.', { nm: nm(f.lateHungNm), n: pct(f.lateHungShare) }));
    else said.push(t('На льоду назад іде {nm} Н·м, або {n} % моменту.', { nm: nm(f.lateHungNm), n: pct(f.lateHungShare) }));
    if (o) said.push(t('У режимі {name} на льоду {nm} Н·м.', { name: other.name, nm: nm(o.lateHungNm) }));
    return said.join(' ');
  }
  said.push(
    hung === 'rear'
      ? t('У мить виїзду на лід диски тримали {hold} Н·м, назад ішло {nm} Н·м, а потім передня вісь обігнала авто на {v} м/с.', { hold: nm(f.holdNm), nm: nm(f.hungNm), v: ms(f.spinV) })
      : t('У мить виїзду на лід диски тримали {hold} Н·м, вперед ішло {nm} Н·м, а потім задня вісь обігнала авто на {v} м/с.', { hold: nm(f.holdNm), nm: nm(f.hungNm), v: ms(f.spinV) }),
  );
  if (o) said.push(t('Для порівняння, «{name}»: {hold} Н·м, {nm} Н·м і {v} м/с.', { name: other.name, hold: nm(o.holdNm), nm: nm(o.hungNm), v: ms(o.spinV) }));
  if (lag) said.push(t('За {lag} с запізнення диски пройшли {n} % шляху до {aim} Н·м.', { lag: lagText(four.lagS), n: pct(lag.share), aim: nm(lag.aimNm) }));
  return said.join(' ');
}
