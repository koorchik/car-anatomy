// Written by «node scripts/sources.ts write» from sources/: do not edit (docs/sources.md).

import type { Stated } from '../../shared/stated.ts';
import type { BodyCarId } from '../ids.ts';

export const STATED: Readonly<Partial<Record<BodyCarId, Stated>>> = {
  'bmw-m3-e30': {
    sources: [
      'https://historicdb.fia.com/sites/default/files/car_attachment/1662735601/homologation_form_number_5327_group_a.pdf',
      'https://historicdb.fia.com/sites/default/files/car_attachment/1601058002/homologation_form_number_5327_group_n.pdf',
    ],
    secondary: [
      'https://www.auto-motor-und-sport.de/test/bmw-m3-e30/technische-daten/',
    ],
    unverified: [
      'front.knuckle',
      'turning.kind',
    ],
  },
  'civic-type-r-fk8': {
    sources: [
      'https://hondanews.eu/eu/en/cars/media/pressreleases/108909/2017-honda-civic-type-r1',
      'https://www.honda.co.jp/auto-archive/civic/type-r/2021/common/pdf/civictype-r_spec_list.pdf',
      'https://hondanews.com/en-US/releases/release-76077cde3e21424d8dc94793aa0807d4-2018-civic-type-r-specifications-features',
    ],
    secondary: [],
    unverified: [],
  },
  'porsche-718-cayman-gt4': {
    sources: [
      'https://newsroom.porsche.com/dam/jcr:c3c85a80-ec8c-4621-b26c-bd857871e973/PAG_718_Cayman_GT4_PDK_EN.pdf',
      'https://newsroom.porsche.com/dam/jcr:9d3bf006-e826-425e-9e0f-ed340ac1dca4/Press_Kit_2020_718_Spyder_Cayman_GT4.pdf.PDF',
      'https://newsroom.porsche.com/dam/jcr:a6e80e45-d9d7-4cb8-a43d-16a6da449e0b/2020_718_Cayman_GT4_and_718_Spyder_tech_specs.pdf.PDF',
      'https://newsroom.porsche.com/en/press-kits/718-spyder-cayman-gt4/fahrwerk-und-regelsysteme.html',
    ],
    secondary: [],
    unverified: [
      'front.knuckle',
      'rear.knuckle',
      'turning.kind',
    ],
  },
  'porsche-911-carrera-t-992': {
    sources: [
      'https://newsroom.porsche.com/dam/jcr:f50e6bb0-6e82-4062-b167-532afdf23ac9/992%20911%20Carrera%20T%20Technical%20Specifications.pdf',
      'https://newsroom.porsche.com/en_AU/2023/products/porsche-911-carrera-t-product-highlights-32961.html',
    ],
    secondary: [],
    unverified: [
      'front.knuckle',
      'turning.kind',
    ],
  },
  'subaru-wrx-sti-va': {
    sources: [
      { title: 'Subaru WRX STI MY2017 specifications, US', publisher: 'Subaru', year: 2016 },
      'https://www.subaru.com/services/vehicles/pdf/trimComparison/2019/WRX',
      'https://media.subaru.com/pressrelease/575/1/2015-subaru-wrx-sti',
    ],
    secondary: [],
    unverified: [
      'front.knuckle',
      'turning.kind',
    ],
  },
};
