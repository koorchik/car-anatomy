// The article of the page «Front engine, rear drive» (#/drivetrains/fr), on the BMW M3 E30. Its sources, read for
// docs/research/drivetrains.md §5.2 and §7.2 and for the car's records: BMW's parts catalogue (as bmwfans.info mirrors
// it) for the final drive 39:12, the 25 % limited-slip unit and the make-up of the driveshaft (a flex disc, a slip
// spline, a centre bearing, two universal joints); NHTSA's measurement of a 325i of the same body for the weight split
// and the height of the centre of mass; Stadtfeld (Gear Technology, November 2020) for the traction a driving force adds
// to a rear axle and the 35-50 kg in the boot. The Panhard and the Kadett are Wikipedia's and Stadtfeld's. English:
// src/i18n/en/drivetrains-fr.ts.

import { t } from '../../i18n/t.ts';
import type { LayoutArticle } from '../drive-layouts.ts';

export const FR_ARTICLE: LayoutArticle = {
  lead: () => t('Двигун і коробка стоять попереду вздовж авто, а тягнуть задні колеса. Момент іде до них карданом, довгим валом під підлогою.'),
  how: () =>
    t('Кардан починається одразу за коробкою. Еластична муфта з гуми на його початку пом’якшує поштовхи, посередині вал тримає проміжна опора, а два шарніри дають йому заломлюватися, бо вихід коробки й задній міст стоять на різній висоті. У мосту конічна пара повертає обертання на прямий кут і крутить корпус диференціала, а з нього виходять дві піввісі. Підвіска в M3 незалежна, тож сам міст за колесами не ходить: рухаються лише піввісі.'),
  why: () =>
    t('Важкі вузли розійшлися по всьому авто: двигун попереду, міст позаду, тож вага ділиться між осями майже порівну. Передні колеса лише повертають, задні лише тягнуть, і в кожної шини лишається запас на свою роботу. На рівному ведуча вісь тут легша за передню, але під час розгону вага переходить саме на неї, і її стовпчики ростуть.'),
  car: () =>
    t('M3 має 200 к.с. і головну передачу 3,25, тобто 39 зубців на 12. Між задніми колесами стоїть дисковий самоблок ZF із блокуванням 25 %: колесо, що тримає, отримує до 1,67 раза більший момент, ніж те, що буксує. На рівній сухій дорозі обидва колеса тримають однаково, і самоблок нічого не змінює. Поставте одне заднє колесо на лід: друге отримає в 1,67 раза більше, і разом вони потягнуть помітно сильніше, ніж із вільним диференціалом.'),
  verify: () =>
    t('Не звірено для самого M3: поділ ваги 53:47 і висоту центра мас 0,53 м NHTSA виміряла на 325i з тим самим кузовом. Гіпоїдну пару 39:12, дисковий самоблок і диск зчеплення 228 мм дає омологаційна форма FISA на M3, а 25 % блокування — каталог запчастин BMW. Жоден із них не каже, що під гальмуванням двигуном блокування таке саме: це оцінка. Оцінені також місце проміжної опори, розміри кардана й піввісей та інерція коліс. Двигун у моделі стоїть рівно, тож кардан заломлюється, мабуть, більше, ніж у справжнього авто.'),
  pros: [
    () => t('Розгін притискає саме ведучі колеса'),
    () => t('Передні колеса лише повертають, тяга не смикає кермо'),
    () => t('Вага ділиться між осями майже порівну'),
    () => t('Двигун, коробка й міст стоять окремо, тож до кожного простіше дістатися'),
  ],
  cons: [
    () => t('Кардан проходить під салоном, і посередині підлоги доводиться робити тунель'),
    () => t('Вал, опора й окремий міст додають ваги, а погано зрівноважений кардан трясе авто'),
    () => t('На снігу рушити важче, бо на ведучій осі менше половини ваги. Часто досить 35–50 кг у багажнику'),
    () => t('Якщо в повороті додати забагато газу, задні колеса зриваються й авто крутить'),
  ],
  others: [
    () => t('Panhard et Levassor 1891 року: двигун попереду, ведучі колеса позаду. Цю схему довго так і звали, «система Панара»'),
    () => t('Opel Kadett B, маленьке задньопривідне авто 1966 року масою 780 кг'),
    () => t('Більшість вантажівок і пікапів: що важчий вантаж, то дужче він притискає ведучі колеса'),
  ],
  seeAlso: ['fwd', 'mr', 'rr'],
  sources: [
    'https://historicdb.fia.com/sites/default/files/car_attachment/1662735601/homologation_form_number_5327_group_a.pdf',
    'https://historicdb.fia.com/sites/default/files/car_attachment/1601058002/homologation_form_number_5327_group_n.pdf',
    'https://bmwfans.info/parts-catalog/E30-2-doors/Europe/M3-S14/L-M/browse/rear_axle/rear_axle_drive',
    'https://bmwfans.info/parts-catalog/E30-2-doors/Europe/M3-S14/L-M/browse/rear_axle/differential_limited_slip_diff_unit',
    'https://bmwfans.info/parts-catalog/E30-2-doors/Europe/M3-S14/L-M/browse/drive_shaft/drive_shaft_univ_joint_center_mounting',
    'https://www.lfs.net/attachment/44487',
    'https://ik.imagekit.io/agmamedia/gt/issues/1120x/automotive-drive-concepts.pdf',
    'https://en.wikipedia.org/wiki/Front-engine,_rear-wheel-drive_layout',
  ],
};
