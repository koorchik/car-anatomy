// A catalogue engine is a designer configuration plus its article. There is no separate description of it:
// the model, the sound and the charts on the catalogue page come from the same path as a visitor's own engine.

import { LOUDNESS_TRIM } from '../audio/loudness-trim.ts';
import { mod } from '../engine/kinematics.ts';
import type { Article, EngineSpec } from '../engine/spec.ts';
import { resolveDesign } from './constraints.ts';
import { axisAngle } from './crank.ts';
import { DEFAULT_DESIGN, type CrankThrow, type Design, type DesignPatch, type PublishedFigures } from './design.ts';
import type { SYSTEM_KEYS } from './systems.ts';
import { factoryInputs, designToSpec } from './to-spec.ts';
import { NO_MECHANISMS } from './valvetrain.ts';
import { CrankDegrees, type CrankNm, type CrankRpm, type CubicCentimetres, type MetricHp, type Plain } from '../shared/units.ts';
import type { Source } from '../shared/stated.ts';
import type { EnginePageId } from '../data/ids.ts';

export interface CatalogueEntry {
  id: EnginePageId;
  title: string;
  /** Real engine used for all figures. Also the design's name. */
  example: string;
  firing: {
    /** Cylinder numbers in firing order. Rotors, for a Wankel. */
    order: number[];
    /** Crank degrees to the next firing. Even spacing if left out. */
    intervals?: number[];
  };
  /** Published behaviour of the real engine, used until the visitor changes something. */
  factory: { idleRpm: number; revTimeS: number; rough: number };
  /** Everything that differs from the designer's defaults. */
  design: DesignPatch;
  /** Hardware of this engine alone for the systems layers. Variants don't inherit it: each has its own or the derived one. */
  systems?: SystemFacts;
  article: Article;
  /** Short note when a figure could not be confirmed against a primary source. */
  verifyNote?: string;
}

/** What a page says about a real engine, beside what the model computes. */
export interface EngineFacts {
  name: string;
  cars: string[];
  years: string;
  engineCode: string | null;
  /** How this one differs from the others on the page. */
  note: string;
  /**
   * Metric horsepower (PS, ch, cv: 0.7355 kW), as the whole site counts it. SAE and imperial horsepower are 1.4 % larger
   * units: a US figure is multiplied by 1.0139 before it goes here.
   */
  powerHp: MetricHp;
  /** Null where no source gives the figure: early engines were often published with power alone. */
  powerRpm: CrankRpm | null;
  torqueNm: CrankNm | null;
  torqueRpm: CrankRpm | null;
  /** Set when a source says the real engine moves its valve timing or lift, but not enough to build it: the article says so. */
  variableValves?: true;
  /** Set when a source gives the real engine a balance shaft the model leaves out: the article says so. */
  balancerNotDrawn?: true;
  /** A source says the turbos come in one after another. The model spins them up together, so it is short of boost low down. */
  stagedTurbos?: true;
  /** A side-valve engine, which the designer has no layout for: the design stands in for it with pushrods. */
  sideValve?: true;
  /** The connecting rod's length has a source. Otherwise it follows the layout's usual ratio, and the article says so. */
  rodLengthSourced?: true;
  /** A rotary: the maker's figure for one chamber, cm³. */
  chamberCc?: CubicCentimetres;
  /** How the whistle, the dump valve and the pops were settled: from reports on this car, or the quiet default. */
  voiceEvidence: 'sourced' | 'pops' | 'owner' | 'estimate' | 'default';
  /** The words for the fields that no document gives (FIELD_NAMES of the article). */
  unverified: readonly string[];
  /** What the sump label leaves out, for the article's lubrication line. */
  sumpNote?: string;
  sources: readonly Source[];
}

/** Another real engine of a page's layout: only what differs from the page's own configuration. */
export interface EngineVariant extends EngineFacts {
  id: string;
  factory: CatalogueEntry['factory'];
  firing?: CatalogueEntry['firing'];
  design: DesignPatch;
  systems?: SystemFacts;
}

/** The systems hardware, plus the sump and its oil, which do change the figures (src/designer/lubrication.ts). */
export type SystemFacts = Partial<Pick<Plain<Design>, (typeof SYSTEM_KEYS)[number] | 'sump' | 'oilL'>>;

export interface PageVariants {
  base: EngineFacts;
  variants: EngineVariant[];
}

/** The crank table that gives this firing order on this layout. */
function throwsForFiring(d: Design, order: number[], intervals: number[]): CrankThrow[] {
  const throws: CrankThrow[] = Array.from({ length: d.cylinders }, () => ({ pin: CrankDegrees(0), turn: 0 }));
  let fire = 0;
  order.forEach((n, i) => {
    throws[n - 1] = { pin: CrankDegrees(mod(axisAngle(d, n) - fire, 360)), turn: fire >= 360 ? 1 : 0 };
    fire += intervals[i]!;
  });
  return throws;
}

/** The figures an article quotes, as the designer keeps them beside its own. */
export const publishedOf = (facts: EngineFacts | undefined): PublishedFigures | null =>
  facts ? { powerHp: facts.powerHp, powerRpm: facts.powerRpm, torqueNm: facts.torqueNm, torqueRpm: facts.torqueRpm } : null;

/** @param facts What the article says about this engine. A variant is its own facts. @source engines/catalogue-design */
export function catalogueDesign(entry: CatalogueEntry, variant?: EngineVariant, facts: EngineFacts | undefined = variant): Design {
  const name = variant?.name ?? entry.example;
  const trimKey = variant ? `${entry.id}/${variant.id}` : entry.id;
  // Valve gear is a fact about one engine, not about the layout: a variant states its own or has none.
  const base = { ...DEFAULT_DESIGN, ...entry.design, ...(variant ? { ...NO_MECHANISMS, balanceShafts: 0 as const } : {}), ...variant?.design, ...(variant ? variant.systems : entry.systems), name } as Design;
  const rotary = base.layout === 'rotary';
  const firing = variant?.firing ?? entry.firing;
  const { order } = firing;
  return resolveDesign({
    ...base,
    crankPreset: rotary ? 'even' : 'custom',
    throws: rotary ? [] : throwsForFiring(base, order, firing.intervals ?? order.map(() => 720 / order.length)),
    rotorOrder: rotary ? order : null,
    factory: { ...(variant?.factory ?? entry.factory), trim: LOUDNESS_TRIM[trimKey] ?? 0.4, published: publishedOf(facts) },
  });
}

export function catalogueSpec(entry: CatalogueEntry, variant?: EngineVariant): EngineSpec {
  const design = catalogueDesign(entry, variant);
  return {
    ...designToSpec(design, factoryInputs(design)),
    id: variant ? `${entry.id}/${variant.id}` : entry.id,
    title: entry.title,
    example: variant?.name ?? entry.example,
    article: entry.article,
    verifyNote: variant ? undefined : entry.verifyNote,
  };
}
