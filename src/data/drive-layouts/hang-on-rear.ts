// The article of the page «Four-wheel drive with a coupling to the front axle» (#/drivetrains/hang-on-rear), on the
// Porsche 911 Carrera 4 (992). Its sources, read for docs/research/drivetrains.md §6.3, §6.6 and §7.9 and for the car's
// records: Porsche's own history of its four-wheel drives (the planetary centre of 1988, the viscous coupling of the 993
// and the 996, PTM, the 997 Turbo's 400 N·m, 300 N·m and 100 ms), its release of the Carrera 4 of 2019 (the clutch and
// the differential cooled by water), its US data sheet of the Carrera 4S (3.33), BMW's page of the M5 (4WD, 4WD Sport,
// 2WD). BMW's 40:60, 80 % and 100 ms are secondary, and the text says of the first what it is: a target of the control.
// English: src/i18n/en/drivetrains-hang-on-rear.ts.

import { t } from '../../i18n/t.ts';
import type { LayoutArticle } from '../drive-layouts.ts';

export const HANG_ON_REAR_ARTICLE: LayoutArticle = {
  lead: () =>
    t('Задні колеса тягнуть завжди, а передні під’єднує муфта, пакет дисків перед переднім мостом. Це задньопривідне авто, якому передня вісь допомагає, коли задня вже не тримає.'),
  how: () =>
    t('Коробка крутить задній диференціал напряму. Від неї вперед іде тонкий вал до муфти, що стоїть разом із переднім диференціалом. Поки диски відпущено, передні колеса просто котяться. Електроніка стискає диски, і передня вісь отримує момент, але не більший за той, який вони здатні втримати. Муфта передає його лише від швидшого вала до повільнішого, тож без випередження чи буксування ззаду вперед не піде нічого.'),
  why: () =>
    t('На розгоні вага переходить назад, тож основну тягу вигідно лишити задній осі, а передній давати лише надлишок. Передні шини тоді майже вільні для керма. У 911 двигун і коробка стоять ззаду, і передній вісі вистачає вала й невеликого вузла з муфтою.'),
  car: () =>
    t('Porsche називає цю систему Porsche Traction Management, PTM. У Carrera 4 покоління 992 муфта й передній диференціал мають водяне охолодження. Перше Carrera 4 1988 року мало планетарний міжосьовий 31:69, покоління 993 і 996 в’язкісну муфту, що чекала на ковзання. Від довгого буксування рідина такої муфти гріється, і вона майже замикається; у 996 її охолоджувала олива переднього моста. На цій сторінці в’язкісну муфту можна поставити замість керованої, на вкладці «Налаштувати», і порівняти на льоду в сцені «Хто перший».'),
  verify: () =>
    t('Найбільший момент муфти 450 Н·м і запізнення 0,045 с — оцінки: для Carrera 4 Porsche їх не публікує. Відомо інше: у 911 Turbo покоління 997 муфта тримала до 400 Н·м і відповідала щонайдовше за 100 мс. Запізнення виведено звідси: з ним за 100 мс муфта проходить 90 % шляху. Передню головну передачу 3,33 узято з даних Carrera 4S, а те, що вал до неї крутиться зі швидкістю задньої ведучої шестерні, припускаємо. Випередження передньої осі на 0,5 % понад різницю головних передач, усі числа в’язкісної муфти, висоту центра мас 0,47 м, розміри валів і інерцію коліс теж оцінено.'),
  pros: [
    () => t('На сухому лишається задньопривідним: передні шини вільні для керма'),
    () => t('Коли задні колеса буксують, момент іде вперед без міжосьового диференціала'),
    () => t('Керована муфта стискається від газу, ще до буксування'),
  ],
  cons: [
    () => t('Передня вісь не отримає більше, ніж тримають диски'),
    () => t('Довге ковзання гріє диски: Porsche охолоджує муфту водою'),
    () => t('Передні колеса мають бути зв’язані так, щоб трохи випереджати дорогу, інакше муфті нічого передавати'),
  ],
  others: [
    () => t('911 Turbo покоління 997, 2006 рік: муфта до 400 Н·м, хоча на сухому передні колеса буксували вже десь від 300 Н·м'),
    () => t('BMW xDrive: муфта в роздавальній коробці веде передню вісь. «40:60» — ціль керування у звичайному русі, а не передаточне число: шестерень, що ділили б момент, там немає. Цифра зі сторонніх джерел'),
    () => t('BMW M5 покоління F90: водій вибирає 4WD, 4WD Sport або 2WD, де муфту відпущено й тягнуть лише задні колеса'),
  ],
  seeAlso: ['hang-on', 'rr', 'centre-lsd'],
  sources: [
    'https://newsroom.porsche.com/en/2019/products/porsche-911-carrera-4-coupe-cabriolet-all-wheel-drive-18652.html',
    'https://newsroom.porsche.com/en/history/porsche-all-wheel-drive-milestones-lohner-porsche-cisitalia-racing-car-carrera-4-viscous-coupling-porsche-traction-management-ptm-911-turbo-15046.html',
    'https://newsroom.porsche.com/dam/jcr:d5712d5c-b376-41d9-8201-09731162e143/2020_911_Carrera_S_and_911_Carrera_4S_US_specifications.pdf.PDF',
    'https://www.vaglinks.com/Docs/SSP/VWUSA.COM_SSP_333_4Motion_With_Haldex.pdf',
    'https://newsroom.bmwgroup.com/global/the-new-bmw-m5-with-m-xdrive',
  ],
};
