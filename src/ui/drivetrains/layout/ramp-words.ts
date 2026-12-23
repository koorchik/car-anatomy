// What the scene «Wheel on a ramp» says: its steps' captions and the line that follows the run under them. Every number is
// the run's or the model's, so tests/drive-layout-ramp-scene.test.ts reads the words beside the records they come from.

import type { K2Moment } from '../../../drive-layout/k2-record.ts';
import type { RampPush } from '../../../drive-layout/ramp-pose.ts';
import type { OwnLink, RampStep } from '../../../drive-layout/ramp.ts';
import { TORSEN_TBR } from '../../../drivetrain/awd-rig.ts';
import { t } from '../../../i18n/t.ts';
import { FR, RL } from '../../../vehicle/wheel-bus.ts';
import { num } from '../words.ts';

/** What of the car the words go by. */
export interface RampWordsCar {
  /** What it has between the axles: without gears the free ones of the first step are not its own, and the last step is
   *  its coupling, clamped, or its dog, in. */
  link: OwnLink;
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
        title: car.link !== 'gears' ? t('Якби міжосьовий був вільний') : t('Вільний міжосьовий'),
        text: [
          car.link === 'coupling' ? t('Своїх шестерень між осями це авто не має: тут вони стоять замість муфти.') : '',
          car.link === 'dog' ? t('Своїх шестерень між осями це авто не має: тут вони стоять замість зубчастої муфти.') : '',
          t('Заднє ліве колесо майже висить, і дорога його ледь тримає. Вільні шестерні дають кожному з решти коліс не більше, ніж взяло воно: колесо крутиться, авто стоїть.'),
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
        text: t('Той самий Torsen. Коли авто стало, водій потроху підтягує ручне. Тепер задня вісь має на що спертися, Torsen дає передній до {k} разів більше, і авто рушає.', { k: num(TORSEN_TBR) }),
      };
    case 'lock':
      if (car.link === 'dog') return { title: t('Увімкнений задній міст'), text: t('Зубчаста муфта з’єднує обидва вали жорстко. Колесо в повітрі вже не може втекти саме, а тягне передня вісь, у якої на дорозі обидва колеса.') };
      return car.link === 'coupling'
        ? { title: t('Своя муфта, стиснута'), text: t('Муфта стискає диски, і обидва вали крутяться разом. Колесо в повітрі вже не може втекти саме, а тягне передня вісь, у якої на дорозі обидва колеса.') }
        : { title: t('Заблокований міжосьовий'), text: t('Обидва вали з’єднано жорстко. Колесо в повітрі вже не може втекти саме, а тягне передня вісь, у якої на дорозі обидва колеса.') };
  }
}

/** A wheel that carries less than this is as good as in the air, N. */
const AIR_N = 100;
/** The rim runs this far ahead of the road, m/s, when it spins, and the car goes on above this speed, m/s. */
const SPINS_MS = 1;
export const GOES_MS = 0.05;

const kn = (n: number): string => num(n / 1000, 1);

export type RampState = 'level' | 'climbs' | 'spins' | 'scrabbles' | 'stands' | 'goes';

/**
 * What the car is doing: `rim` is the rear left rim's speed over the road, m/s, `footM` the front axle's way to the ramp.
 * `lightRim` is the front right one's: with the shafts tied the wheel in the air cannot spin without it, and where the
 * ramp left it too little load for the whole push (the Land Cruiser) the two slip together and the car crawls on.
 */
export function rampState(m: K2Moment, rim: number, footM: number, lightRim = 0): RampState {
  if (m.x < footM && m.road[0]! <= 0) return 'level';
  if (rim > SPINS_MS && lightRim > SPINS_MS && Math.abs(m.v) >= GOES_MS) return 'scrabbles';
  if (rim > SPINS_MS) return Math.abs(m.v) < GOES_MS ? 'stands' : 'spins';
  return m.fz[RL]! < AIR_N ? 'goes' : 'climbs';
}

/** The line under the caption: what the run shows now. */
export function rampResult(m: K2Moment, { slopeN, pullN }: RampPush, rim: number, footM: number, restN: number, lightRim = 0): string {
  const push = t('рампа штовхає назад з силою {slope} кН, привід дає {pull} кН', { slope: kn(slopeN), pull: kn(pullN) });
  const braked = m.brakeNm[RL]! > 0;
  switch (rampState(m, rim, footM, lightRim)) {
    case 'level':
      return t('Рівна дорога: заднє ліве несе {n} кН.', { n: kn(restN) });
    case 'climbs':
      return t('Рампа піднімає переднє ліве. Заднє ліве несе вже {n} кН з {rest}.', { n: kn(m.fz[RL]!), rest: kn(restN) });
    case 'spins':
      return braked ? t('Гальмо тримає колесо, що крутиться, і авто рушає: {push}.', { push }) : t('Заднє ліве зірвалося в буксування: {push}.', { push });
    case 'scrabbles':
      return t('Праве переднє несе лише {n} кН і прослизає разом із заднім лівим, та авто повзе далі: {push}.', { n: kn(m.fz[FR]!), push });
    case 'stands':
      return t('Колесо крутиться, авто стоїть: {push}.', { push });
    case 'goes':
      return t('Заднє ліве в повітрі, а авто їде далі: {push}.', { push });
  }
}

/**
 * How the run ended, when it is over; `past` is how much further than with a free centre the car got, m, null without that
 * run, and `leverNm` the handbrake it took at each rear wheel.
 */
export function rampOutcome(stands: boolean, step: RampStep, past: number | null, leverNm: number): string {
  if (!stands) return leverNm > 0 ? t('Рушило: вистачило {nm} Н·м ручного на кожному задньому колесі.', { nm: num(leverNm) }) : t('Їде далі: заднє ліве відірвалося, а авто не спинилося.');
  if (step === 'open' || past === null || past < 0.005) return t('Стоїть. Далі це авто з таким приводом не заїде.');
  return t('Стоїть, лише на {cm} см далі, ніж із вільним міжосьовим.', { cm: num(100 * past) });
}
