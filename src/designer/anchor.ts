// Brings the model's full-load curve to the figures a catalogue article quotes, so the dyno on that page reads the
// same numbers as the article. Used on catalogue pages only: the designer always shows the model as it is.
//
// One factor scales the whole curve, and the published torque and power then act as ceilings: where the scaled
// model would go above either, the curve follows that line instead. Below the ceilings the shape is the model's.
// Both published peaks are met, and the curve never claims more than the maker does. A linear tilt between the two
// peaks was tried first and could not meet both on engines whose model torque peak sits close to the power peak.

import { mapValue, type EngineTorqueMap } from '../engine/torque-map.ts';
import { CrankNm, CrankRpm, HP_PER_KW, Kilowatts, MetricHp } from '../shared/units.ts';
import type { PublishedFigures } from './design.ts';
import type { RpmPoint } from './physics.ts';

/** @source engines/units */
const RPM_PER_KW_NM = 9549.296585513721;
/** @source engines/anchor */
const K_MIN = 0.5;
/** @source engines/anchor */
const K_MAX = 1.6;

export interface Anchor {
  /** Factor on the whole curve. */
  scale: number;
  /** Ceiling from the published torque, N·m, or null when no torque is published. */
  torqueCapNm: CrankNm | null;
  /** Ceiling from the published power, kW. */
  powerCapKw: Kilowatts | null;
  /** The factor hit its limit, so the curve only partly reaches the published figures. */
  clamped: boolean;
  /** The model's own peaks. */
  modelHp: MetricHp;
  modelNm: CrankNm;
}

/** The model as it is. */
export function noAnchor(points: RpmPoint[]): Anchor {
  const modelNm = Math.max(...points.map((p) => p.torqueNm));
  const modelKw = Math.max(...points.map((p) => p.powerKw));
  return { scale: 1, torqueCapNm: null, powerCapKw: null, clamped: false, modelHp: MetricHp(modelKw * HP_PER_KW), modelNm: CrankNm(modelNm) };
}

/** Torque of the anchored curve where the model gives `modelNm`. */
export function anchoredTorque(a: Anchor, rpm: CrankRpm, modelNm: CrankNm): CrankNm {
  let v = a.scale * modelNm;
  if (a.torqueCapNm !== null) v = Math.min(v, a.torqueCapNm);
  if (a.powerCapKw !== null && rpm > 0) v = Math.min(v, (a.powerCapKw * RPM_PER_KW_NM) / rpm);
  return CrankNm(v);
}

/** @source engines/anchor */
export function anchorFor(points: RpmPoint[], published: PublishedFigures | null): Anchor {
  const plain = noAnchor(points);
  if (!published || !(published.powerHp > 0) || !(plain.modelNm > 0) || !(plain.modelHp > 0)) return plain;
  const wantKw = published.powerHp / HP_PER_KW;
  const wantNm = published.torqueNm !== null && published.torqueNm > 0 ? published.torqueNm : null;
  const kPower = wantKw / (plain.modelHp / HP_PER_KW);
  let scale = wantNm === null ? kPower : Math.max(wantNm / plain.modelNm, kPower);
  let a: Anchor = { ...plain, scale, torqueCapNm: wantNm, powerCapKw: Kilowatts(wantKw) };
  // The ceilings can cut a peak short when one figure would need the other's speed. Raise the factor until both
  // published figures are reached somewhere on the curve.
  for (let pass = 0; pass < 40; pass++) {
    let nm = 0;
    let kw = 0;
    for (const p of points) {
      const v = anchoredTorque(a, p.rpm, p.torqueNm);
      nm = Math.max(nm, v);
      kw = Math.max(kw, (v * p.rpm) / RPM_PER_KW_NM);
    }
    const short = Math.max(wantNm === null ? 1 : wantNm / nm, wantKw / kw);
    if (short < 1 + 1e-4) break;
    scale *= short;
    a = { ...a, scale };
  }
  const limited = Math.min(K_MAX, Math.max(K_MIN, scale));
  return { ...a, scale: limited, clamped: limited !== scale };
}

/** A published peak the curve does not reach at the speed the maker names for it. */
export interface Shortfall {
  rpm: CrankRpm;
  want: number;
  got: number;
}

/** Below this share of a published figure the page says the curve is short there. @source engines/anchor */
const SHORT_SHARE = 0.93;

/**
 * Where the anchored curve is short of the article: it always reaches both published peaks somewhere, but a turbo that
 * spools late or a head that breathes badly puts them at another speed.
 */
export function shortfalls(map: EngineTorqueMap): { torque: Shortfall | null; power: Shortfall | null } {
  const p = map.anchor.published;
  if (!p) return { torque: null, power: null };
  const short = (rpm: number | null, want: number | null, of: (nm: number, rpm: number) => number): Shortfall | null => {
    if (rpm === null || want === null) return null;
    const got = of(mapValue(map, map.wotNm, CrankRpm(rpm)), rpm);
    return got < want * SHORT_SHARE ? { rpm: CrankRpm(rpm), want, got } : null;
  };
  return {
    torque: short(p.torqueRpm, p.torqueNm, (nm) => nm),
    power: short(p.powerRpm, p.powerHp, (nm, rpm) => ((nm * rpm) / RPM_PER_KW_NM) * HP_PER_KW),
  };
}
