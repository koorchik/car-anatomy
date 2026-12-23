// What the scene «Wheel on a ramp» says: its steps' captions and the line that follows the run under them. Every number is
// the run's or the model's, so tests/drive-layout-ramp-scene.test.ts reads the words beside the records they come from.

import type { K2Moment } from '../../../drive-layout/k2-record.ts';
import type { RampPush } from '../../../drive-layout/ramp-pose.ts';
import { RAMP_HANDBRAKE_NM, type RampStep } from '../../../drive-layout/ramp.ts';
import { TORSEN_TBR } from '../../../drivetrain/awd-rig.ts';
import { t } from '../../../i18n/t.ts';
import { RL } from '../../../vehicle/wheel-bus.ts';
import { num } from '../words.ts';

/** What of the car the words go by. */
export interface RampWordsCar {
  /** Its rear axle hangs on a coupling: the free gears of the first step are not its own, the last step is its clamp. */
  coupled: boolean;
  /** Its own axles have a limited slip of some kind, which every step takes out. */
  slipLimited: boolean;
}

export interface RampCaption {
  title: string;
  text: string;
}

export function rampCaption(step: RampStep, car: RampWordsCar): RampCaption {
  switch (step) {
    case 'open':
      return {
        title: car.coupled ? t('Якби міжосьовий був вільний') : t('Вільний міжосьовий'),
        text: [
          car.coupled ? t('Своїх шестерень між осями це авто не має: тут вони стоять замість муфти.') : '',
          t('Заднє ліве колесо висить, і дорога його майже не тримає. Вільні шестерні дають решті коліс стільки, скільки взяло воно, тобто майже нічого: колесо крутиться, авто стоїть.'),
          car.slipLimited ? t('Диференціали осей тут теж вільні, хоч у самого авто вони самоблокувальні.') : '',
        ]
          .filter(Boolean)
          .join(' '),
      };
    case 'torsen':
      return {
        title: t('Torsen між осями'),
        text: t('Torsen дає одній осі до {k} разів більше, ніж бере інша. Він допомагає, доки колесо хоч трохи тисне на дорогу. Коли воно в повітрі, задня вісь не бере нічого, а {k} × 0 = 0: авто знову стоїть.', { k: num(TORSEN_TBR) }),
      };
    case 'brake':
      return {
        title: t('Torsen і легке гальмо'),
        text: t('Той самий Torsen. Коли авто стало, водій трохи підтягує ручне: {nm} Н·м на кожному задньому колесі. Тепер задня вісь має на що спертися, Torsen множить цей момент для передньої, і авто рушає.', { nm: num(RAMP_HANDBRAKE_NM) }),
      };
    case 'lock':
      return car.coupled
        ? { title: t('Своя муфта, стиснута'), text: t('Муфта стискає диски, і обидва вали крутяться разом. Колесо в повітрі вже не може втекти, а тягне передня вісь, у якої на дорозі обидва колеса.') }
        : { title: t('Заблокований міжосьовий'), text: t('Обидва вали з’єднано жорстко. Колесо в повітрі вже не може втекти, а тягне передня вісь, у якої на дорозі обидва колеса.') };
  }
}

/** A wheel that carries less than this is as good as in the air, N. */
const AIR_N = 100;
/** The rim runs this far ahead of the road, m/s, when it spins, and the car goes on above this speed, m/s. */
const SPINS_MS = 1;
const GOES_MS = 0.05;

const kn = (n: number): string => num(n / 1000, 1);

export type RampState = 'level' | 'climbs' | 'spins' | 'stands' | 'goes';

/** What the car is doing: `rim` is the rear left rim's speed over the road, m/s, `footM` the front axle's way to the ramp. */
export function rampState(m: K2Moment, rim: number, footM: number): RampState {
  if (m.x < footM && m.road[0]! <= 0) return 'level';
  if (rim > SPINS_MS) return Math.abs(m.v) < GOES_MS ? 'stands' : 'spins';
  return m.fz[RL]! < AIR_N ? 'goes' : 'climbs';
}

/** The line under the caption: what the run shows now. */
export function rampResult(m: K2Moment, { slopeN, pullN }: RampPush, rim: number, footM: number, restN: number): string {
  const push = t('рампа штовхає назад з силою {slope} кН, привід дає {pull} кН', { slope: kn(slopeN), pull: kn(pullN) });
  const braked = m.brakeNm[RL]! > 0;
  switch (rampState(m, rim, footM)) {
    case 'level':
      return t('Рівна дорога: заднє ліве несе {n} кН.', { n: kn(restN) });
    case 'climbs':
      return t('Рампа піднімає переднє ліве. Заднє ліве несе вже {n} кН з {rest}.', { n: kn(m.fz[RL]!), rest: kn(restN) });
    case 'spins':
      return braked ? t('Гальмо тримає колесо, що крутиться, і авто рушає: {push}.', { push }) : t('Заднє ліве зірвалося в буксування: {push}.', { push });
    case 'stands':
      return t('Колесо крутиться, авто стоїть: {push}.', { push });
    case 'goes':
      return t('Заднє ліве в повітрі, а авто їде далі: {push}.', { push });
  }
}

/** How the run ended, when it is over; `past` is how much further than with a free centre the car got, m, null without that run. */
export function rampOutcome(stands: boolean, step: RampStep, past: number | null): string {
  if (!stands) return t('Рушило: колесо відірвалося, а авто заїхало далі.');
  if (step === 'open' || past === null || past < 0.005) return t('Стоїть. Далі це авто з таким приводом не заїде.');
  return t('Стоїть, лише на {cm} см далі, ніж із вільним міжосьовим.', { cm: num(100 * past) });
}
