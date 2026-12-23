// Page macpherson: the strut corner JTEKT measured (src/suspension/templates/macpherson.ts) and, as its real car, the
// Honda Civic Type R FK8 with the dual-axis knuckle (stage P4). The Civic's design is the catalogue's own
// (src/suspension-designer/catalogue.ts, from its shared record, chassis and drivetrain), so the page and the designer
// show the same car. English: src/i18n/en/suspension-macpherson.ts.

import { t } from '../../i18n/t.ts';
import { catalogueEntry } from '../../suspension-designer/catalogue.ts';
import type { PageCar, SuspensionPage } from '../../suspension-designer/page-cars.ts';
import { jtektCorner } from '../../suspension/templates/macpherson.ts';
import { suspensionCarLink } from '../suspension-links.ts';

const CIVIC_FK8: PageCar = {
  link: suspensionCarLink('macpherson', 'civic-type-r-fk8')!,
  design: catalogueEntry('civic-type-r-fk8')!.design,
  facts: [
    t('Спереду стійка Макферсон з кулаком на двох осях (dual-axis): колесо повертається відносно стійки на власній осі, ближчій до колеса, тож стійка не повертається разом із ним.'),
    t('Плече обкатки на осі колеса через це менше, ніж у звичайної стійки, і кермо менше смикає, коли 320 к.с. ідуть на передні колеса.'),
    t('Ззаду багаторичажна підвіска, на обох осях стабілізатори.'),
  ],
  sources: [
    'https://hondanews.eu/eu/en/cars/media/pressreleases/108909/2017-honda-civic-type-r1',
    'https://www.honda.co.jp/auto-archive/civic/type-r/2021/common/pdf/civictype-r_spec_list.pdf',
    'https://hondanews.com/en-US/releases/release-76077cde3e21424d8dc94793aa0807d4-2018-civic-type-r-specifications-features',
  ],
  // The weight split is the shared record's; Honda's US sheets give 61.8 to 62.1 % in front for the same body and engine.
  // The centre of mass is the record's estimate. The knuckle's own axis: Honda gives no figures, the split axis is the
  // template's (SPLIT_KNUCKLE_DEFAULTS).
  unverified: ['cgHeightMm', 'kingpinOffsetMmF', 'kpiDegF'],
};

// The 718 Cayman GT4 with the PDK (stage C8c): the same record the car overview and the drive build it from, so the
// page shows the rear strut the overview draws. Porsche's US technical specifications (primary) give the struts on both
// axles with anti-roll bars and the 30 mm lower ride height, its 2020 press kit the GT3's upside-down dampers and arms;
// its chassis page puts the upside-down dampers on the rear axle in so many words. Of the front's dampers no source
// says it, so the front strut stays conventional and unverified (src/data/chassis/porsche-718-cayman-gt4.ts).
const CAYMAN_GT4: PageCar = {
  link: suspensionCarLink('macpherson', 'porsche-718-cayman-gt4')!,
  design: catalogueEntry('porsche-718-cayman-gt4')!.design,
  facts: [
    t('Стійки Макферсон на обох осях. Задні колеса не повертаються, тож замість рульової тяги кожне тримає тяга сходження, закріплена на кузові.'),
    t('Двигун стоїть між салоном і задньою віссю, а задня стійка займає мало місця впоперек і лишає йому простір.'),
    t('Задні амортизатори перевернуті (upside-down): товстий корпус висить на верхній опорі, а в кулак іде тонша хромована труба. Їх, як і поздовжні й поперечні важелі та підрамники, взято з 911 GT3. Кузов на 30 мм нижчий, ніж в інших 718.'),
  ],
  sources: [
    'https://newsroom.porsche.com/dam/jcr:a6e80e45-d9d7-4cb8-a43d-16a6da449e0b/2020_718_Cayman_GT4_and_718_Spyder_tech_specs.pdf.PDF',
    'https://newsroom.porsche.com/dam/jcr:9d3bf006-e826-425e-9e0f-ed340ac1dca4/Press_Kit_2020_718_Spyder_Cayman_GT4.pdf.PDF',
    'https://newsroom.porsche.com/en/press-kits/718-spyder-cayman-gt4/fahrwerk-und-regelsysteme.html',
    'https://newsroom.porsche.com/dam/jcr:c3c85a80-ec8c-4621-b26c-bd857871e973/PAG_718_Cayman_GT4_PDK_EN.pdf',
  ],
  // The PDK car's 1450 kg DIN is Porsche AG's technical data of that car. The shared record's own estimates: the weight
  // split and the centre of mass. The hardpoints are JTEKT's strut on the car's tracks, the rear one with a toe link: Porsche publishes none. The front dampers may be
  // inverted too.
  unverified: ['frontShare', 'cgHeightMm', 'strutDamperF'],
};

export const MACPHERSON_PAGE: SuspensionPage = {
  id: 'macpherson',
  base: { end: 'F', corner: jtektCorner, geometry: 'measured' },
  cars: [CIVIC_FK8, CAYMAN_GT4],
};
