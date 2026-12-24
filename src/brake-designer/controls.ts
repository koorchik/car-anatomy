// The controls of the designer as the model sees them: which key each one moves, what it takes, and on which designs it
// means anything (the shoes of a drum, the knee of a vacuum servo). The page gives them names and groups. Every control
// moves a figure of the model where it applies (tests: "no control is dead"), or says with `only` where else its
// effect is seen: a stop on a road that differs from side to side, a slide, the motors of the drive, the picture. No t().

import { isNumericKey, choicesOf, paramRange } from './constraints.ts';
import { hasMotors } from './defaults.ts';
import { axleKeyOf, axleOf, AXLE_KEYS, CAR_KEYS, ENDS, SHOE_KEYS, PARK_KEYS, type AxleEnd, type AxleKey, type AxleParams, type BrakeDesign, type CarKey, type DesignKey } from './design.ts';

export type ControlOnly = 'mu-split' | 'esp' | 'regen' | 'looks';

export interface BrakeControl {
  readonly key: DesignKey;
  readonly kind: 'number' | 'choice' | 'toggle';
  /** Whether the control means anything on this design. */
  readonly applies: (d: BrakeDesign) => boolean;
  readonly only?: ControlOnly;
}

const always = (): boolean => true;
const assisted = (d: BrakeDesign): boolean => d.booster !== 'none' && d.booster !== 'by-wire';
const inHat = (d: BrakeDesign): boolean => d.parking === 'drum-in-disc';
const pulled = (d: BrakeDesign): boolean => d.parking !== 'calliper';
/** There is a disc for the air to blow on: into a drum none gets. */
const withDisc = (d: BrakeDesign): boolean => d.brakeF === 'disc' || d.brakeR === 'disc';
const boosted = (kind: BrakeDesign['booster']) => (d: BrakeDesign): boolean => d.booster === kind;

/** Where a parameter of the car means something; a key left out always does. */
const CAR_APPLIES: Partial<Record<CarKey, (d: BrakeDesign) => boolean>> = {
  boosterGain: assisted,
  kneeN: boosted('vacuum'),
  kneeBar: boosted('line-vacuum'),
  boosterCircuit: boosted('line-vacuum'),
  assistN: boosted('electromechanical'),
  barPerN: boosted('by-wire'),
  maxBar: boosted('by-wire'),
  simulatorNmm: boosted('by-wire'),
  limiterBar: (d) => d.limiter,
  limiterSlope: (d) => d.limiter,
  ducts: withDisc,
  parking: (d) => choicesOf(d, 'parking').length > 1,
  ...Object.fromEntries(SHOE_KEYS.map((key) => [PARK_KEYS[key], inHat])),
  pullBy: pulled,
  pullN: pulled,
  pullRatio: pulled,
  clampN: (d) => !pulled(d),
  yawDelay: (d) => d.abs,
  selectLow: (d) => d.abs,
  esp: (d) => d.abs,
  regen: (d) => hasMotors(d.car),
};

const ONLY: Partial<Record<CarKey, ControlOnly>> = { yawDelay: 'mu-split', selectLow: 'mu-split', esp: 'esp', regen: 'regen', parkWidthMm: 'looks' };

/** Where a parameter of an axle does; the rest go with the kind of its brake. */
const AXLE_APPLIES: Partial<Record<AxleKey, (a: AxleParams) => boolean>> = {
  brake: always,
  // The halves of a solid disc are its cheeks.
  cheekMm: (a) => a.vanes > 0,
  // Two pieces are the only way to hold a ceramic ring.
  hat: (a) => a.material === 'iron',
};
const DRUM_ONLY: readonly AxleKey[] = [...SHOE_KEYS, 'cylinderMm'];

function axleControl(key: AxleKey, end: AxleEnd): BrakeControl {
  const own = AXLE_APPLIES[key] ?? always;
  const kind = DRUM_ONLY.includes(key) ? 'drum' : 'disc';
  const at = `${key}${end}` as DesignKey;
  return {
    key: at,
    kind: isNumericKey(at) ? 'number' : 'choice',
    applies: (d) => {
      const a = axleOf(d, end);
      return key === 'brake' || (a.brake === kind && own(a));
    },
  };
}

const TOGGLES: readonly CarKey[] = ['limiter', 'abs', 'yawDelay', 'selectLow', 'esp', 'regen', 'ducts'];

/** Every control of the designer, applicable or not. The donor is none: the page picks it apart. */
export const BRAKE_CONTROLS: readonly BrakeControl[] = [
  ...ENDS.flatMap((end) => AXLE_KEYS.map((key) => axleControl(key, end))),
  ...CAR_KEYS.filter((key) => key !== 'car').map((key): BrakeControl => ({
    key,
    kind: TOGGLES.includes(key) ? 'toggle' : isNumericKey(key) ? 'number' : 'choice',
    applies: CAR_APPLIES[key] ?? always,
    ...(ONLY[key] && { only: ONLY[key] }),
  })),
];

/** The controls that mean something on a design. */
export const controlsFor = (d: BrakeDesign): BrakeControl[] => BRAKE_CONTROLS.filter((c) => c.applies(d));

/** A value to try in place of a control's own; the label is a code: 'more' and 'less' for a number, 'other' for a toggle, the value of a choice. */
export interface Try {
  readonly value: BrakeDesign[DesignKey];
  readonly label: string;
}

/** A share of a number's range that a try moves it by. */
const TRY_SHARE = 0.1;

export function controlTries(d: BrakeDesign, { key, kind }: BrakeControl): Try[] {
  const now = d[key];
  if (kind === 'toggle') return [{ value: !now, label: 'other' }];
  if (kind === 'choice') return choicesOf(d, key).filter((v) => v !== now).map((v) => ({ value: v as Try['value'], label: String(v) }));
  if (!isNumericKey(key)) return [];
  const { min, max } = paramRange(d, key);
  const value = now as number;
  // Whole numbers move by one at least.
  const step = Math.max(TRY_SHARE * (max - min), axleKeyOf(key)?.[0] === 'pistons' ? 1 : 0);
  return [
    ...(value < max ? [{ value: Math.min(max, value + step), label: 'more' }] : []),
    ...(value > min ? [{ value: Math.max(min, value - step), label: 'less' }] : []),
  ];
}
