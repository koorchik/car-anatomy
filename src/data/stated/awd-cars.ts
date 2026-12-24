// Written by «node scripts/sources.ts write» from sources/: do not edit (docs/sources.md).

import type { Stated } from '../../shared/stated.ts';
import type { BodyCarId } from '../ids.ts';

export const STATED: Readonly<Partial<Record<BodyCarId, Stated>>> = {
  'subaru-wrx-sti-va': {
    sources: [
      'https://media.subaru.com/pressrelease/575/1/2015-subaru-wrx-sti',
      'https://www.voisin.ch/subaru/docs_techniques/2008_impreza_wrx_&_sti_manuel_atelier/sti/sti_transmission/6mt_manual_trans_&_diff.pdf',
      'https://motorsport.org.au/wpblob0fe832abcb/wp-content/uploads/docs/default-source/sporting-technical/group-3e/3-17-003-subaru-wrx-gk.pdf',
    ],
    secondary: [],
    unverified: [
      'centre.lock',
      'clutch',
      'rear.shaft',
      'driveline.diffOutputs',
      'front.shaft',
      'front.halfshaft',
      'rear.halfshaft',
      'wheelInertia',
      'driveline.propshaft',
    ],
  },
  'toyota-gr-yaris': {
    sources: [
      'https://autoprove.net/wp-content/uploads/2020/09/f60112d785a095b7c465b3f248d705bb-1.pdf',
      'https://media.toyota.co.uk/?p=11533',
      'https://motorsport.org.au/wp-content/uploads/docs/default-source/sporting-technical/group-3e/3-22-005-toyota-yaris-gr.pdf',
    ],
    secondary: [
      'https://motor-fan.jp/article/1530650/',
      'https://car.watch.impress.co.jp/docs/news/1262255.html',
      'https://car.watch.impress.co.jp/docs/news/2057986.html',
    ],
    unverified: [
      'centre.device.maxNm',
      'centre.device.lagS',
      'front.finalDrive.kind',
      'front.finalDrive.teeth',
      'rear.finalDrive.kind',
      'clutch',
      'front.shaft',
      'rear.shaft',
      'front.halfshaft',
      'rear.halfshaft',
      'wheelInertia',
      'driveline.diffOutputs',
      'driveline.propshaft',
    ],
  },
  'toyota-land-cruiser-100': {
    sources: [
      'https://lc100e.github.io/pdf/ncf/ncf147e/m_ap_0306.pdf',
      'https://lc100e.github.io/pdf/ncf/ncf147e/m_ch_0170.pdf',
      'https://lc100e.github.io/pdf/ncf/ncf147e/m_ch_0171.pdf',
      'https://lc100e.github.io/pdf/ncf/ncf147e/m_ch_0151.pdf',
    ],
    secondary: [],
    unverified: [
      'rear.differential.kind',
      'front.halfshaft',
      'rear.halfshaft',
      'wheelInertia',
      'driveline.diffOutputs',
      'driveline.propshaft',
      'front.shaft.tubeOuterMm',
      'front.shaft.tubeWallMm',
      'front.shaft.lengthM',
      'rear.shaft.tubeOuterMm',
      'rear.shaft.tubeWallMm',
      'rear.shaft.lengthM',
    ],
  },
};
