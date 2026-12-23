// The article of the page «Four-wheel drive with a coupling to the rear axle» (#/drivetrains/hang-on), on the Toyota GR
// Yaris. Its sources, read for docs/research/drivetrains.md §4.3, §6.6 and §7.8 and for the car's records: Toyota (GB)'s
// launch release of 2020 (no centre differential, the coupling, the modes 60:40, 30:70 and 50:50, "a theoretical range
// from 100:0 to 0:100", Torsens with the Circuit Pack alone, "slightly different gear ratios"), its Japanese sheet of
// 2020 for the reductions, and its developers in Car Watch for the 0.7 %; Volkswagen's self-study programmes 206 and 333 for the Haldex coupling and the diagonal; Volkswagen's and
// Audi's own pages for the Golf R and the quattro with ultra, BorgWarner's paper for the later Haldex generations. That a coupling's share is what its capacity and the tyres
// make of it is derived. English: src/i18n/en/drivetrains-hang-on.ts.

import { t } from '../../i18n/t.ts';
import type { LayoutArticle } from '../drive-layouts.ts';

export const HANG_ON_ARTICLE: LayoutArticle = {
  lead: () =>
    t('Передні колеса тягнуть завжди, а задні під’єднує муфта, пакет дисків перед заднім мостом. Міжосьового диференціала немає зовсім.'),
  how: () =>
    t('Коробка крутить передній диференціал напряму. Поруч із ним роздавальний редуктор повертає частину обертання назад, до кардана. Перед заднім мостом кардан входить у муфту. Поки диски відпущено, задня вісь просто котиться. Електроніка стискає їх, і задній міст отримує момент, але не більший за той, який диски здатні втримати. Муфта передає його лише від швидшого вала до повільнішого.'),
  why: () =>
    t('Двигун стоїть спереду впоперек, і передній привід уже готовий. Щоб додати до нього задню вісь, вистачає редуктора, кардана й муфти. А ще муфту можна будь-коли відпустити: у повороті, під гальмуванням, коли працює ABS. Відсоток на задню вісь тут не вирізано в шестернях: скільки вийде, залежить від того, наскільки стиснуто диски і що тримають шини.'),
  car: () =>
    t('Toyota називає цю систему GR-Four і дає їй три режими: 60:40 у Normal, 30:70 у Sport і 50:50 у Track, а межі описує як «теоретично від 100:0 до 0:100». Це цілі керування, а не передаточні числа: у сцені «Хто перший» кожен режим задано межею муфти, і видно, що з неї виходить. Диференціали в мостах базового авто вільні, Torsen спереду й ззаду йде лише з пакетом Circuit Pack: поставте «Гвинтовий самоблок» обом мостам і порівняйте.'),
  verify: () =>
    t('Найбільший момент муфти 1300 Н·м і запізнення 0,1 с — оцінки: Toyota їх не публікує. Закони режимів Normal, Sport і Track теж не опубліковано, тож тут муфта лише стискається від газу. За аркушем Toyota 2020 року головна передача спереду 3,941 на 1–4-й передачах і 3,350 на решті, а ззаду 2,277, бо роздавальний редуктор розганяє кардан. Числа самого редуктора Toyota не публікує, тож у моделі кардан крутиться зі швидкістю передньої ведучої шестерні, а задній міст має ті самі 3,941: для коліс це те саме, а справжній кардан крутиться в 1,73 раза повільніше. На рівному ходу вал за муфтою крутиться на 0,7 % повільніше, ніж вал перед нею, тож муфті завжди є що передати. Цю цифру назвали пресі розробники, і то про авто з 2024 року; про перше авто друкували лише «менше ніж 1 %». Оцінено також висоту центра мас 0,52 м, розміри валів і зчеплення, інерцію коліс.'),
  pros: [
    () => t('Легко додати до передньопривідного авто з поперечним двигуном'),
    () => t('Муфта відпускає задню вісь, коли вона заважає: у повороті й під гальмуванням'),
    () => t('Керування може стиснути диски ще до того, як передні колеса забуксують'),
  ],
  cons: [
    () => t('Задня вісь ніколи не отримає більше, ніж тримають диски'),
    () => t('Якщо муфта ковзає довго, диски гріються'),
    () => t('Керування, що чекає на ковзання, спершу дає переднім колесам забуксувати'),
  ],
  others: [
    () => t('Перша муфта Haldex у Volkswagen не мала чим стиснутися сама: диски стискали поршні, які рухала різниця швидкостей валів. На гальмуванні вона відпускала диски'),
    () => t('Друге покоління, Golf 2004 року: муфта просто перед заднім диференціалом, а для стискання вистачає різниці в 1–2 об/хв, яка є й на звичайному розгоні'),
    () => t('Volkswagen Golf R 2010 року: електричний насос тримає до 30 бар, клапан ставить тиск за потрібним моментом, тож муфта стискається й без ковзання коліс і може віддати назад майже 100 % моменту'),
    () => t('Новіші муфти BorgWarner: відцентровий насос замість акумулятора й клапана, а далі безщітковий електродвигун'),
    () => t('Audi quattro з ultra 2016 року: муфта стоїть на виході коробки, а ще одна роз’єднує задній міст, і кардан тоді не крутиться'),
  ],
  seeAlso: ['hang-on-rear', 'centre-lsd', 'fwd'],
  variants: {
    // The record's own sources (src/data/drivelines/audi-q5-fy.ts) and docs/research/awd-layouts.md §1.2.
    'audi-q5-fy': {
      car: () =>
        t('Audi називає цю систему quattro ultra. Двигун стоїть уздовж авто, коробка крутить передній міст напряму. Задню вісь веде багатодискова муфта, але стоїть вона не біля заднього моста, а на виході коробки. Друга муфта, зубчаста, розрізає праву піввісь заднього моста. Коли повний привід не потрібен, розмикаються обидві, і кардан із веденою шестернею стоять. Керування дивиться наперед і, як пише Audi, рідко чекає на ковзання. У «Потоці потужності» видно, коли задню вісь від’єднано, і її можна втримати так, як ви хочете.'),
      verify: () =>
        t('800 Н·м — розрахунковий момент муфти з сервісної програми Audi. Коли задня вісь від’єднується, Audi не публікує: запізнення 0,05 с і пороги керування — наші оцінки. Для A6 allroad з такою самою системою Audi називає близько 0,2 с на повне під’єднання й понад 70 % моменту назад під сильним газом; чи так само в Q5, вона не каже. Головну передачу 5,302 узято з технічних даних Audi для переднього моста, а для заднього ми припускаємо таку саму. Що вал переднього моста йде всередині вихідного вала, відомо для спорідненої коробки, а для цієї це наш висновок. Висоту центра мас пораховано з коефіцієнта NHTSA для цього кузова. Оцінено розподіл ваги, положення й розміри валів, інерцію коліс.'),
      sources: [
        'https://uploads.audi-mediacenter.com/system/production/car_motorizations/1120/file_de/cea98844230377952a6f24d0db8d613766f88572/TD-Audi-Q5-45-TFSI-quattro-S_tronic-195kW-MHEV_240402.pdf',
        'https://www.audi-technology-portal.de/en/download?file=1602',
        'https://audi-technology-portal.de/en/download?file=1406',
        'https://static.nhtsa.gov/odi/tsbs/2018/MC-10153124-9999.pdf',
        'https://static.nhtsa.gov/odi/tsbs/2018/MC-10144688-9999.pdf',
        'https://static.nhtsa.gov/odi/tsbs/2015/MC-10118336-9999.pdf',
        'https://www.audi.com/en/press-releases/intelligent-integrated-instantly-available-quattro-ultra-in-the-audi-a6-allroad-18362/download',
        'https://static.nhtsa.gov/nhtsa/downloads/Safercar/Safercar_data.csv',
      ],
    },
  },
  sources: [
    'https://media.toyota.co.uk/?p=11533',
    'https://media.toyota.co.uk/wp-content/uploads/sites/5/pdf/240704-GR-Yaris-Tech-Specs.pdf',
    'https://autoprove.net/wp-content/uploads/2020/09/f60112d785a095b7c465b3f248d705bb-1.pdf',
    'https://car.watch.impress.co.jp/docs/news/2057986.html',
    'https://motor-fan.jp/article/1530650/',
    'https://www.vaglinks.com/Docs/SSP/VWUSA.COM_SSP_206_Haldex_AWD.pdf',
    'https://www.vaglinks.com/Docs/SSP/VWUSA.COM_SSP_333_4Motion_With_Haldex.pdf',
    'https://www.volkswagen-newsroom.com/en/the-golf-r-international-driving-presentation-ellmau-2010-2348/all-wheel-drive-of-the-golf-r-2371',
    'https://www.borgwarner.com/docs/default-source/default-document-library/next-generation-awd-actuators.pdf',
    'https://www.audi-technology-portal.de//en/drivetrain/quattro_en/audi-quattro-with-ultra-technology-en',
  ],
};
