// A real gearbox as the catalogue keeps it: its layout description, the figures it is checked against, and what
// could not be verified. The data lives in src/data/gearboxes/<page>.ts, one file per page, so parallel work on
// different pages does not touch the same file.

import type { AmtDesc } from './control/amt.ts';
import { cvtSpec, type CvtDesc } from './layouts/cvt.ts';
import { dctSpec, type DctDesc } from './layouts/dct.ts';
import { layshaftSpec, type LayshaftDesc } from './layouts/layshaft.ts';
import { planetarySpec, type PlanetaryDesc } from './layouts/planetary.ts';
import { powerSplitSpec, type PowerSplitDesc } from './layouts/power-split.ts';
import { sequentialSpec, type SequentialDesc } from './layouts/sequential.ts';
import { transaxleSpec, type TransaxleDesc } from './layouts/transaxle.ts';
import type { GearboxSpec } from './spec.ts';
import type { Source } from '../shared/stated.ts';
import type { BodyCarId, GearboxPageId, GearboxRecordId } from '../data/ids.ts';
import type { Millimetres, NewtonMetres } from '../shared/units.ts';

/** Grows with each layout: dct, sequential, planetary… */
export type GearboxLayout =
  | { kind: 'layshaft'; desc: LayshaftDesc }
  | { kind: 'transaxle'; desc: TransaxleDesc }
  | { kind: 'planetary'; desc: PlanetaryDesc }
  | { kind: 'power-split'; desc: PowerSplitDesc }
  | { kind: 'cvt'; desc: CvtDesc }
  | { kind: 'sequential'; desc: SequentialDesc }
  | { kind: 'dct'; desc: DctDesc };

/** Figures as published, to compare with what the teeth give. */
export interface PublishedGearbox {
  /** Forward ratios, first gear first. */
  ratios: number[];
  /** Magnitude, as published. */
  reverse: number | null;
  /** A creeper gear below first, outside the forward ratios. */
  crawler?: number;
  /** Torque the maker rates the input for, N·m. */
  ratedTorqueNm: NewtonMetres | null;
  /** Countershaft to mainshaft (or input to output shaft), mm. */
  centreMm: Millimetres | null;
  /** A transaxle's final drive, inside the case. */
  finalDrive?: number;
  /**
   * A box with two output shafts, each with its own pinion on the one ring gear (the GR Yaris's): the second pinion's
   * final drive and the speeds it carries. The record's teeth then give those speeds over `finalDrive`, so that a
   * single output shaft has the same overall ratios (published ratio × this final drive / `finalDrive`).
   */
  secondFinalDrive?: { ratio: number; speeds: Array<number | 'R'> };
}

export interface GearboxRecord {
  /** 'manual-rwd' for a page's base, 'manual-rwd/<variant>' for a variant, a plain id for a record without a page; 'designer' for a box of the gearbox designer. */
  id: GearboxRecordId;
  /** The maker's name, the same in every language. */
  name: string;
  /** Shared car id ('bmw-m3-e30'), or null when the gearbox is in no car of the site. */
  car: BodyCarId | null;
  layout: GearboxLayout;
  published: PublishedGearbox;
  /** What could not be checked against a primary source, shown in the article (source language; English per page). */
  verifyNote?: string;
  sources: readonly Source[];
  /** Press, catalogues and encyclopaedias, apart from the makers' own documents. */
  secondary: readonly Source[];
  /** Paths of the figures no document gives. */
  unverified: readonly string[];
  /**
   * The same box also built as an automated manual (SMG II on the M3 E46's Getrag): one record with two controls, the
   * driver's lever and pedal or the actuator (control/amt.ts, stage K17b).
   */
  amt?: AmtDesc;
}

/** A page's article about its layout, in the source language (English per page, src/i18n/en/gearbox-<page>.ts). */
export interface GearboxArticle {
  lead: string;
  how: string;
  sound: string;
  pros: string[];
  cons: string[];
  cars: string[];
}

/** A gearbox page: its base gearbox and the variants of the same type. */
export interface GearboxPage {
  id: GearboxPageId;
  base: GearboxRecord;
  variants: GearboxRecord[];
  /** Comes with the stage that shows the page. */
  article?: GearboxArticle;
}

/** The core's spec of a record. Expanding is cheap; buildGearbox() caches per spec object. */
export function gearboxSpec(record: GearboxRecord): GearboxSpec {
  switch (record.layout.kind) {
    case 'layshaft':
      return layshaftSpec(record.layout.desc);
    case 'transaxle':
      return transaxleSpec(record.layout.desc);
    case 'planetary':
      return planetarySpec(record.layout.desc);
    case 'power-split':
      return powerSplitSpec(record.layout.desc);
    case 'cvt':
      return cvtSpec(record.layout.desc);
    case 'sequential':
      return sequentialSpec(record.layout.desc);
    case 'dct':
      return dctSpec(record.layout.desc);
  }
}
