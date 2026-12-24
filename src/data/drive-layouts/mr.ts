// The article of the page «Mid engine, rear drive» (#/drivetrains/mr), on the Porsche 718 Cayman GT4 with PDK. Its
// sources, read for docs/research/drivetrains.md §3.2, §5 and §7.3: Porsche's July 2020 release on the 718's PDK for the
// locking values, 30 per cent under load and 37 on overrun, and its 2020 press kit of the 718 Spyder and 718 Cayman GT4
// for Porsche Torque Vectoring, «targeted braking applications to the inner rear wheel». The press kit's own locking
// values, 22 and 27 per cent, are the manual's. Porsche publishes neither the weight split, which is AUTO BILD's
// 43 : 57 of a PDK car with the Clubsport package (March 2022, whole per cent), nor the height of the centre of mass. The
// 1450 kg are Porsche's: the GT4 RS weighs 1415 kg, "35 kg less than a PDK-equipped 718 GT4" (November 2021). That the 911 RSR of 2017 has its engine ahead of the rear axle is in Porsche's release of 16
// November 2016. English: src/i18n/en/drivetrains-mr.ts.

import { t } from '../../i18n/t.ts';
import type { LayoutArticle } from '../drive-layouts.ts';

export const MR_ARTICLE: LayoutArticle = {
  lead: () => t('Двигун стоїть між кабіною й задньою віссю, а коробка з головною передачею й диференціалом одразу за ним. Найважче в авто лежить поруч із колесами, які його штовхають, і недалеко від середини.'),
  how: () =>
    t('Кардана немає: від маховика до піввісей усе в одному вузлі. Колінвал дивиться вздовж авто, коробка з двома зчепленнями прикручена до двигуна ззаду, а обидва її вихідні вали крутять третій, із ведучою шестернею конічної пари. Ведене колесо цієї пари стоїть просто на осі задніх коліс, і з корпусу диференціала в обидва боки виходять короткі піввісі.'),
  why: () =>
    t('На задню вісь припадає понад половину ваги ще до старту, а під час розгону туди переходить іще. Що дужче колесо притиснуте, то більшу силу тримає його шина, тож саме ведучі колеса мають найбільший запас. Водночас двигун лежить усередині бази, а не за віссю, тому авто легше почати повертати й легше зупинити поворот: важке стоїть близько до центра мас, і момент інерції рискання менший.'),
  car: () =>
    t('У 718 Cayman GT4 з PDK стоїть механічний самоблок. Porsche дає для нього 30 % блокування під тягою й 37 % під час гальмування двигуном, а з механічною коробкою 22 і 27 %. Тридцять відсотків означають, що колесо, яке тримає, отримує до 1,86 раза більший момент, ніж те, що буксує. Поруч працює Porsche Torque Vectoring: у повороті електроніка пригальмовує внутрішнє заднє колесо, і авто охочіше завертає. Це саме гальмо, а не муфта. У сцені потоку авто їде прямо, тому там працює лише самоблок.'),
  verify: () =>
    t('Не звірено з першоджерелом: поділ ваги 43:57 (наміряла редакція AUTO BILD на GT4 з PDK і пакетом Clubsport, Porsche його не публікує), висота центра мас 0,47 м (оцінка за класом авто), розміри піввісей, інерція коліс і те, що самоблок саме дисковий: Porsche пише лише «механічний». Як стоять вали в коробці, Porsche не описує: тут їх узято за зразком коробки VW DQ250. Модель бере одну шину для обох осей, а в справжнього авто задні ширші. Момент інерції рискання теж оцінено, з маси й бази за середнім відношенням авто, які виміряла NHTSA: виграшу від двигуна посередині в ньому немає, тож сцени його не показують.'),
  pros: [
    () => t('Ведучі колеса навантажені найбільше, і розгін навантажує їх ще'),
    () => t('Найважче стоїть близько до середини: авто швидко міняє напрямок'),
    () => t('Без кардана: легше й менше тертя'),
    () => t('Передні колеса лише повертають, тяга не смикає кермо'),
  ],
  cons: [
    () => t('Місце задніх сидінь займає двигун'),
    () => t('Коли задні шини вже ковзають, авто розвертається швидко, і зловити його важче'),
    () => t('До двигуна важко дістатися, а охолоджувати його треба радіаторами в носі'),
    () => t('На слизькому тягнуть лише дві шини з чотирьох'),
  ],
  others: [() => t('Porsche 718 Boxster і 718 Spyder: той самий вузол у відкритому кузові'), () => t('Porsche 911 RSR для перегонів на витривалість: з 2017 року його двигун стоїть перед задньою віссю')],
  seeAlso: ['rr', 'fr', 'hang-on-rear'],
  sources: [
    'https://www.autobild.de/artikel/porsche-718-cayman-gt4-porsche-911-gt3-vergleich-21256469.html',
    'https://newsroom.porsche.com/en/2021/products/porsche-718-cayman-gt4-rs-la-auto-show-26459.html',
    'https://newsroom.porsche.com/en/2020/products/porsche-dual-clutch-transmission-718-22146.html',
    'https://newsroom.porsche.com/dam/jcr:9d3bf006-e826-425e-9e0f-ed340ac1dca4/Press_Kit_2020_718_Spyder_Cayman_GT4.pdf.PDF',
    'https://newsroom.porsche.com/dam/jcr:1db20d79-c699-4911-831e-d9045d25157c/PAG_718_Spyder_PDK_EN.pdf',
    'https://newsroom.porsche.com/dam/jcr:a6e80e45-d9d7-4cb8-a43d-16a6da449e0b/2020_718_Cayman_GT4_and_718_Spyder_tech_specs.pdf.PDF',
    'https://newsroom.porsche.com/dam/jcr:470e9736-5c08-4dad-93d2-9d5c786abeef/PM_911_RSR_2017_ENG.pdf',
  ],
};
