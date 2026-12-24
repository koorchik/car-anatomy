// Written by «node scripts/sources.ts write» from sources/: do not edit (docs/sources.md).

import type { Stated } from '../../shared/stated.ts';

export const STATED: Readonly<Record<string, Stated>> = {
  'i1': {
    sources: [
      'https://archive.org/details/manualzilla-id-7431825',
    ],
    secondary: [
      'https://www.cyclechaos.com/wiki/Royal_Enfield_BULLET_500_EFI',
    ],
    unverified: [
      'redline',
      'oilCooler',
      'powerHp',
      'powerRpm',
      'blockMaterial',
      'valvesPerCyl',
      'charger',
    ],
  },
  'i1/honda-cg125': {
    sources: [],
    secondary: [
      'https://archive.org/details/honda-cg-125-1976-to-1990-124cc-owners-workshop-manual-haynes-manuals-1994',
      'https://www.moto-data.net/honda/cg-125-1991-1994',
      'https://en.wikipedia.org/wiki/Honda_CG125',
    ],
    unverified: [
      'redline',
      'years',
      'powerHp',
      'flywheelKg',
    ],
  },
  'i1/ktm-690-duke': {
    sources: [
      'https://archive.org/details/manualzilla-id-5927001',
    ],
    secondary: [
      'https://www.cyclenews.com/2016/01/article/first-ride-ktm-690-duke/',
      'https://www.motorcycle.com/specs/ktm/sport/2018/duke/690/detail.html',
      'https://www.totalmotorcycle.com/motorcycles/2016/2016-KTM-690-Duke',
      'https://en.wikipedia.org/wiki/KTM_690_Duke',
    ],
    unverified: [
      'redline',
      'sump',
      'sparkPlugs',
      'years',
      'fuel',
      'blockMaterial',
      'flywheelKg',
    ],
  },
  'i1/vespa-gts-300-hpe': {
    sources: [
      'https://steelbytes.com/vespadocs/GTS300HPE/GTS300%20HPE%20E3%20Manual%20SuperTech%20APAC%201Q000831.pdf',
    ],
    secondary: [
      'https://www.bennetts.co.uk/bikesocial/reviews/bikes/vespa/vespa-gts-300-hpe-review-2019-specs',
      'https://www.moto-data.net/vespa/gts-300-hpe-basic-2019/m:amp',
    ],
    unverified: [
      'redline',
      'blockMaterial',
      'flywheelKg',
    ],
  },
  'i2': {
    sources: [
      'https://www.schaeffler.com/remotemedien/media/_shared_media/08_media_library/01_publications/schaeffler_2/symposia_1/downloads_11/Schaeffler_Kolloquium_2010_18_en.pdf',
    ],
    secondary: [
      'https://www.autodata1.com/en/car/fiat/500/new-500-facelift-2015-09-twinair-85-hp-turbo-startstop',
      'https://en.wikipedia.org/wiki/Fiat_TwinAir_engine',
    ],
    unverified: [
      'redline',
      'fuel',
      'boostBar',
    ],
  },
  'i2/fiat-500-f': {
    sources: [
      'https://archive.org/details/libretto-uso-e-manutenzione-fiat-500-d',
    ],
    secondary: [
      'https://www.motor-car.net/fiat/item/27454-fiat-500-d',
      'https://en.wikipedia.org/wiki/Fiat_500',
    ],
    unverified: [
      'redline',
      'years',
      'powerHp',
      'powerRpm',
      'torqueNm',
      'torqueRpm',
      'fuel',
      'charger',
    ],
  },
  'i2/fiat-126-594': {
    sources: [
      'https://www.adac.de/rund-ums-fahrzeug/autokatalog/marken-modelle/fiat/126/1generation-facelift/263155/',
    ],
    secondary: [
      'https://archive.org/details/126_20260805',
      'https://webshop.fiat500126.com/en/sites/429',
    ],
    unverified: [
      'redline',
      'years',
      'fuel',
      'valvesPerCyl',
      'charger',
    ],
  },
  'i2/bmw-i3-rex': {
    sources: [
      'https://archive.org/download/BMWTechnicalTrainingDocuments/ST1403a%20I1%20Complete%20Vehicle/12_W20%20Engine.pdf',
    ],
    secondary: [
      'https://motor-fan.jp/article/1547149/',
    ],
    unverified: [
      'redline',
      'years',
    ],
  },
  'i2/tata-nano': {
    sources: [],
    secondary: [
      'https://wikiwand.com/en/articles/Tata_Nano',
    ],
    unverified: [
      'redline',
      'torqueRpm',
      'fuel',
      'charger',
    ],
  },
  'i2/honda-n360': {
    sources: [
      'https://www.honda.co.jp/auto-archive/n360/1969/n360_sy.html',
    ],
    secondary: [
      'https://www.kucarfa.nl/Honda/N360GB.html',
      'https://en.wikipedia.org/wiki/Honda_N360',
    ],
    unverified: [
      'redline',
      'powerRpm',
      'torqueNm',
      'fuel',
      'blockMaterial',
      'valvesPerCyl',
      'charger',
    ],
  },
  'b2': {
    sources: [
      'https://a.storyblok.com/f/332646/x/1e712f6246/57-18200-854-1-2cv.pdf',
    ],
    secondary: [
      'https://www.ultimatespecs.com/car-specs/Citroen/52/Citroen-2CV-6-Special.html',
      'https://www.carsales.com.au/research/citroen/2cv/1985/6-special/',
      'https://en.wikipedia.org/wiki/Citro%C3%ABn_2CV',
    ],
    unverified: [
      'redline',
      'oilCooler',
      'ignition',
      'fuel',
    ],
  },
  'b2/bmw-r1250': {
    sources: [
      'https://www.bmw-motorrad.com.my/en/models/adventure/r1250gs/technicaldata.html',
      'https://manuals.bmw-motorrad.com/manuals/BA-Extern/IN/BA-INTERNET-COM/PDF/R_0J91_RM_0119_01.pdf',
    ],
    secondary: [
      'https://www.moto-data.net/bmw/r-1250gs-2021',
    ],
    unverified: [
      'lowCam',
      'years',
      'blockMaterial',
      'switchRpm',
    ],
  },
  'b2/tatra-11': {
    sources: [],
    secondary: [
      'https://automobilrevue.cz/rubriky/presunuto-na-trucker-cz-truck-bus/historie/tatra-11-dvouvalec-slavi-stovku_49394.html',
      'https://www.tatra.lima-city.ch/presse/tatra_hyan_6/THauto_06_2017_Tatra%2011%20a%2012-1.pdf',
      'https://en.wikipedia.org/wiki/Tatra_11',
    ],
    unverified: [
      'redline',
      'fuelSystem',
      'cooling',
      'fuel',
      'compression',
      'blockMaterial',
    ],
  },
  'b2/panhard-tigre': {
    sources: [],
    secondary: [
      'https://www.motorsportmagazine.com/archive/page/march-1962/36',
      'https://www.automobile-sportive.com/guide/cd/cd-panhard.php',
    ],
    unverified: [
      'redline',
      'fuelSystem',
      'cooling',
      'years',
      'engineCode',
      'fuel',
      'compression',
      'blockMaterial',
      'valvetrain',
    ],
  },
  'b2/toyota-sports-800': {
    sources: [],
    secondary: [
      'https://www.jahfa.jp/wp/wp-content/uploads/2017/02/2012.pdf',
      'https://www.kfz-tech.de/Engl/Hersteller/Toyota/ToyotaSports800.htm',
      'https://en.wikipedia.org/wiki/Toyota_U_engine',
    ],
    unverified: [
      'redline',
      'fuelSystem',
      'cooling',
      'fuel',
      'blockMaterial',
    ],
  },
  'b2/bmw-700': {
    sources: [
      'https://www.bmwgroup-classic.com/en/models/bmw-classics/product-description-page.ad-179-1.bmw-700-sedan.html',
      'https://historicdb.fia.com/sites/default/files/car_attachment/1601084701/homologation_form_number_1140_group_t.pdf',
    ],
    secondary: [
      'https://kfz-tech.de/Engl/Buchprojekte/BMW1/700.htm',
      'https://en.wikipedia.org/wiki/BMW_700',
    ],
    unverified: [
      'redline',
      'cooling',
      'torqueRpm',
      'fuel',
    ],
  },
  'v2': {
    sources: [
      'https://h-dmediakit.com/assets/documents/news/eu/2016-08/Milwaukee-Eight_FINAL.pdf',
    ],
    secondary: [
      'https://bikeindia.in/milwaukee-eight-harley-davidson-reveal-new-107-and-114-engines/',
      'https://ultimatemotorcycling.com/2020/05/15/2020-harley-davidson-road-glide-buyers-guide-specs-prices/',
      'https://powersportsguide.com/harley-davidson-hp-chart',
      'https://en.wikipedia.org/wiki/Harley-Davidson_Milwaukee-Eight_engine',
    ],
    unverified: [
      'redline',
      'firingOrder',
      'firingIntervals',
      'sump',
      'oilCooler',
      'cooling',
      'fuel',
      'charger',
      'stroke',
    ],
  },
  'v2/ducati-1299-panigale': {
    sources: [],
    secondary: [
      'https://ultimatemotorcycling.com/2014/11/03/2015-ducati-1299-panigale-first-look-205-hp-367-lbs/',
      'https://www.cycleworld.com/2015/01/26/ducati-1299-panigale-superbike-engine-technical-analysis-with-photos',
      'https://www.moto-data.net/ducati/1299-panigale-2017/m:amp',
    ],
    unverified: [
      'redline',
      'firingOrder',
      'firingIntervals',
      'years',
      'fuel',
      'blockMaterial',
      'flywheelKg',
    ],
  },
  'v2/ktm-1290-super-duke-r': {
    sources: [
      'https://archive.org/details/manualzilla-id-5749835',
    ],
    secondary: [
      'https://www.visordown.com/news/new-bikes/2020-ktm-1290-super-duke-r-revealed-%E2%80%93-overview-full-specs',
      'https://moto-data.net/ktm/1290-super-duke-r-2020',
    ],
    unverified: [
      'redline',
      'firingOrder',
      'firingIntervals',
      'sump',
      'sparkPlugs',
      'years',
      'fuel',
      'compression',
      'blockMaterial',
      'flywheelKg',
    ],
  },
  'v2/hd-pan-america-revolution-max': {
    sources: [
      'https://h-dmediakit.com/assets/documents/my21-spec/Hjbdb754gbvatysdefw/pan-america.pdf',
    ],
    secondary: [
      'https://ultimatemotorcycling.com/?p=229359',
    ],
    unverified: [
      'firingOrder',
      'firingIntervals',
      'flywheelKg',
    ],
  },
  'v2/moto-guzzi-v85-tt': {
    sources: [
      'https://www.thisoldtractor.com/mg_manuals/workshop_manual_v85_en.pdf',
    ],
    secondary: [
      'https://www.visordown.com/news/new-bikes/moto-guzzi-v85-tt-specs-tech-and-video',
    ],
    unverified: [
      'redline',
      'firingOrder',
      'firingIntervals',
      'blockMaterial',
      'flywheelKg',
    ],
  },
  'i3': {
    sources: [
      'https://media.toyota.co.uk/wp-content/uploads/sites/5/pdf/240704-GR-Yaris-Tech-Specs.pdf',
    ],
    secondary: [
      'https://www.guideautoweb.com/en/articles/61685/2021-toyota-gr-yaris-one-quick-drive-is-enough-to-fall-in-love',
      'https://www.auto-data.net/en/toyota-yaris-xp210-gr-1.6-261hp-gr-four-38960',
      'https://en.wikipedia.org/wiki/Toyota_G16E_engine',
    ],
    unverified: [
      'firingOrder',
      'phaseRange',
      'fuel',
      'boostBar',
    ],
  },
  'i3/fiesta-10-ecoboost': {
    sources: [
      'https://archive.org/details/ford_2015-fiesta',
    ],
    secondary: [
      'https://www.thetruthaboutcars.com/2014/10/deep-dive-ford-1-0l-ecoboost/',
      'https://en.wikipedia.org/wiki/Ford_EcoBoost_engine',
    ],
    unverified: [
      'redline',
      'firingOrder',
      'phaseRange',
      'years',
      'fuel',
      'boostBar',
    ],
  },
  'i3/fiesta-st-15-ecoboost': {
    sources: [],
    secondary: [
      'https://www.goodwood.com/grr/road/news/grr-garage-four-things-we-love-about-our-new-fiesta-st/',
      'https://www.carkeys.co.uk/car-reviews/2018-ford-fiesta-st-review',
      'https://autoexpress.co.uk/ford/fiesta/104305/st-hatchback',
      'https://www.auto-data.net/en/ford-fiesta-viii-mk8-5-door-st-1.5-ecoboost-200hp-33099',
      'https://en.wikipedia.org/wiki/Ford_EcoBoost_engine',
    ],
    unverified: [
      'firingOrder',
      'fuel',
      'boostBar',
    ],
  },
  'i3/bmw-i8-15': {
    sources: [
      'https://archive.org/download/BMWTechnicalTrainingDocuments/ST1408%20I12%20Complete%20Vehicle%20_/I8.pdf',
      'https://archive.org/download/BMWTechnicalTrainingDocuments/ST1505%20B58%20Engine/B58%20Engine.pdf',
    ],
    secondary: [
      'https://www.carsales.com.au/research/bmw/i8/2014/no-badge/',
      'https://de.wikipedia.org/wiki/BMW_B38',
    ],
    unverified: [
      'redline',
      'firingOrder',
      'phaseRange',
      'years',
      'boostBar',
      'camPhaser',
      'liftControl',
    ],
  },
  'i3/daewoo-matiz-08': {
    sources: [],
    secondary: [
      'https://www.auto-data.net/en/daewoo-matiz-i-0.8-i-52hp-16373',
    ],
    unverified: [
      'redline',
      'firingOrder',
      'years',
      'fuel',
      'blockMaterial',
      'valvetrain',
      'directInjection',
    ],
  },
  'i4': {
    sources: [],
    secondary: [
      'https://en.wikipedia.org/wiki/Honda_K_engine',
    ],
    unverified: [
      'firingOrder',
      'phaseRange',
      'lowCam',
      'pistonJets',
      'fuel',
      'charger',
      'stroke',
      'camSwitch',
    ],
  },
  'i4/corolla-18-2zr-fe': {
    sources: [
      'https://archive.org/details/toyota_2014-corolla',
    ],
    secondary: [
      'https://en.wikipedia.org/wiki/Toyota_ZR_engine',
    ],
    unverified: [
      'firingOrder',
      'phaseRange',
      'years',
      'powerRpm',
      'fuel',
    ],
  },
  'i4/prius-2zr-fxe': {
    sources: [
      'https://web.archive.org/web/20101226001731/http://pressroom.toyota.com/pr/tms/toyota/document/10_Prius_Product_Info_final.pdf',
      'https://media.toyota.co.uk/wp-content/uploads/sites/5/pdf/Prius-gen3-UK-launch-pack-2009.pdf',
      'https://archive.org/details/toyota_2011-prius',
    ],
    secondary: [
      'https://en.wikipedia.org/wiki/Toyota_ZR_engine',
    ],
    unverified: [
      'redline',
      'firingOrder',
      'phaseRange',
      'idle',
      'intakeDuration',
    ],
  },
  'i4/bmw-m3-e30-s14': {
    sources: [
      'https://www.adac.de/rund-ums-fahrzeug/autokatalog/marken-modelle/bmw/3er-reihe/e30/351581/',
    ],
    secondary: [
      'https://www.auto-motor-und-sport.de/oldtimer/3-generationen-bmw-m3-e30-e36-e46-welcher-ist-der-beste/technische-daten/',
      'https://en.wikipedia.org/wiki/BMW_S14',
      'https://de.wikipedia.org/wiki/BMW_S14',
    ],
    unverified: [
      'redline',
      'ignition',
      'fuel',
    ],
  },
  'i4/zaz-1102-memz-245': {
    sources: [
      'https://web.archive.org/web/20051224015449/http://www.memz.com.ua:80/html/memz-245.htm',
    ],
    secondary: [
      'https://uk.wikipedia.org/wiki/%D0%9C%D0%B5%D0%9C%D0%97-245',
    ],
    unverified: [
      'redline',
      'fuelSystem',
      'years',
      'engineCode',
      'powerHp',
      'powerRpm',
      'torqueRpm',
      'fuel',
      'blockMaterial',
      'valvetrain',
      'valvesPerCyl',
      'rodLength',
    ],
  },
  'i4/civic-type-r-k20c1': {
    sources: [
      'https://archive.org/details/honda_2019-civichatchback',
      'https://www.honda.co.jp/auto-archive/civic/type-r/2021/common/pdf/civictype-r_spec_list.pdf',
      'https://hondanews.com/releases/honda-civic-type-r-powertrain',
      'https://hondanews.com/en-US/honda-automobiles/releases/2017-civic-type-r-specifications-features',
    ],
    secondary: [
      'https://en.wikipedia.org/wiki/Honda_K_engine',
    ],
    unverified: [
      'firingOrder',
      'phaseRange',
      'lowCam',
      'fuel',
      'switchRpm',
    ],
  },
  'i4/focus-rs-mk3-ecoboost-23': {
    sources: [
      'https://web.archive.org/web/20220704141342/https://media.ford.com/content/dam/fordmedia/Europe/de/Produkte/PKW/Focus%20RS/Preisliste_Ford_Focus_RS_neu.pdf',
      'https://web.archive.org/web/20220323235442/https://media.ford.com/content/dam/fordmedia/Europe/documents/productReleases/Focus%20RS/FocusRS_TechnicalSpecifications_EU.pdf',
      'https://motorsport.org.au/wpblob0fe832abcb/wp-content/uploads/docs/default-source/sporting-technical/group-3e/3-17-007-ford-focus-rs.pdf',
      'https://assets.adac.de/image/upload/Autodatenbank/Autotest/AT5513_Ford_Focus_RS/Ford_Focus_RS.pdf',
    ],
    secondary: [
      'https://www.mynewsdesk.com/se/ford/pressreleases/all-new-ford-focus-rs-makes-global-auto-show-debut-pioneers-innovative-awd-and-performance-technologies-1124368',
      'https://en.wikipedia.org/wiki/Ford_EcoBoost_engine',
    ],
    unverified: [
      'firingOrder',
      'idle',
      'boostBar',
      'rodLength',
    ],
  },
  'i4/audi-20-tfsi-155': {
    sources: [
      'https://manualesaudi.com/AudiQ5/AudiQ52008/en_GB/onboard/o_m00560.htm',
      'https://www.vaglinks.com/Docs/SSP/VWUSA.COM_SSP_922903_2.0L_4V_TFSI_Engine.pdf',
      'https://www.vaglinks.com/Docs/SSP/VWUSA.COM_SSP_436_2.0L_TFSI.pdf',
    ],
    secondary: [
      'https://www.auto-motor-und-sport.de/test/audi-q5-2-0-tfsi-quattro/technische-daten/',
    ],
    unverified: [
      'redline',
      'phaseRange',
      'idle',
      'years',
      'boostBar',
      'turboSizeHp',
      'rodLength',
      'flywheelKg',
      'headerLength',
      'camSwitch',
    ],
  },
  'i4/audi-20-tfsi-195': {
    sources: [
      'https://uploads.audi-mediacenter.com/system/production/car_motorizations/1120/file_de/cea98844230377952a6f24d0db8d613766f88572/TD-Audi-Q5-45-TFSI-quattro-S_tronic-195kW-MHEV_240402.pdf',
      'https://static.nhtsa.gov/odi/tsbs/2014/MC-10122162-9999.pdf',
    ],
    secondary: [],
    unverified: [
      'redline',
      'firingOrder',
      'phaseRange',
      'idle',
      'oilL',
      'years',
      'blockMaterial',
      'boostBar',
      'turboSizeHp',
      'rodLength',
      'flywheelKg',
      'headerLength',
      'camSwitch',
    ],
  },
  'i4/porsche-macan-20': {
    sources: [
      'https://newsroom.porsche.com/dam/jcr:b47ff7c0-5982-4f32-8831-b3eda1ad486e/PAG_Macan_TD_EN.pdf',
      'https://newsroom.porsche.com/dam/jcr:ad3f096e-4983-4ade-8298-51a9e739327b/PAG_Macan_EN.pdf',
      'https://newsroom.porsche.com/dam/jcr%3A1d75f76f-bf06-4840-931b-06cfc25c1be7/20260106_Macan_TechSpecs.pdf',
    ],
    secondary: [],
    unverified: [
      'firingOrder',
      'phaseRange',
      'lowCam',
      'idle',
      'years',
      'boostBar',
      'turboSizeHp',
      'rodLength',
      'flywheelKg',
      'headerLength',
      'switchRpm',
    ],
  },
  'i4d': {
    sources: [
      'https://archive.org/details/2004-skoda-octavia-ii-1z-workshop-manual-1.977-kw-tdi-pd-engine',
    ],
    secondary: [
      'https://www.motor-car.net/vw-engines/item/20090-vw-1-9-tdi-ea188-engine',
    ],
    unverified: [
      'redline',
      'oilPump',
      'boostBar',
    ],
  },
  'i4d/vw-20-tdi-ea288': {
    sources: [
      'https://pics.tdiclub.com/data/517/820433_EA288.pdf',
    ],
    secondary: [
      'https://en.wikipedia.org/wiki/List_of_Volkswagen_Group_diesel_engines',
    ],
    unverified: [
      'redline',
      'years',
      'boostBar',
    ],
  },
  'i4d/bmw-320d-n47': {
    sources: [
      'https://newsroom.bmwgroup.com/global/specifications-bmw-3-series-sedan-092010/',
    ],
    secondary: [
      'https://www.encycarpedia.com/bmw/12-320d-saloon',
      'https://www.motor-car.net/bmw-engines/item/16071-n47-engine',
      'https://manualmachine.com/bmw/n47/24437525-product-information',
    ],
    unverified: [
      'redline',
      'years',
      'boostBar',
    ],
  },
  'i4d/mercedes-240d-om616': {
    sources: [
      'https://mercedes-benz-publicarchive.com/marsClassic/en/instance/ko/240-D--W-123-D-24-1976---1985.xhtml?oid=5094',
      'https://www.adac.de/rund-ums-fahrzeug/autokatalog/marken-modelle/mercedes-benz/123/1generation/262266/',
    ],
    secondary: [
      'https://www.autodata1.com/en/car/mercedes-benz/w123/w123-240-d-72-hp-automatic',
      'https://archive.org/details/larry-warren-john-h-haynes-mercedes-benz-diesel-123-series-1976-thru-1985-4-and-',
      'https://en.wikipedia.org/wiki/Mercedes-Benz_OM616_engine',
    ],
    unverified: [
      'redline',
    ],
  },
  'i4d/peugeot-16-hdi': {
    sources: [],
    secondary: [
      'https://www.autohints.com/psa-9hz-dv6ted4-16l-109hp-inline-4-cylinder-engine-2528',
      'https://en.wikipedia.org/wiki/Ford_DLD_engine',
    ],
    unverified: [
      'redline',
      'firingOrder',
      'years',
      'compression',
      'blockMaterial',
      'boostBar',
      'bore',
      'stroke',
    ],
  },
  'b4': {
    sources: [
      'https://media.subaru.com/pressrelease/575/1/2015-subaru-wrx-sti',
      'https://archive.org/details/subaru_2019-wrx',
    ],
    secondary: [
      'https://pictures.dealer.com/subarucarnettc/8bb279440a0e0ca22537e820541b552c.pdf',
      'https://en.wikipedia.org/wiki/Subaru_EJ_engine',
    ],
    unverified: [
      'boostBar',
    ],
  },
  'b4/impreza-ej201': {
    sources: [
      'https://archive.org/details/forester-2002-2005-fsm',
    ],
    secondary: [
      'https://legacypic.uk/car/specs.php?id=3996',
      'https://en.wikipedia.org/wiki/Subaru_EJ_engine',
    ],
    unverified: [
      'redline',
      'fuel',
      'valvetrain',
    ],
  },
  'b4/subaru-ej253': {
    sources: [
      'https://archive.org/details/subaru_2009-outback',
      'https://archive.org/details/subaru-legacy-outback-2005-factory-service-manual-usdm-bp-bl-g2350be1-v42nbsped_compress',
    ],
    secondary: [
      'https://legacypic.uk/car/specs.php?id=10256',
      'https://en.wikipedia.org/wiki/Subaru_EJ_engine',
    ],
    unverified: [
      'redline',
      'lowCam',
      'ignition',
      'powerHp',
      'powerRpm',
      'fuel',
      'camSwitch',
      'switchRpm',
    ],
  },
  'b4/subaru-fb25': {
    sources: [
      'https://archive.org/details/2014-2018-Subaru-Forester-SJ-Service-Manual',
      'https://archive.org/details/subaru_2018-outback',
    ],
    secondary: [
      'https://legacypic.uk/car/specs.php?id=3055',
    ],
    unverified: [
      'redline',
      'years',
      'powerHp',
      'fuel',
      'rodLength',
      'camPhaser',
    ],
  },
  'b4/gr86-fa24': {
    sources: [
      'https://media.subaru.com/pressrelease/1704/1/2022-subaru-brz-press-kit',
      'https://s3.amazonaws.com/subarumedia.iconicweb.com/mediasite/specs/2025_BRZ_Specs_-_FINAL.pdf',
    ],
    secondary: [
      'https://en.wikipedia.org/wiki/Subaru_FA_engine',
    ],
    unverified: [
      'oilL',
      'powerHp',
    ],
  },
  'b4/beetle-1600': {
    sources: [
      'https://archive.org/details/1973-beetle-type-1-operation-maintenance-manual',
      'https://archive.org/details/manualzilla-id-7344493',
      'https://www.volkswagen-newsroom.com/en/vehicle-data-beetle-kaefer-16001600i-profile-19604',
      'https://archive.org/details/1972-volkswagen-beetle-owners-manual-english',
    ],
    secondary: [
      'https://www.classic-trader.com/ch/automobile/inserat/volkswagen/kaefer/kaefer-1303-ls/1976/457915',
      'https://www.mecatechnic.com/en-GB/b-volkswagen/m-buggy/motorizations',
      'https://en.wikipedia.org/wiki/Volkswagen_air-cooled_engine',
    ],
    unverified: [
      'redline',
      'oilPump',
      'engineCode',
      'torqueNm',
      'blockMaterial',
      'valvesPerCyl',
    ],
  },
  'b4/porsche-718-2-0': {
    sources: [
      'https://newsroom.porsche.com/dam/jcr:86a2a46d-fa29-42ef-8480-5d50a8d9974d/PCNA18_0111_us.pdf',
    ],
    secondary: [
      'https://www.auto-data.net/en/porsche-718-cayman-982-2.0-300hp-37364',
      'https://en.wikipedia.org/wiki/Porsche_718_Boxster_and_Cayman_(982)',
    ],
    unverified: [
      'firingOrder',
      'phaseRange',
      'lowCam',
      'years',
      'blockMaterial',
      'switchRpm',
    ],
  },
  'b4/porsche-718-2-5': {
    sources: [
      'https://newsroom.porsche.com/dam/jcr:86a2a46d-fa29-42ef-8480-5d50a8d9974d/PCNA18_0111_us.pdf',
      'https://motorsport.org.au/wpblob0fe832abcb/wp-content/uploads/docs/default-source/sporting-technical/group-3e/3-18-012-porsche-cayman-s-718.pdf',
    ],
    secondary: [
      'https://en.wikipedia.org/wiki/Porsche_718_Boxster_and_Cayman_(982)',
    ],
    unverified: [
      'firingOrder',
      'phaseRange',
      'lowCam',
      'oilL',
      'years',
      'blockMaterial',
      'switchRpm',
    ],
  },
  'i5': {
    sources: [
      'https://www.audi-mediacenter.com/en/high-performance-redefined-audi-rs-3-sportback-and-rs-3-sedan-14310/the-engine-legendary-five-cylinder-14313',
      'https://static.nhtsa.gov/odi/tsbs/2017/MC-10127901-9999.pdf',
    ],
    secondary: [
      'https://www.auto-data.net/en/audi-rs3-sedan-8y-2.5-tfsi-400hp-quattro-s-tronic-44004',
      'https://cararac.com/spec/audi/rs3/rs-3-sedan-8y/',
    ],
    unverified: [
      'redline',
      'boostBar',
    ],
  },
  'i5/audi-quattro-wr': {
    sources: [],
    secondary: [
      'https://www.automobile-sportive.com/guide/audi/quattro.php',
      'https://en.wikipedia.org/wiki/Audi_Quattro',
    ],
    unverified: [
      'redline',
      'firingOrder',
      'fuelSystem',
      'powerRpm',
      'fuel',
      'blockMaterial',
      'valvesPerCyl',
    ],
  },
  'i5/volvo-850-t5': {
    sources: [
      'https://archive.org/details/manualsbase-id-552167',
    ],
    secondary: [
      'https://www.auto-data.net/en/volvo-850-combi-lw-2.3-t5-225hp-9199',
    ],
    unverified: [
      'years',
    ],
  },
  'i5/ford-focus-rs-mk2': {
    sources: [],
    secondary: [
      'https://www.evo.co.uk/ford/focus-rs/20423/ford-focus-rs-mk2-2009-2011-review-specs-and-buying-guide',
      'https://www.pistonheads.com/news/ph-buying-guide-contents/ford-focus-rs-mk2-buying-guide-powertrain/30078',
      'https://www.carexpert.com.au/ford/focus/2010/rs/powertrain-and-performance',
      'https://en.wikipedia.org/wiki/Volvo_Modular_engine',
    ],
    unverified: [
      'firingOrder',
      'fuel',
    ],
  },
  'i5/mercedes-300d-om617': {
    sources: [
      'https://mercedes-benz-publicarchive.com/marsClassic/en/instance/ko/300-D-Turbodiesel--W-123-D-30-A-1981---1985.xhtml?oid=5103',
    ],
    secondary: [
      'https://www.encycarpedia.com/mercedes/82-300-d-turbodiesel-w123-usa-saloon',
      'https://archive.org/details/larry-warren-john-h-haynes-mercedes-benz-diesel-123-series-1976-thru-1985-4-and-',
      'https://en.wikipedia.org/wiki/Mercedes-Benz_OM617_engine',
    ],
    unverified: [
      'redline',
      'boostBar',
    ],
  },
  'i6': {
    sources: [],
    secondary: [
      'https://en.wikipedia.org/wiki/Toyota_JZ_engine',
      'https://8020automotive.com/toyota-2jz-gte-engine-complete-guide/',
    ],
    unverified: [
      'firingOrder',
      'torqueNm',
      'torqueRpm',
      'fuel',
      'boostBar',
    ],
  },
  'i6/bmw-m3-e46-s54': {
    sources: [
      'https://archive.org/download/BMWTechnicalTrainingDocuments/ST055%20Engine%20Electronics%20(Archive%201)/8%20MS%20S54.pdf',
      'https://archive.org/download/BMWTechnicalTrainingDocuments/ST505%20E60%20M5%20Complete%20Vehicle/03_M%20Engines.pdf',
    ],
    secondary: [
      'https://en.wikipedia.org/wiki/BMW_S54',
    ],
    unverified: [
      'sump',
      'fuel',
      'charger',
    ],
  },
  'i6/skyline-gtr-rb26dett': {
    sources: [
      'https://archive.org/details/nissan-skyline-r-32-gt-r-workshop-manual',
    ],
    secondary: [
      'https://www.goo-net-exchange.com/catalog/NISSAN__SKYLINE/1505321',
      'https://en.wikipedia.org/wiki/Nissan_RB_engine',
    ],
    unverified: [
      'redline',
      'exhaust',
      'fuel',
    ],
  },
  'i6/mercedes-m256': {
    sources: [
      'https://www.mercedes-benz.ca/en/vehicles/model/cls/coupe/cls450c4',
    ],
    secondary: [
      'https://en.wikipedia.org/wiki/Mercedes-Benz_M256_engine',
    ],
    unverified: [
      'redline',
      'firingOrder',
      'fuel',
      'boostBar',
    ],
  },
  'i6/toyota-supra-b58': {
    sources: [
      'https://archive.org/download/BMWTechnicalTrainingDocuments/ST1505%20B58%20Engine/B58%20Engine.pdf',
      'https://www.toyota.com/content/dam/toyota/brochures/pdf/2020/gr-supra_ebrochure.pdf',
      'https://media.toyota.co.uk/wp-content/uploads/sites/5/2021/03/1614278021210223MGRSupraFullRelease.pdf',
    ],
    secondary: [
      'https://en.wikipedia.org/wiki/BMW_B58',
    ],
    unverified: [
      'firingOrder',
      'phaseRange',
      'years',
      'fuel',
      'boostBar',
    ],
  },
  'i6d': {
    sources: [
      'https://archive.org/details/a-19-cummins-shop-manual-b-series-certification-levels',
      'https://archive.org/download/manualsonline-id-0c16ad41-3a2f-42eb-a45e-0cf95e9bc164/0c16ad41-3a2f-42eb-a45e-0cf95e9bc164.pdf',
    ],
    secondary: [
      'https://en.wikipedia.org/wiki/Cummins_B_Series_engine',
      'https://mopar1973man.com/cummins/articles.html/12-valve-2nd-generation/31_engine/12v-engine-specs-r375',
    ],
    unverified: [
      'redline',
      'glowPlugs',
      'blockMaterial',
      'boostBar',
    ],
  },
  'i6d/bmw-530d-b57': {
    sources: [],
    secondary: [
      'https://en.wikipedia.org/wiki/BMW_B57',
    ],
    unverified: [
      'redline',
      'firingOrder',
      'boostBar',
      'flywheelKg',
    ],
  },
  'i6d/bmw-m550d-b57s': {
    sources: [],
    secondary: [
      'https://en.wikipedia.org/wiki/BMW_B57',
    ],
    unverified: [
      'redline',
      'firingOrder',
      'engineCode',
      'boostBar',
      'flywheelKg',
    ],
  },
  'i6d/mercedes-s400d-om656': {
    sources: [],
    secondary: [
      'https://en.wikipedia.org/wiki/Mercedes-Benz_OM656_engine',
      'https://de.wikipedia.org/wiki/Mercedes-Benz_OM_656',
    ],
    unverified: [
      'redline',
      'firingOrder',
      'boostBar',
      'flywheelKg',
    ],
  },
  'i6d/mercedes-actros-om471': {
    sources: [],
    secondary: [
      'https://www.eurotransport.de/fahrzeuge/lkw/mercedes-om-471-2-generation-die-naechste-generation/',
      'https://manualmachine.com/mercedesbenz/om471/4538044-service-manual',
    ],
    unverified: [
      'redline',
      'firingOrder',
      'oilL',
      'years',
      'torqueRpm',
      'valvesPerCyl',
      'boostBar',
    ],
  },
  'i6d/toyota-1hd-fte': {
    sources: [
      'https://lc100e.github.io/pdf/ncf/ncf147e/m_eg_0109.pdf',
      'https://lc100e.github.io/pdf/ncf/ncf229e/m_06_0182.pdf',
    ],
    secondary: [
      'https://en.wikipedia.org/wiki/Toyota_HD_engine',
    ],
    unverified: [
      'years',
      'blockMaterial',
      'boostBar',
      'flywheelKg',
    ],
  },
  'v6-60': {
    sources: [
      'https://archive.org/details/350z-2004.5-full-shop-manual',
    ],
    secondary: [
      'https://www.encycarpedia.com/nissan/03-350z-coupe',
      'https://en.wikipedia.org/wiki/Nissan_VQ_engine',
      'https://www.pakwheels.com/forums/misc-items/4165-specifications-nissan-350z-rx8',
    ],
    unverified: [
      'phaseRange',
      'oilL',
      'powerHp',
      'charger',
      'veeAngle',
    ],
  },
  'v6-60/alfa-147-gta-busso-32': {
    sources: [],
    secondary: [
      'https://alfacentro.com/features/147gta/index.html',
      'https://autodata1.com/en/car/alfa-romeo/147/147-gta-32-v6-250-hp',
      'https://en.wikipedia.org/wiki/Alfa_Romeo_V6_engine',
    ],
    unverified: [
      'redline',
      'firingOrder',
      'fuel',
    ],
  },
  'v6-60/camry-2gr-fe': {
    sources: [
      'https://archive.org/details/toyota_2012-camry',
    ],
    secondary: [
      'https://www.rerev.com/firing-orders/toyota/3-5l/',
      'https://www.autohints.com/toyota-2gr-fe-35l-268hp-v-engine-6-cylinder-engine-8271',
      'https://en.wikipedia.org/wiki/Toyota_GR_engine',
      'https://www.drifted.com/2gr-fe/',
    ],
    unverified: [
      'redline',
      'phaseRange',
      'years',
    ],
  },
  'v6-60/nissan-gtr-vr38dett': {
    sources: [
      'https://archive.org/details/nissan_2017-gtr',
      'https://usa.nissannews.com/releases/2023-nissan-gt-r-press-kit',
      'https://archive.org/details/manualsbase-id-551868',
    ],
    secondary: [
      'https://en.wikipedia.org/wiki/Nissan_VR_engine',
    ],
    unverified: [
      'phaseRange',
      'sump',
      'years',
      'boostBar',
    ],
  },
  'v6-60/nissan-370z-vq37vhr': {
    sources: [
      'https://usa.nissannews.com/en-US/releases/us-2017-nissan-370z-coupe-press-kit',
      'https://archive.org/details/nissan_2011-370z',
    ],
    secondary: [
      'https://www.rerev.com/firing-orders/nissan/3-7l/',
      'https://en.wikipedia.org/wiki/Nissan_VQ_engine',
    ],
    unverified: [
      'phaseRange',
      'camPhaser',
    ],
  },
  'v6-90': {
    sources: [
      'https://archive.org/details/1975-buick-apollo-and-skylark-owners-manual',
      'https://www.teambuick.com/reference/library/75_chassis/files/6-a.pdf',
    ],
    secondary: [
      'https://jeepster-commando.com/?p=317',
      'https://en.wikipedia.org/wiki/Buick_V6_engine',
    ],
    unverified: [
      'redline',
      'powerRpm',
      'torqueNm',
      'torqueRpm',
      'blockMaterial',
      'charger',
    ],
  },
  'v6-90/buick-special-198': {
    sources: [
      'https://over-drive-magazine.com/wp-content/uploads/2025/12/1963-BUICK-Special-Skylark-AMA-1-35.pdf',
      'https://www.teambuick.com/reference/library/62_chassis_s/files/3-a.pdf',
      'https://www.teambuick.com/reference/library/62_chassis_s/files/2-a.pdf',
    ],
    secondary: [
      'https://motor-car.net/buick/item/26756-skylark-series-4300',
      'https://teambuick.com/reference/225_v6_engine_specs.php',
      'https://en.wikipedia.org/wiki/Buick_V6_engine',
    ],
    unverified: [
      'redline',
      'firingOrder',
      'firingIntervals',
    ],
  },
  'v6-90/jeep-cj5-dauntless-225': {
    sources: [],
    secondary: [
      'https://teambuick.com/reference/225_v6_engine_specs.php',
      'https://en.wikipedia.org/wiki/Buick_V6_engine',
    ],
    unverified: [
      'redline',
      'firingOrder',
      'firingIntervals',
      'fuelSystem',
      'powerRpm',
      'torqueNm',
      'fuel',
    ],
  },
  'v6-90/maserati-merak-c114': {
    sources: [
      'https://arb.ca.gov/msprog/onroad/cert/pcldtmdv/1980/maserati_pc_a0780008_3d0_ta0.pdf',
      'https://historicdb.fia.com/sites/default/files/car_attachment/1600876801/homologation_form_number_639_group_4.pdf',
    ],
    secondary: [
      'https://it.motor1.com/news/582425/motori-v6-maserati-merak/',
      'https://supercarnostalgia.com/blog/maserati-merak',
      'https://en.wikipedia.org/wiki/Maserati_Merak',
    ],
    unverified: [
      'firingOrder',
      'firingIntervals',
      'fuel',
      'blockMaterial',
    ],
  },
  'v6-90/delorean-dmc12-prv': {
    sources: [
      'https://archive.org/details/DeLoreanMaintenanceManuals',
    ],
    secondary: [
      'https://en.wikipedia.org/wiki/DeLorean_DMC-12',
      'https://en.wikipedia.org/wiki/PRV_engine',
    ],
    unverified: [
      'redline',
      'firingOrder',
      'firingIntervals',
    ],
  },
  'v6-90/audi-30-tdi-ea897': {
    sources: [
      'https://www.vag-technique.fr/ext_files/ssp/vw/SSP_479_Audi_3.0_L_V6_TDI_engine_seconde_g%C3%A9n%C3%A9ration_EN.pdf',
      'https://newsroom.porsche.com/es/ppdb/2016/05/porsche-muestra-en-chile-la-eficiencia-premium-del-macan-s-diesel.html',
    ],
    secondary: [
      'https://www.auto-motor-und-sport.de/test/porsche-macan-s-diesel/technische-daten/',
      'https://www.auto-data.net/en/audi-q5-i-8r-facelift-2012-3.0-tdi-v6-clean-diesel-258hp-quattro-s-tronic-19169',
    ],
    unverified: [
      'redline',
      'idle',
      'oilPump',
      'years',
      'engineCode',
      'valvesPerCyl',
      'boostBar',
      'flywheelKg',
    ],
  },
  'vr6': {
    sources: [],
    secondary: [
      'https://www.auto-data.net/en/volkswagen-golf-iv-r32-3.2-vr6-24v-240hp-8686',
      'https://en.wikipedia.org/wiki/List_of_discontinued_Volkswagen_Group_petrol_engines',
    ],
    unverified: [
      'redline',
      'firingOrder',
      'fuel',
      'blockMaterial',
      'valvesPerCyl',
    ],
  },
  'vr6/passat-vr6-2-8': {
    sources: [
      'https://archive.org/details/manualzilla-id-6317502',
    ],
    secondary: [
      'https://www.auto-data.net/en/volkswagen-passat-b3-2.8-vr6-174hp-8972',
      'https://www.ultimatespecs.com/car-specs/Volkswagen/2942/Volkswagen-Passat-B3-VR6.html',
      'https://en.wikipedia.org/wiki/VR6_engine',
    ],
    unverified: [
      'redline',
      'ignition',
      'years',
      'blockMaterial',
      'valvetrain',
    ],
  },
  'vr6/audi-tt-3-2': {
    sources: [
      'https://billswebspace.com/TT32.pdf',
      'https://www.adac.de/rund-ums-fahrzeug/autokatalog/marken-modelle/audi/tt/8n/997482',
    ],
    secondary: [
      'https://www.auto-data.net/en/audi-tt-coupe-8n-facelift-2000-3.2i-v6-24v-250hp-quattro-4891',
    ],
    unverified: [
      'redline',
      'years',
      'fuel',
    ],
  },
  'vr6/porsche-cayenne-3-2': {
    sources: [],
    secondary: [
      'https://www.autobild.de/artikel/porsche-cayenne-42769.html',
      'https://www.wikipedia.org/wiki/Porsche_Cayenne',
      'https://en.wikipedia.org/wiki/List_of_discontinued_Volkswagen_Group_petrol_engines',
    ],
    unverified: [
      'redline',
      'fuel',
      'blockMaterial',
    ],
  },
  'vr6/passat-r36': {
    sources: [
      'https://www.vag-technique.fr/ext_files/ssp/vw/SSP_360_Le_moteur_FSI_de_3,2l_et_3,6_l.pdf',
    ],
    secondary: [
      'https://www.parkers.co.uk/volkswagen/passat/r36-2008/engine-36-v6-petrol/specs/',
      'https://www.autodata1.com/en/car/volkswagen/passat/passat-variant-b6-r36-36-v6-fsi-300-hp-4motion',
    ],
    unverified: [
      'redline',
      'phaseRange',
    ],
  },
  'b6': {
    sources: [
      'https://newsroom.porsche.com/christophorus/en/2017/381/technique-porsche-gt3-991-motor.html',
      'https://newsroom.porsche.com/en/press-kits/718-spyder-cayman-gt4/motor-und-performance.html',
    ],
    secondary: [
      'https://www.carfolio.com/porsche-911-gt3-512270',
    ],
    unverified: [
      'firingOrder',
      'phaseRange',
      'oilCooler',
      'pistonJets',
      'fuel',
    ],
  },
  'b6/porsche-992-carrera-3-0': {
    sources: [
      'https://newsroom.porsche.com/dam/jcr:f50e6bb0-6e82-4062-b167-532afdf23ac9/992%20911%20Carrera%20T%20Technical%20Specifications.pdf',
      'https://newsroom.porsche.com/en/2019/technology/porsche-911-carrera-type-992-powertrain-boxer-engine-16978.html',
      { title: 'Porsche 911 (992) press kit, January 2019', publisher: 'Porsche', year: 2019 },
    ],
    secondary: [
      'https://www.auto-data.net/en/porsche-911-992-carrera-t-3.0-385hp-pdk-46703',
    ],
    unverified: [
      'phaseRange',
      'lowCam',
      'oilL',
      'years',
      'fuel',
      'switchRpm',
    ],
  },
  'b6/porsche-718-gt4-4-0': {
    sources: [
      'https://newsroom.porsche.com/dam/jcr:9d46f6de-fbb6-42d8-b474-7295ec4e7e96/PAG_718_Cayman_GT4_EN.pdf',
      'https://newsroom.porsche.com/en/press-kits/718-spyder-cayman-gt4/motor-und-performance.html',
    ],
    secondary: [
      'https://www.auto-data.net/en/porsche-718-cayman-982-gt4-4.0-420hp-41345',
    ],
    unverified: [
      'exhaust',
      'phaseRange',
      'years',
      'blockMaterial',
    ],
  },
  'b6/porsche-718-gt4-4-0-pdk': {
    sources: [
      'https://newsroom.porsche.com/dam/jcr:1db20d79-c699-4911-831e-d9045d25157c/PAG_718_Spyder_PDK_EN.pdf',
      'https://newsroom.porsche.com/en/press-kits/718-spyder-cayman-gt4/motor-und-performance.html',
    ],
    secondary: [
      'https://docs.lnengineering.com/article/31-porsche-engine-oil-capacities-and-specifications',
    ],
    unverified: [
      'exhaust',
      'phaseRange',
      'oilL',
      'years',
      'blockMaterial',
    ],
  },
  'b6/porsche-cayman-981-3-4': {
    sources: [
      'https://newsroom.porsche.com/dam/jcr:0036dadf-873b-46b8-86b2-841009f188af/2014_Cayman_Technical_Specifications.pdf.PDF',
    ],
    secondary: [
      'https://www.auto-data.net/en/porsche-cayman-981c-s-3.4-325hp-21384',
    ],
    unverified: [
      'firingOrder',
      'phaseRange',
      'lowCam',
      'idle',
      'rodLength',
      'switchRpm',
    ],
  },
  'b6/subaru-ez30-30r': {
    sources: [
      'https://archive.org/details/subaru_2009-outback',
    ],
    secondary: [
      'https://www.manualsdir.com/manuals/746553/subaru-2006-legacy.html?page=392',
      'https://en.wikipedia.org/wiki/Subaru_EZ_engine',
    ],
    unverified: [
      'redline',
      'exhaust',
      'phaseRange',
      'valvesPerCyl',
      'directInjection',
      'camSwitch',
    ],
  },
  'b6/porsche-993-carrera': {
    sources: [
      'https://newsroom.porsche.com/pdf/5a1c234f-a9e3-4e2d-aa1b-a769ce294318',
      'https://historicdb.fia.com/sites/default/files/car_attachment/1601073601/homologation_form_number_4_group_gt2.pdf',
    ],
    secondary: [
      'https://www.carfolio.com/porsche-911-carrera-5632',
      'https://www.auto-data.net/en/porsche-911-993-carrera-3.6-272hp-6607',
    ],
    unverified: [
      'redline',
      'ignition',
      'sparkPlugs',
      'years',
      'fuel',
      'directInjection',
    ],
  },
  'i8': {
    sources: [],
    secondary: [
      'https://carbaze.com/car-15498/duesenberg-j',
      'https://ww.autozine.org/Archive/Duesenberg/classic/SJ.html',
    ],
    unverified: [
      'redline',
      'firingOrder',
      'sump',
      'fuelSystem',
      'fuel',
      'compression',
      'blockMaterial',
      'bore',
      'stroke',
    ],
  },
  'i8/bugatti-type-35': {
    sources: [],
    secondary: [
      'https://www.bugatti-trust.co.uk/?p=225',
      'https://www.ultimatespecs.com/car-specs/Bugatti/27194/Bugatti-Type-35-.html',
      'https://thoroughbred-cars.com/cars/france/bugatti/Bugatti%20type%2035.htm',
      'https://en.wikipedia.org/wiki/Bugatti_Type_35',
    ],
    unverified: [
      'years',
      'powerRpm',
      'torqueNm',
      'torqueRpm',
      'fuel',
      'compression',
      'flywheelKg',
    ],
  },
  'i8/packard-one-sixty': {
    sources: [],
    secondary: [
      'https://www.goodingco.com/lot/1941-packard-model-1905-super-8-160-limousine',
      'https://metroparts.com/Classic-Car-Guides-Ratings-Features/Packard/1941-Packard-Super-8-One-Sixty-Catalog',
    ],
    unverified: [
      'redline',
      'firingOrder',
      'fuelSystem',
      'years',
      'powerRpm',
      'torqueNm',
      'torqueRpm',
      'fuel',
      'blockMaterial',
      'valvetrain',
      'valvesPerCyl',
      'bore',
      'stroke',
    ],
  },
  'i8/mercedes-w196': {
    sources: [],
    secondary: [
      'https://www.ultimatecarpage.com/spec/362/Mercedes-Benz-W196.html',
      'https://en.wikipedia.org/wiki/Mercedes-Benz_M196_engine',
    ],
    unverified: [
      'firingOrder',
      'sump',
      'ignition',
      'sparkPlugs',
      'fuel',
      'blockMaterial',
      'flywheelKg',
    ],
  },
  'i8/alfa-romeo-8c-2300': {
    sources: [],
    secondary: [
      'https://www.ultimatecarpage.com/spec/3/Alfa-Romeo-8C-2300-Touring-Spider.html',
      'https://en.wikipedia.org/wiki/Alfa_Romeo_8C',
    ],
    unverified: [
      'redline',
      'firingOrder',
      'sump',
      'fuelSystem',
      'powerHp',
      'torqueNm',
      'torqueRpm',
      'fuel',
      'blockMaterial',
      'flywheelKg',
    ],
  },
  'v8-cross': {
    sources: [
      'https://archive.org/details/chevrolet_2008-corvette',
    ],
    secondary: [
      'https://rerev.com/firing-orders/chevrolet/6-2l-ls3/',
      'https://en.wikipedia.org/wiki/GM_LS-based_small-block_engine',
    ],
    unverified: [],
  },
  'v8-cross/camaro-ss-lt1': {
    sources: [
      'https://www.adac.de/rund-ums-fahrzeug/autokatalog/marken-modelle/chevrolet/camaro/6generation/257906/',
    ],
    secondary: [
      'https://www.encycarpedia.com/us/chevrolet/16-camaro-ss-coupe',
      'https://carscounsel.com/gen-v-lt1-firing-order/',
      'https://en.wikipedia.org/wiki/General_Motors_small-block_engine',
    ],
    unverified: [
      'redline',
      'phaseRange',
      'deactivation',
      'oilL',
      'fuel',
    ],
  },
  'v8-cross/mustang-gt-coyote-50': {
    sources: [
      'https://archive.org/details/ford_2018-mustang',
    ],
    secondary: [
      'https://www.f150hub.com/specs/ford-5.0.html',
      'https://en.wikipedia.org/wiki/Ford_Modular_engine',
    ],
    unverified: [
      'redline',
      'phaseRange',
      'fuelSystem',
      'directInjection',
    ],
  },
  'v8-cross/challenger-srt-392': {
    sources: [
      'https://archive.org/details/manualzilla-id-7402356',
      'https://s3.amazonaws.com/chryslermedia.iconicweb.com/mediasite/specs/2013_SRT_DodgeChallenger_SP.pdf',
    ],
    secondary: [
      'https://highhorseperformance.com/hemi-engine-specs',
      'https://rerev.com/firing-orders/dodge/6-4l/',
      'https://en.wikipedia.org/wiki/Chrysler_Hemi_engine',
      'https://8020automotive.com/6-4-hemi-ultimate-engine-guide/',
    ],
    unverified: [
      'phaseRange',
      'deactivation',
      'sparkPlugs',
      'powerRpm',
      'rodLength',
      'camPhaser',
    ],
  },
  'v8-cross/amg-c63s-m177': {
    sources: [],
    secondary: [
      'https://mercedesblog.com/m177-evo-engine-racing-engine-in-the-mercedes-s-class-w223-facelift/',
      'https://goauto.com.au/future-models/mercedes-benz/c-class/c63-amg/mercedes-reveals-amg-v8-tech-specs/2014-07-28/7658.html',
      'https://www.autohints.com/mercedes-benz-m-177980-4l-510hp-v-engine-8-cylinder-engine-9206',
      'https://www.encycarpedia.com/mercedes/18-amg-c-63-s-saloon',
      'https://en.wikipedia.org/wiki/Mercedes-Benz_M176/M177/M178_engine',
    ],
    unverified: [
      'phaseRange',
      'fuel',
      'boostBar',
    ],
  },
  'v8-cross/bmw-m5-f90-s63': {
    sources: [
      'https://archive.org/download/BMWTechnicalTrainingDocuments/ST501%20New%20Engine%20Technology/03_BMW%20Engines%20Introduction.pdf',
      'https://archive.org/download/BMWTechnicalTrainingDocuments/ST055%20Engine%20Electronics/06_VANOS.pdf',
    ],
    secondary: [
      'https://bmwblog.com/?p=287639',
      'https://www.ultimatespecs.com/car-specs/BMW/192702/BMW-F90-5-Series-Sedan-M5-Competition-xDrive.html',
      'https://en.wikipedia.org/wiki/BMW_S63',
    ],
    unverified: [
      'redline',
      'phaseRange',
      'fuel',
      'boostBar',
      'directInjection',
      'camPhaser',
    ],
  },
  'v8-flat': {
    sources: [],
    secondary: [
      'https://www.pistonheads.com/news/ph-eurocars/ferrari-458-italia-the-f430-replacement-revealed/20343',
      'https://teamspeed.com/forums/458-430-360/26740-s-official-ferrari-press-release-458-italia.html?nojs=1',
      'https://en.wikipedia.com/wiki/Ferrari_F136_engine',
    ],
    unverified: [
      'firingOrder',
      'pistonJets',
      'fuel',
    ],
  },
  'v8-flat/ferrari-488-gtb-f154': {
    sources: [
      'https://www.ferrari.com/en-EN/auto/488-gtb',
    ],
    secondary: [
      'https://www.encycarpedia.com/us/ferrari/15-488-gtb-coupe',
      'https://www.carsales.com.au/research/ferrari/488-gtb/2015/no-badge',
    ],
    unverified: [
      'redline',
      'firingOrder',
      'phaseRange',
      'fuel',
      'boostBar',
    ],
  },
  'v8-flat/mclaren-720s-m840t': {
    sources: [
      'https://archive.org/details/mc-laren-int-720-s-2020',
    ],
    secondary: [
      'https://en.wikipedia.org/wiki/McLaren_M840T_engine',
    ],
    unverified: [
      'firingOrder',
      'fuel',
      'compression',
      'blockMaterial',
      'directInjection',
    ],
  },
  'v8-flat/mustang-gt350-voodoo-52': {
    sources: [],
    secondary: [
      'https://paultan.org/2015/06/04/ford-mustang-shelby-gt350-gt350r-526-hp-582-nm',
      'https://rerev.com/firing-orders/ford/5-2l/',
      'https://8020automotive.com/ultimate-ford-5-2-voodoo-engine-guide/',
    ],
    unverified: [
      'sump',
      'fuel',
      'directInjection',
    ],
  },
  'v8-flat/corvette-z06-c8-lt6': {
    sources: [
      'https://news.gm.com/home.detail.html/Pages/news/us/en/2021/oct/1026-corvette-z06.html',
    ],
    secondary: [
      'https://www.thedrive.com/news/42901/2023-corvette-z06s-lt6-v8-everything-you-ever-wanted-to-know',
      'https://engineprofessional.com/?p=1698',
      'https://www.corvsport.com/2023-corvette-z06-specifications/',
    ],
    unverified: [
      'firingOrder',
      'phaseRange',
      'fuel',
    ],
  },
  'v10': {
    sources: [
      'https://media.lexus.ca/en/releases/2009/lexus-debuts-lfa.html',
    ],
    secondary: [
      'https://www.motor1.com/news/746564/lexus-lfa-engine-sound-three-hour-video/',
      'https://en.wikipedia.org/wiki/Toyota_LR_engine',
    ],
    unverified: [
      'firingOrder',
      'phaseRange',
      'fuel',
    ],
  },
  'v10/audi-r8-52-fsi': {
    sources: [
      'https://www.audi.com/en/the-sheer-joy-of-driving-redefined-audi-r8-v10-performance-rwd-until-2024-14405/the-engine-legendary-ten-cylinder-on-the-road-and-the-racetrack-14408',
      'https://web.archive.org/web/2020id_/https://www.audi-mediacenter.com/en/the-audi-r8-5-dot-2-fsi-quattro-2559/engine-2602',
      'https://www.vaglinks.com/Docs/SSP/VWUSA.COM_SSP_923603_5.2lL_V10_FSI_Engine.pdf',
    ],
    secondary: [
      'https://newatlas.com/audi-to-unleash-525-hp-196-mph-r8-v10-supercar/10546',
      'https://www.evo.co.uk/features/206394/the-anatomy-of-a-v10-audilamborghinis-final-naturally-aspirated-engine',
      'https://en.wikipedia.org/wiki/Audi_R8_(Type_42)',
    ],
    unverified: [
      'phaseRange',
      'fuel',
    ],
  },
  'v10/huracan-lp610-4': {
    sources: [
      'https://preview.thenewsmarket.com/Previews/lamb/DocumentAssets/321603.pdf',
    ],
    secondary: [
      'https://cararac.com/spec/lamborghini/huracan/coupe-2014/',
      'https://en.wikipedia.org/wiki/Lamborghini_V10',
    ],
    unverified: [
      'redline',
      'firingOrder',
      'phaseRange',
      'deactivation',
      'fuel',
    ],
  },
  'v10/bmw-m5-e60-s85': {
    sources: [
      'https://archive.org/download/BMWTechnicalTrainingDocuments/ST505%20E60%20M5%20Complete%20Vehicle/03_M%20Engines.pdf',
    ],
    secondary: [
      'https://www.bmwblog.com/2020/08/23/bmw-s85-v10-engine',
    ],
    unverified: [
      'phaseRange',
      'sump',
      'fuel',
    ],
  },
  'v10/dodge-viper-84': {
    sources: [
      'https://archive.org/details/dodge_2016-viper',
    ],
    secondary: [
      'https://www.rerev.com/firing-orders/dodge/8-4l/',
      'https://en.wikipedia.org/wiki/Viper_engine',
    ],
    unverified: [
      'redline',
      'firingOrder',
      'firingIntervals',
      'engineCode',
    ],
  },
  'v10/gallardo-50-even-fire': {
    sources: [],
    secondary: [
      'https://www.evo.co.uk/features/206394/the-anatomy-of-a-v10-audilamborghinis-final-naturally-aspirated-engine',
      'https://en.wikipedia.org/wiki/Lamborghini_V10',
      'https://en.wikipedia.org/wiki/Lamborghini_Gallardo',
      'https://en.wikipedia.org/wiki/List_of_discontinued_Volkswagen_Group_petrol_engines',
    ],
    unverified: [
      'redline',
      'firingOrder',
      'phaseRange',
      'fuel',
    ],
  },
  'v12': {
    sources: [],
    secondary: [
      'https://en.wikipedia.org/wiki/McLaren_F1',
    ],
    unverified: [
      'firingOrder',
      'fuel',
    ],
  },
  'v12/ferrari-812-superfast-f140': {
    sources: [
      'https://www.ferrari.com/en-EN/auto/812-superfast',
    ],
    secondary: [
      'https://www.enginelabs.com/news/12-pack-o-pistons-inside-ferrari-new-6-5-liter-v12-engine/',
      'https://cararac.com/spec/ferrari/812-superfast/',
      'https://en.wikipedia.org/wiki/Ferrari_F140_engine',
    ],
    unverified: [
      'firingOrder',
      'firingIntervals',
      'sump',
    ],
  },
  'v12/aventador-lp700-4-l539': {
    sources: [],
    secondary: [
      'https://www.encycarpedia.com/us/lamborghini/11-aventador-lp700-4-coupe',
      'https://cararac.com/spec/lamborghini/aventador/coupe-2011/',
      'https://en.wikipedia.org/wiki/Lamborghini_V12',
    ],
    unverified: [
      'redline',
      'fuel',
    ],
  },
  'v12/aston-db11-ae31': {
    sources: [
      'https://static.nhtsa.gov/odi/tsbs/2022/MC-10216826-0001.pdf',
    ],
    secondary: [
      'https://www.autocar.co.uk/node/76716',
      'https://en.wikipedia.org/wiki/Aston_Martin_DB11',
    ],
    unverified: [
      'redline',
      'years',
      'fuel',
      'boostBar',
    ],
  },
  'v12/mercedes-s600-m275': {
    sources: [
      'https://mercedes-benz-publicarchive.com/marsClassic/en/instance/ko/S-600-long-wheelbase-2005---2009.xhtml?oid=191730165',
      'https://archive.org/details/mercedes_2008-sclass',
    ],
    secondary: [
      'https://www.encycarpedia.com/us/mercedes/12-s-600-lwb-sedan',
      'https://motor-car.net/mercedes-engines/item/13778-mercedes-m137-v12-engine',
      'https://en.wikipedia.org/wiki/Mercedes-Benz_M275_engine',
    ],
    unverified: [],
  },
  'f12': {
    sources: [],
    secondary: [
      'https://en.wikipedia.org/wiki/Ferrari_Testarossa',
      'https://en.wikipedia.org/wiki/Ferrari_flat-12_engine',
    ],
    unverified: [
      'redline',
      'firingOrder',
      'fuel',
    ],
  },
  'f12/ferrari-512bb': {
    sources: [
      'https://www.ferrari.com/en-EN/auto/512-bb',
    ],
    secondary: [
      'https://en.wikipedia.org/wiki/Ferrari_Berlinetta_Boxer',
    ],
    unverified: [
      'firingOrder',
      'engineCode',
      'fuel',
    ],
  },
  'f12/ferrari-f512m': {
    sources: [
      'https://www.ferrari.com/en-EN/auto/f512-m',
    ],
    secondary: [
      'https://en.wikipedia.org/wiki/Ferrari_Testarossa',
      'https://en.wikipedia.org/wiki/Ferrari_flat-12_engine',
    ],
    unverified: [
      'firingOrder',
      'fuel',
      'blockMaterial',
    ],
  },
  'f12/ferrari-312t': {
    sources: [
      'https://www.ferrari.com/en-EN/formula1/312-t2',
    ],
    secondary: [
      'https://en.wikipedia.org/wiki/Ferrari_312T',
      'https://www.f1technical.net/f1db/cars/335/ferrari-312t',
    ],
    unverified: [
      'redline',
      'firingOrder',
      'fuel',
      'blockMaterial',
    ],
  },
  'f12/porsche-917-912': {
    sources: [
      'https://historicdb.fia.com/sites/default/files/car_attachment/1601078401/homologation_form_number_250_group_4.pdf',
    ],
    secondary: [
      'https://auto-data.net/en/porsche-917-4.5-v12-520hp-43512',
      'https://en.wikipedia.org/wiki/Porsche_917',
      'https://en.wikipedia.org/wiki/Porsche_flat-twelve_engine',
    ],
    unverified: [
      'firingOrder',
      'fuel',
    ],
  },
  'f12/alfa-115-12': {
    sources: [],
    secondary: [
      'https://www.f1technical.net/forum/viewtopic.php?p=832384',
    ],
    unverified: [
      'redline',
      'firingOrder',
      'sump',
      'fuelSystem',
      'years',
      'torqueNm',
      'torqueRpm',
      'fuel',
      'blockMaterial',
    ],
  },
  'w12': {
    sources: [],
    secondary: [
      'https://www.ultimatecarpage.com/spec/1365/Bentley-Continental-GT.html',
      'https://en.wikipedia.org/wiki/Volkswagen_Group_W-12_engine',
    ],
    unverified: [
      'redline',
      'firingOrder',
      'fuel',
      'boostBar',
    ],
  },
  'w12/a8-phaeton-6-0-420': {
    sources: [
      'https://www.thedrive.com/uploads/2023/08/02/SSP_248.pdf',
    ],
    secondary: [
      'https://www.auto-data.net/en/volkswagen-phaeton-6.0-w12-48v-420hp-9156',
      'https://en.wikipedia.org/wiki/Volkswagen_Group_W-12_engine',
    ],
    unverified: [
      'redline',
      'oilL',
      'years',
    ],
  },
  'w12/a8-phaeton-6-0-450': {
    sources: [],
    secondary: [
      'https://www.auto-data.net/en/volkswagen-phaeton-6.0-w12-48v-450hp-tiptronic-4motion-9157',
      'https://en.wikipedia.org/wiki/Volkswagen_Group_W-12_engine',
    ],
    unverified: [
      'redline',
      'oilL',
      'years',
    ],
  },
  'w12/touareg-6-0': {
    sources: [],
    secondary: [
      'https://www.auto-data.net/en/volkswagen-touareg-i-7l-facelift-2006-6.0-w12-450hp-4motion-tiptronic-16706',
      'https://www.km77.com/coches/volkswagen/touareg/2003/estandar/sport/touareg-w12-60-450-cv-sport-tiptronic/datos',
      'https://en.wikipedia.org/wiki/Volkswagen_Group_W-12_engine',
    ],
    unverified: [
      'redline',
    ],
  },
  'w12/continental-supersports': {
    sources: [
      'https://www.bentleymedia.com/en/heritage-collection/2017-continental-supersports-da17uwr',
      'https://www.bentleymedia.com/en/newsitem/734',
    ],
    secondary: [
      'https://en.wikipedia.org/wiki/Volkswagen_Group_W-12_engine',
    ],
    unverified: [
      'redline',
      'fuel',
      'boostBar',
    ],
  },
  'w16': {
    sources: [
      'https://newsroom.bugatti.com/api/en/press-releases/pdf/bugatti-w16-engine-the-last-of-its-kind',
      'https://xr793.com/wp-content/uploads/2021/01/2008-Bugatti-Veyron-16.4.pdf',
    ],
    secondary: [
      'https://bugattirevue.com/revue16/16-4.htm',
    ],
    unverified: [
      'redline',
      'firingOrder',
      'sump',
      'oilL',
      'boostBar',
    ],
  },
  'w16/veyron-super-sport': {
    sources: [
      'https://newsroom.bugatti.com/api/en/press-releases/pdf/bugatti-w16-engine-the-last-of-its-kind',
      'https://newsroom.bugatti.com/press-releases/bugatti-presents-veyron-16-4-super-sport-to-public',
    ],
    secondary: [
      'https://en.wikipedia.org/wiki/Bugatti_W16_engine',
      'https://en.wikipedia.org/wiki/Bugatti_Veyron',
    ],
    unverified: [
      'redline',
      'firingOrder',
      'oilL',
      'years',
      'fuel',
      'blockMaterial',
      'boostBar',
      'directInjection',
    ],
  },
  'w16/chiron': {
    sources: [
      'https://newsroom.bugatti.com/api/en/press-releases/pdf/bugatti-w16-engine-the-last-of-its-kind',
      'https://bugattirevue.com/revue56/chiron-specs-uk.pdf',
    ],
    secondary: [],
    unverified: [
      'redline',
      'firingOrder',
      'sump',
      'oilL',
      'years',
      'blockMaterial',
      'boostBar',
      'directInjection',
    ],
  },
  'w16/chiron-super-sport': {
    sources: [
      'https://newsroom.bugatti.com/api/en/press-releases/pdf/bugatti-w16-engine-the-last-of-its-kind',
      'https://s3.observador.pt/wp-content/uploads/2022/10/29090955/b81d3ab3-038e-46b5-be62-5091ce858468.pdf',
      'https://newsroom.bugatti.com/api/en/press-releases/pdf/the-bugatti-chiron-super-sport-the-quintessence-of-luxury-and-speed',
    ],
    secondary: [
      'https://en.wikipedia.org/wiki/Bugatti_W16_engine',
    ],
    unverified: [
      'firingOrder',
      'oilL',
      'years',
      'fuel',
      'blockMaterial',
      'boostBar',
      'directInjection',
    ],
  },
  'w16/bolide-race': {
    sources: [
      'https://newsroom.bugatti.com/api/en/press-releases/pdf/bugatti-photo-release-the-bugatti-bolide-is-real',
    ],
    secondary: [
      'https://en.wikipedia.org/wiki/Bugatti_W16_engine',
    ],
    unverified: [
      'redline',
      'firingOrder',
      'oilL',
      'blockMaterial',
      'boostBar',
      'directInjection',
    ],
  },
  'r2': {
    sources: [],
    secondary: [
      'https://www.evo.co.uk/reviews/19844/mazda-rx-7-fd-review-history-prices-and-specs',
      'https://www.rx7.net.nz/jpnspc.htm',
      'https://en.wikipedia.org/wiki/Mazda_Wankel_engine',
    ],
    unverified: [
      'ignition',
      'torqueNm',
      'fuel',
      'blockMaterial',
      'boostBar',
    ],
  },
  'r2/rx8-renesis': {
    sources: [
      'https://archive.org/details/mazda_2005-rx8',
      'https://www.mazdausa.com/siteassets/global-resources/vehicle-resources/owner-manuals/2005/rx-8/2005-rx-8-owners-manual.pdf',
    ],
    secondary: [
      'https://www.ultimatespecs.com/car-specs/Mazda/137871/Mazda-RX-8-250.html',
    ],
    unverified: [
      'redline',
      'years',
      'blockMaterial',
      'headerLength',
    ],
  },
  'r2/rx7-sa22-12a': {
    sources: [
      'https://historicdb.fia.com/sites/default/files/car_attachment/1601039701/homologation_form_number_5713_group_1.pdf',
    ],
    secondary: [
      'https://car-me.jp/articles/983',
      'https://en.wikipedia.org/wiki/Mazda_Wankel_engine',
      'https://en.wikipedia.org/wiki/Mazda_RX-7',
    ],
    unverified: [
      'redline',
      'powerRpm',
      'torqueNm',
      'torqueRpm',
      'fuel',
      'headerLength',
    ],
  },
  'r2/cosmo-l10a': {
    sources: [],
    secondary: [
      'https://www.goodingco.com/lot/1967-mazda-cosmo-sport/',
      'https://www.auto-data.net/en/mazda-cosmo-l10a-1.0-wankel-110hp-43594',
      'https://en.wikipedia.org/wiki/Mazda_Wankel_engine',
    ],
    unverified: [
      'redline',
      'sump',
      'fuel',
      'compression',
      'blockMaterial',
      'headerLength',
    ],
  },
  'r4': {
    sources: [
      'https://www.mazda.com/en/experience/mspr/motorsports/lemans/r26b/',
    ],
    secondary: [
      'https://www.mulsannescorner.com/mazdar26b.html',
    ],
    unverified: [
      'redline',
      'firingOrder',
      'sump',
      'fuel',
      'blockMaterial',
      'charger',
      'bore',
    ],
  },
  'r4/mazda-767-13j': {
    sources: [
      'https://www.mazda.com/en/experience/mspr/motorsports/lemans/r26b/',
    ],
    secondary: [
      'https://www.asahi-net.or.jp/~IP3T-NKSN/Pages/B-grc/SPC-767.htm',
    ],
    unverified: [
      'redline',
      'sump',
      'torqueNm',
      'fuel',
      'blockMaterial',
      'rotorR',
      'rotorE',
      'rotorWidth',
      'headerLength',
    ],
  },
  'r4/mercedes-c111-ii': {
    sources: [],
    secondary: [
      'https://www.autoworld.be/en/detail-pages-of-expo-cars/mercedes-c-111-ii',
      'https://en.wikipedia.org/wiki/Mercedes-Benz_M950F',
      'https://de.wikipedia.org/wiki/Mercedes-Benz_C_111',
    ],
    unverified: [
      'redline',
      'sparkPlugs',
      'fuel',
      'blockMaterial',
      'rotorR',
      'headerLength',
    ],
  },
};
