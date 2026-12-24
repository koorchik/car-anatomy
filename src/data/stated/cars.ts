// Written by «node scripts/sources.ts write» from sources/: do not edit (docs/sources.md).

import type { Stated } from '../../shared/stated.ts';
import type { BodyCarId } from '../ids.ts';

export const STATED: Readonly<Partial<Record<BodyCarId, Stated>>> = {
  'audi-q5-8r': {
    sources: [
      'https://manualesaudi.com/AudiQ5/AudiQ52008/en_GB/onboard/o_m00560.htm',
      'https://static.nhtsa.gov/nhtsa/downloads/Safercar/Safercar_data.csv',
      'https://www.epa.gov/sites/default/files/2016-07/15tstcar.csv',
      'https://www.adac.de/rund-ums-fahrzeug/autokatalog/marken-modelle/audi/q5/8r/214088/',
    ],
    secondary: [
      'https://www.auto-motor-und-sport.de/test/audi-q5-2-0-tfsi-quattro/technische-daten/',
      'https://www.audiblog.nl/2008/07/q5-in-detail',
    ],
    unverified: [
      'roadLoad.a',
      'roadLoad.b',
      'roadLoad.c',
      'body.cgHeightM',
      'body.frontShare',
      'dimensions.profile',
    ],
  },
  'audi-q5-fy': {
    sources: [
      'https://uploads.audi-mediacenter.com/system/production/car_motorizations/1120/file_de/cea98844230377952a6f24d0db8d613766f88572/TD-Audi-Q5-45-TFSI-quattro-S_tronic-195kW-MHEV_240402.pdf',
      'https://audi-mediacenter.com/en/publications/dimensions/dimensions-q5-1417/download',
      'https://static.nhtsa.gov/nhtsa/downloads/Safercar/Safercar_data.csv',
      'https://www.epa.gov/system/files/documents/2022-04/21-tstcar-2022-04-15.xlsx',
      'https://www.adac.de/rund-ums-fahrzeug/autokatalog/marken-modelle/audi/q5/fy-facelift/314537/',
    ],
    secondary: [],
    unverified: [
      'body.cgHeightM',
      'body.frontShare',
      'dimensions.profile',
    ],
  },
  'bmw-m3-e30': {
    sources: [
      'https://newsroom.bmwgroup.com/americas/download/571f5065-8869-4baf-a2bc-6050dca29bf4/20260728132508457-320.pdf',
      'https://historicdb.fia.com/sites/default/files/car_attachment/1662735601/homologation_form_number_5327_group_a.pdf',
      'https://historicdb.fia.com/sites/default/files/car_attachment/1601058002/homologation_form_number_5327_group_n.pdf',
      'https://www.adac.de/rund-ums-fahrzeug/autokatalog/marken-modelle/bmw/3er-reihe/e30/351581/',
      'https://www.lfs.net/attachment/44487',
    ],
    secondary: [
      'https://www.auto-motor-und-sport.de/test/bmw-m3-e30/technische-daten/',
      'http://www.m3-klassik.de/m3_daten.htm',
    ],
    unverified: [
      'massBasis',
      'body.frontShare',
      'body.cgHeightM',
      'body.inertia',
      'aero.cd',
      'aero.areaM2',
      'dimensions.profile',
      'packaging.crankFront',
      'packaging.bay',
      'packaging.exhaustExit',
      'packaging.fuelTank',
      'packaging.radiator',
    ],
  },
  'bmw-m3-e46': {
    sources: [
      'https://www.press.bmwgroup.com/austria/article/attachment/T0034198DE/54123',
      'https://archive.org/download/BMWTechnicalTrainingDocuments/ST041%20M3%20Complete%20Vehicle/1%20M3%20Complete%20Vehicle.pdf',
      'https://archive.org/download/BMWTechnicalTrainingDocuments/ST041%20M3%20Complete%20Vehicle/4%20RunningGear.pdf',
    ],
    secondary: [
      'https://en.wikipedia.org/wiki/BMW_M3',
    ],
    unverified: [
      'body.cgHeightM',
    ],
  },
  'chevrolet-camaro-ss-gen6': {
    sources: [
      'https://media.gm.com/content/dam/Media/documents/INTL/chevrolet/2018/vehicles/camaro/Camaro-Technical-Data-EN-102018.pdf',
      'https://static.nhtsa.gov/nhtsa/downloads/Safercar/Safercar_data.csv',
      'https://www.epa.gov/sites/default/files/2016-07/16tstcar.csv',
      'https://www.adac.de/rund-ums-fahrzeug/autokatalog/marken-modelle/chevrolet/camaro/6generation/294021/',
    ],
    secondary: [
      'https://en.wikipedia.org/wiki/Chevrolet_Camaro_(sixth_generation)',
    ],
    unverified: [
      'body.cgHeightM',
      'published.vmaxLimited',
    ],
  },
  'chevrolet-corvette-z06-c8': {
    sources: [
      'https://news.gm.com/home.detail.html/Pages/news/us/en/2021/oct/1026-corvette-z06.html',
      'https://www.chevroleteurope.com/content/dam/chevrolet/eu/master/en/index/share-assets/pdf/specs/Chevrolet_Corvette_Z06_Specifications_2025.pdf',
      'https://www.epa.gov/system/files/documents/2024-05/23-testcar-2024-05-17_0.xlsx',
    ],
    secondary: [
      'https://en.wikipedia.org/wiki/Chevrolet_Corvette_(C8)',
    ],
    unverified: [
      'roadLoad.a',
      'roadLoad.b',
      'roadLoad.c',
      'body.frontShare',
      'published.vmaxLimited',
      'body.cgHeightM',
    ],
  },
  'civic-type-r-fk8': {
    sources: [
      'https://www.honda.co.jp/auto-archive/civic/type-r/2021/common/pdf/civictype-r_spec_list.pdf',
      'https://hondanews.eu/eu/en/cars/media/pressreleases/108909/2017-honda-civic-type-r1',
      'https://hondanews.com/en-US/honda-automobiles/releases/2017-civic-type-r-specifications-features',
      'https://www.epa.gov/sites/default/files/2018-06/17tstcar-2018-05-30.xlsx',
      'https://www.adac.de/rund-ums-fahrzeug/autokatalog/marken-modelle/honda/civic/10generation/302943/',
    ],
    secondary: [],
    unverified: [
      'massBasis',
      'mount.front',
      'dimensions.frontOverhangM',
      'dimensions.rearOverhangM',
      'dimensions.profile',
      'body.cgHeightM',
      'packaging.crankFront',
      'packaging.bay',
      'packaging.fuelTank',
      'packaging.radiator',
      'packaging.intercooler',
      'packaging.exhaustExit.at',
    ],
  },
  'ford-focus-rs-mk3': {
    sources: [
      'https://web.archive.org/web/20220323235442/https://media.ford.com/content/dam/fordmedia/Europe/documents/productReleases/Focus%20RS/FocusRS_TechnicalSpecifications_EU.pdf',
      'https://static.nhtsa.gov/nhtsa/downloads/Safercar/Safercar_data.csv',
      'https://www.epa.gov/sites/default/files/2018-06/17tstcar-2018-05-30.xlsx',
      'https://www.adac.de/rund-ums-fahrzeug/autokatalog/marken-modelle/ford/focus/iii-facelift/250554',
    ],
    secondary: [],
    unverified: [
      'body.cgHeightM',
      'body.frontShare',
      'dimensions.frontOverhangM',
      'dimensions.rearOverhangM',
      'dimensions.groundClearanceM',
      'mount.front',
      'dimensions.profile',
    ],
  },
  'luaz-969m': {
    sources: [
      'https://ride-classic.com/sites/default/files/books/2020-09/ra-luaz-969m.rus_.pdf',
      'https://ride-classic.com/library/instrukciya-luaz-969m',
      'https://ride-classic.com/library/rukovodstvo-po-remontu-luaz-969m',
    ],
    secondary: [
      'https://ride-classic.com/sites/default/files/books/2020-09/avtomobil-luaz-969m.-ustroystvo-tekhnicheskoe-obsluzhivanie-remont.djvu',
    ],
    unverified: [
      'years',
      'engine',
      'dimensions.shape',
      'body.cgHeightM',
      'dimensions.profile',
    ],
  },
  'porsche-718-cayman-gt4': {
    sources: [
      'https://newsroom.porsche.com/dam/jcr:c3c85a80-ec8c-4621-b26c-bd857871e973/PAG_718_Cayman_GT4_PDK_EN.pdf',
      'https://www.adac.de/rund-ums-fahrzeug/autokatalog/marken-modelle/porsche/cayman/982c/315124/',
    ],
    secondary: [
      'https://www.autobild.de/artikel/porsche-718-cayman-gt4-porsche-911-gt3-vergleich-21256469.html',
    ],
    unverified: [
      'dimensions.frontOverhangM',
      'dimensions.rearOverhangM',
      'dimensions.groundClearanceM',
      'packaging.crankFront',
      'body.cgHeightM',
      'dimensions.profile',
      'packaging.bay',
      'packaging.exhaustExit',
      'packaging.fuelTank',
      'packaging.radiator',
    ],
  },
  'porsche-911-carrera-4-992': {
    sources: [
      'https://newsroom.porsche.com/en/2019/products/porsche-911-carrera-4-coupe-cabriolet-all-wheel-drive-18652.html',
      'https://porschecarshistory.com/wp-content/old/brochures5/40/2020%20992%20UK.pdf',
      'https://newsroom.porsche.com/dam/jcr:683ce58d-5a57-4bd0-bf5f-b1bf5fe1931d/2020_911_Carrera_and_911_Carrera_Cabriolet_US_specifications.pdf',
      'https://open.canada.ca/data/dataset/913f8940-036a-45f2-a5f2-19bde76c1252/resource/1445673a-904e-4947-afdc-74bf3d60e32a/download/2020_en.csv',
      'https://www.epa.gov/system/files/documents/2024-05/23-testcar-2024-05-17_0.xlsx',
      'https://nrd-static.nhtsa.dot.gov/reports/vehdb/v10000/v15500/v15500R002.pdf',
      'https://www.adac.de/rund-ums-fahrzeug/autokatalog/marken-modelle/porsche/911/992/312173/',
    ],
    secondary: [],
    unverified: [
      'dimensions.groundClearanceM',
      'body.cgHeightM',
      'dimensions.profile',
    ],
  },
  'porsche-911-carrera-t-992': {
    sources: [
      'https://newsroom.porsche.com/dam/jcr:f50e6bb0-6e82-4062-b167-532afdf23ac9/992%20911%20Carrera%20T%20Technical%20Specifications.pdf',
      'https://newsroom.porsche.com/en/2019/technology/porsche-911-carrera-type-992-powertrain-boxer-engine-16978.html',
      'https://newsroom.porsche.com/en/2022/products/porsche-new-911-carrera-t-touring-world-premiere-30087.html',
      'https://newsroom.porsche.com/en/press-kits/Porsche-Heritage-Experience/Porsche-911-(Typ-992)-Carrera-T.html',
      'https://www.epa.gov/system/files/documents/2024-05/23-testcar-2024-05-17_0.xlsx',
      'https://nrd-static.nhtsa.dot.gov/reports/vehdb/v10000/v15500/v15500R002.pdf',
    ],
    secondary: [
      'https://www.autobild.de/artikel/porsche-911-carrera-t-28462099.html',
      'https://www.auto-data.net/en/porsche-911-992-carrera-t-3.0-385hp-pdk-46703',
    ],
    unverified: [
      'years',
      'dimensions.groundClearanceM',
      'packaging.crankFront',
      'body.cgHeightM',
      'dimensions.profile',
      'packaging.bay',
      'packaging.exhaustExit',
      'packaging.fuelTank',
      'packaging.radiator',
      'packaging.intercooler.at',
    ],
  },
  'porsche-911-gt3-991-2': {
    sources: [
      'https://www.stuttcars.com/wp-content/uploads/2021/05/Porsche_US-911GT3_2018.pdf',
      'https://www.epa.gov/sites/default/files/2018-10/18tstcar-2018-10-24.xlsx',
    ],
    secondary: [
      'https://www.auto-motor-und-sport.de/test/porsche-911-gt3-991-2-supertest/technische-daten/',
    ],
    unverified: [
      'years',
      'body.frontShare',
      'body.cgHeightM',
    ],
  },
  'porsche-cayman-s-981': {
    sources: [
      'https://www.stuttcars.com/wp-content/uploads/2021/05/Cayman-981-2012-10-EN-2.pdf',
      'https://newsroom.porsche.com/dam/jcr:0036dadf-873b-46b8-86b2-841009f188af/2014_Cayman_Technical_Specifications.pdf.PDF',
      'https://open.canada.ca/data/dataset/913f8940-036a-45f2-a5f2-19bde76c1252/resource/58a57d56-477a-4309-8118-33fb4c0fe5ed/download/2014_en.csv',
    ],
    secondary: [
      'https://en.wikipedia.org/wiki/Porsche_Boxster_and_Cayman_(981)',
    ],
    unverified: [
      'body.cgHeightM',
    ],
  },
  'porsche-macan-95b': {
    sources: [
      'https://newsroom.porsche.com/dam/jcr:b47ff7c0-5982-4f32-8831-b3eda1ad486e/PAG_Macan_TD_EN.pdf',
      'https://static.nhtsa.gov/odi/tsbs/2022/MC-10217272-0001.pdf',
      'https://www.epa.gov/system/files/documents/2023-06/22-testcar-2023-06-13.xlsx',
    ],
    secondary: [
      'https://www.auto-motor-und-sport.de/test/kosten-realverbrauch-porsche-macan/technische-daten/',
    ],
    unverified: [
      'body.frontShare',
      'dimensions.frontOverhangM',
      'dimensions.rearOverhangM',
      'body.cgHeightM',
      'dimensions.profile',
    ],
  },
  'subaru-forester-sj': {
    sources: [
      'https://archive.org/details/2014-2018-Subaru-Forester-SJ-Service-Manual',
      'https://web.archive.org/web/20130923063728/http://subaru.ua/model/forester/characteristics',
      'https://s3.amazonaws.com/subarumedia.iconicweb.com/mediasite/specs/2017_Forester_specs-official.pdf',
      'https://static.nhtsa.gov/nhtsa/downloads/Safercar/Safercar_data.csv',
      'https://www.epa.gov/sites/default/files/2016-07/14tstcar.csv',
    ],
    secondary: [],
    unverified: [
      'years',
      'body.cgHeightM',
      'published.vmaxKmh',
      'published.zeroTo100S',
    ],
  },
  'subaru-wrx-sti-va': {
    sources: [
      { title: 'Subaru WRX STI MY2017 specifications, US', publisher: 'Subaru', year: 2016, pages: '1, 2' },
      'https://web.archive.org/web/20211115224859/https://www.media.subaru-global.com/en/news/1831',
      'https://www.subaru.de/hubfs/Service%20und%20Zubeh%C3%B6r/Prospektarchiv/WRX/WRX_STI_MJ2015_PTA.pdf',
      'https://open.canada.ca/data/dataset/913f8940-036a-45f2-a5f2-19bde76c1252/resource/fbe686a5-c6ab-4e9e-b64f-06386cc4c76e/download/2017_en.csv',
      'https://static.nhtsa.gov/nhtsa/downloads/Safercar/Safercar_data.csv',
      'https://www.epa.gov/sites/default/files/2016-07/15tstcar.csv',
    ],
    secondary: [
      'https://en.wikipedia.org/wiki/Subaru_WRX',
    ],
    unverified: [
      'body.cgHeightM',
      'packaging.crankFront',
      'published.vmaxLimited',
      'dimensions.profile',
      'packaging.bay',
      'packaging.exhaustExit',
      'packaging.fuelTank',
      'packaging.radiator',
      'packaging.intercooler',
    ],
  },
  'toyota-gr-supra-a90': {
    sources: [
      'https://media.toyota.co.uk/wp-content/uploads/sites/5/pdf/240429-GR-Supra-Press-Pack.pdf',
      'https://media.toyota.co.uk/wp-content/uploads/sites/5/pdf/240429-GR-Supra-Tech-Specs.pdf',
      'https://www.epa.gov/system/files/documents/2024-05/23-testcar-2024-05-17_0.xlsx',
    ],
    secondary: [
      'https://news.yahoo.com/no-toyota-supras-center-gravity-154000724.html',
    ],
    unverified: [],
  },
  'toyota-gr-yaris': {
    sources: [
      'https://cdn.uc.assets.prezly.com/f64bd841-53eb-419f-8818-d44d4706f17e/-/inline/no/GR%20Yaris%202024_DPL_Specs%20sheet.pdf',
      'https://media.toyota.co.uk/?p=11533',
      'https://www.toyota.co.uk/content/dam/toyota/nmsc/united-kingdom/brochure-downloads/gr-yaris.pdf',
    ],
    secondary: [
      'https://www.autobild.de/artikel/toyota-gr-yaris-test-turbo-allrad-ps-preis-kleinstwagen-21526391.html',
    ],
    unverified: [
      'body.frontShare',
      'aero.areaM2',
      'mount.front',
      'body.cgHeightM',
      'dimensions.profile',
    ],
  },
  'toyota-land-cruiser-100': {
    sources: [
      'https://lc100e.github.io/pdf/ncf/ncf147e/m_ap_0306.pdf',
      'https://lc100e.github.io/pdf/ncf/ncf147e/m_mo_0031.pdf',
      'https://www.epa.gov/sites/default/files/2016-07/03tstcar.csv',
    ],
    secondary: [],
    unverified: [
      'years',
      'mount.position',
      'roadLoad.a',
      'roadLoad.b',
      'roadLoad.c',
      'dimensions.groundClearanceM',
      'published.vmaxLimited',
      'body.cgHeightM',
      'dimensions.profile',
    ],
  },
  'toyota-prius-xw30': {
    sources: [
      'https://web.archive.org/web/20101226001731/http://pressroom.toyota.com/pr/tms/toyota/document/10_Prius_Product_Info_final.pdf',
      'https://media.toyota.co.uk/wp-content/uploads/sites/5/pdf/Prius-gen3-UK-launch-pack-2009.pdf',
      'https://attachments.priuschat.com/attachment-files/2024/06/251841_3rd_gen_-_Timing_Chain_Cover_Install.pdf',
      'https://nrd-static.nhtsa.dot.gov/reports/vehdb/v00000/v07300/v07358R001.pdf',
      'https://static.nhtsa.gov/nhtsa/downloads/Safercar/Safercar_data.csv',
      'https://www.epa.gov/sites/default/files/2016-07/10tstcar.csv',
    ],
    secondary: [],
    unverified: [
      'years',
      'body.cgHeightM',
      'published.vmaxLimited',
    ],
  },
};
