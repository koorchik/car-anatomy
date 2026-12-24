// Written by «node scripts/sources.ts write» from sources/: do not edit (docs/sources.md).

import type { Stated } from '../../shared/stated.ts';
import type { BodyCarId } from '../ids.ts';

export const STATED: Readonly<Partial<Record<BodyCarId, Stated>>> = {
  'bmw-m3-e30': {
    sources: [
      'https://historicdb.fia.com/sites/default/files/car_attachment/1601058002/homologation_form_number_5327_group_n.pdf',
    ],
    secondary: [
      'http://www.m3-klassik.de/m3_daten.htm',
      'https://bmwfans.info/parts-catalog/E30-2-doors/Europe/M3-S14/L-M/browse/drive_shaft/drive_shaft_univ_joint_center_mounting',
    ],
    unverified: [
      'differential.lockCoast',
      'driveline.diffOutputs',
      'driveline.propshaft',
      'finalDrive.kind',
      'dynamics.clutch.innerMm',
      'dynamics.propshaft.tubeOuterMm',
      'dynamics.propshaft.tubeWallMm',
      'dynamics.propshaft.couplingNmPerRad',
      'dynamics.halfshaft',
      'dynamics.wheelInertia',
    ],
  },
  'bmw-m3-e46': {
    sources: [
      'https://archive.org/download/BMWTechnicalTrainingDocuments/ST041%20M3%20Complete%20Vehicle/4%20RunningGear.pdf',
      'https://motorsport.org.au/wpblob0fe832abcb/wp-content/uploads/docs/default-source/sporting-technical/group-3e/3-18-007-bmw-e46-m3.pdf',
    ],
    secondary: [],
    unverified: [
      'driveline.diffOutputs',
      'driveline.propshaft',
      'finalDrive.kind',
      'differential.nmPerRadS',
      'dynamics.clutch',
      'dynamics.propshaft',
      'dynamics.halfshaft',
      'dynamics.wheelInertia',
    ],
  },
  'civic-type-r-fk8': {
    sources: [
      'https://hondanews.eu/eu/en/cars/media/pressreleases/108909/2017-honda-civic-type-r1',
      'https://hondanews.com/en-US/honda-automobiles/releases/2017-civic-type-r-specifications-features',
    ],
    secondary: [],
    unverified: [
      'driveline.diffOutputs',
      'finalDrive.kind',
      'dynamics.clutch',
      'dynamics.halfshaft',
      'dynamics.wheelInertia',
    ],
  },
  'porsche-718-cayman-gt4': {
    sources: [
      'https://newsroom.porsche.com/dam/jcr:c3c85a80-ec8c-4621-b26c-bd857871e973/PAG_718_Cayman_GT4_PDK_EN.pdf',
      'https://newsroom.porsche.com/en/2020/products/porsche-dual-clutch-transmission-718-22146.html',
    ],
    secondary: [],
    unverified: [
      'driveline.diffOutputs',
      'finalDrive.kind',
      'differential.kind',
      'dynamics.halfshaft',
      'dynamics.wheelInertia',
    ],
  },
  'porsche-911-carrera-t-992': {
    sources: [
      'https://newsroom.porsche.com/dam/jcr:f50e6bb0-6e82-4062-b167-532afdf23ac9/992%20911%20Carrera%20T%20Technical%20Specifications.pdf',
    ],
    secondary: [],
    unverified: [
      'differential.lockDrive',
      'differential.lockCoast',
      'driveline.diffOutputs',
      'finalDrive.kind',
      'differential.kind',
      'dynamics.clutch.innerMm',
      'dynamics.halfshaft',
      'dynamics.wheelInertia',
    ],
  },
};
