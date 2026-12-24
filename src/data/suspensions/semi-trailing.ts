// Page semi-trailing (stage P5): the typical semi-trailing arm at the rear of a rear-driven car and two real cars, each
// written as a design (src/suspension-designer/page-cars.ts). English: src/i18n/en/suspension-semi-trailing.ts.
//
// What is sourced (docs/suspension-model.md, the pivot pages' section):
// - BMW 325i (E30): struts in front and semi-trailing arms at the rear, a compact layout that left room in the cabin
//   and the trunk, criticised for the toe and camber the arms change on the travel (Wikipedia, «BMW 3 Series (E30)»);
//   the 325i from 1985 to 1993 (the same page); NHTSA's measurement of a 1986 325i (Heydinger et al. 1999, through a
//   copy, docs/suspension-research/real_car_data.md): 1252 kg on the test, 53.3 % in front, centre of mass 0.533 m up,
//   wheelbase 2570 mm, tracks 1402 and 1394 mm. The tyre size: the placard of the 1990 325i
//   NHTSA tested.
// - Porsche 944: front engine and a rear transaxle, 50.7 % of the weight in front; cast alloy control arms and
//   semi-trailing arms from mid-1985; wheelbase 2400 mm; built 1982–1991 (Wikipedia, «Porsche 944»). 1180 kg: Porsche's
//   own data sheet of the 1981 coupe, which does not say on which basis (Wikipedia warns it may be dry). Tracks: auto
//   motor und sport's data of the 2.5. The centre of mass is not checked; 215/60 R15 is one of several sizes Porsche
//   approves for the car, so whether it was the standard one is not checked either.

import { t } from '../../i18n/t.ts';
import { designCorner, figuresDesign, TYPICAL_RWD_SEMI, pageCar, type SuspensionPage } from '../../suspension-designer/page-cars.ts';
import { CG_CLASS_M } from '../../vehicle/cg-height.ts';
import { DRIVER_KG } from '../../vehicle/mass.ts';
import { suspensionCarLink } from '../suspension-links.ts';
import { statedOf } from '../../shared/stated.ts';
import { STATED } from '../stated/suspensions.ts';

const BMW_325I_E30 = pageCar({
  link: suspensionCarLink('semi-trailing', 'bmw-325i-e30')!,
  design: () => figuresDesign({
    car: 'bmw-325i-e30',
    massKg: 1252,
    frontShare: 0.533,
    cgHeightMm: 533,
    wheelbaseMm: 2570,
    trackMm: [1402, 1394],
    drive: 'rwd',
    tyres: ['195/65 R14', '195/65 R14'],
    tyre: 'classic',
    layouts: ['macpherson', 'semi-trailing'],
  }),
  engineAt: 'front',
  facts: [
    t('Спереду стійки Макферсон, ззаду косі важелі. Така компактна схема лишала більше місця в салоні й багажнику, ніж інші при тих самих розмірах авто.'),
    t('Косі важелі критикують за те, що на ході вони змінюють сходження й розвал, і на різкому повороті траси чи автокросу колесо саме підрулює. Огляди при цьому хвалили керованість E30.'),
    t('NHTSA зважила й виміряла 325i 1986 року: 1252 кг, 53,3 % ваги спереду, центр мас на висоті 0,533 м.'),
  ],
  ...statedOf(STATED, 'semi-trailing/bmw-325i-e30'),
});

const PORSCHE_944 = pageCar({
  link: suspensionCarLink('semi-trailing', 'porsche-944')!,
  design: () => figuresDesign({
    car: 'porsche-944',
    massKg: 1180 + DRIVER_KG,
    frontShare: 0.507,
    cgHeightMm: CG_CLASS_M.sports * 1000,
    wheelbaseMm: 2400,
    trackMm: [1477, 1451],
    drive: 'rwd',
    tyres: ['215/60 R15', '215/60 R15'],
    tyre: 'classic',
    layouts: ['macpherson', 'semi-trailing'],
  }),
  engineAt: 'front',
  facts: [
    t('Двигун спереду, а коробка разом із головною передачею ззаду, тож вага лягає на осі майже порівну: 50,7 % спереду й 49,3 % ззаду.'),
    t('З середини 1985 року косі важелі ззаду й поперечні важелі спереду литі з легкого сплаву.'),
    t('1180 кг — цифра самої Porsche для авто 1981 року, але чи враховано в ній пальне, у документі не сказано.'),
  ],
  ...statedOf(STATED, 'semi-trailing/porsche-944'),
});

export const SEMI_TRAILING_PAGE: SuspensionPage = {
  id: 'semi-trailing',
  base: { end: 'R', corner: () => designCorner(TYPICAL_RWD_SEMI, 'R'), geometry: 'typical', design: () => TYPICAL_RWD_SEMI },
  cars: [BMW_325I_E30, PORSCHE_944],
};
