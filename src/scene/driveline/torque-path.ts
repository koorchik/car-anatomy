// The way of the torque through a driveline, as data (stage W4): the ordered steps from the flywheel, or from each motor,
// to every wheel that is driven, read off the plan the model is drawn from. Each step names the parts drawn for it (keys
// of parts.ts, without the model's prefix), so a page can walk the way, light it up and say what each part does; the
// words are the page's.
//
// A step stands after the one that hands it the torque, so the list is in order and the branches are in `after`. Parts
// that hold, press or cover without passing torque on are left out: housings, bearings, forks, pistons. A self-locking
// unit's plates are in: they carry the share the lock moves.
//
// No DOM and no three.js.

import type { AxleName } from '../../drivetrain/driveline-record.ts';
import type { ElectricPlan } from './electric-plan.ts';
import type { AxlePlan, CarPlan, CentrePlan, DrivePlan, ShaftPlan } from './plan.ts';

export type TorqueStepKind =
  | 'motor' | 'reduction'
  | 'clutch' | 'gearbox' | 'range'
  /** Between the axles: gears, a dog, a coupling's pack, one shaft through, the bevel box of a transverse gearbox. */
  | 'centre' | 'dog' | 'coupling' | 'through' | 'transfer'
  | 'shaft' | 'final' | 'differential' | 'side-clutches' | 'decoupler' | 'halfshaft' | 'hub' | 'freewheel' | 'wheel';

/** What has to hold for the torque to come through to a step: the plates of the coupling, a dog, a wheel's own clutch. */
export type TorqueGate = 'coupling' | 'dog' | 'decoupler' | 'side-clutch';

/** The unit of the model a step's parts are in: the groups that go apart when the car is pulled apart. */
export type UnitName = 'front' | 'power' | 'centre' | 'prop-front' | 'prop-rear' | 'rear';

export interface TorqueStep {
  kind: TorqueStepKind;
  /** Keys of the parts drawn, without the model's prefix. */
  parts: readonly string[];
  unit: UnitName;
  /** The axle the torque goes to from here on; null while it goes to both, or to whichever the car drives. */
  axle: AxleName | null;
  /** The side of the car; null inboard of the differential. */
  side: 'left' | 'right' | null;
  /** The step the torque comes from, by its place in the list; null for the first, and for each motor. */
  after: number | null;
  /** Between that step and this one; null: nothing opens here. */
  gate: TorqueGate | null;
}

const DEVICE_PARTS: Readonly<Record<NonNullable<DrivePlan['device']>, readonly string[]>> = {
  open: ['diff-case', 'spider', 'side-gear'],
  plate: ['diff-case', 'spider', 'side-gear', 'plates'],
  locked: ['diff-case', 'spider', 'side-gear', 'diff-lock'],
  helical: ['diff-case', 'helical'],
};

const BODY_PARTS: Readonly<Record<NonNullable<CentrePlan['body']>, readonly string[]>> = {
  dog: ['dog-rims', 'dog-sleeve'],
  viscous: ['viscous-unit'],
  'crown-gear': ['centre', 'crown-pinions', 'crown-gears', 'centre-plates'],
  'self-locking': ['centre', 'centre-planets', 'centre-sun', 'centre-ring', 'centre-plates'],
};

class Path {
  readonly steps: TorqueStep[] = [];

  /** Adds a step and returns its place. */
  add(kind: TorqueStepKind, unit: UnitName, parts: readonly string[], after: number | null, more: Partial<Pick<TorqueStep, 'axle' | 'side' | 'gate'>> = {}): number {
    this.steps.push({ kind, parts, unit, axle: null, side: null, after, gate: null, ...more });
    return this.steps.length - 1;
  }
}

/** From the pinion of an axle to its wheels; the place of its final drive, which a transverse box's transfer gears take off from. */
function toWheels(path: Path, { which: axle, drive }: AxlePlan & { drive: DrivePlan }, after: number, gate: TorqueGate | null): number {
  const twin = drive.vectoring?.kind === 'twin-clutch';
  const final = path.add('final', axle, twin ? ['overdrive-pinion', 'overdrive-crown'] : ['pinion', 'crown'], after, { axle, gate });
  const stages = drive.vectoring?.kind === 'superposition' ? ['stage-sun', 'stage-ring', 'stage-drum', 'side-clutch'] : [];
  const split = twin
    ? path.add('side-clutches', axle, ['twin-drum', 'side-clutch'], final, { axle })
    : path.add('differential', axle, [...DEVICE_PARTS[drive.device ?? 'open'], ...(drive.viscous ? ['viscous'] : []), ...stages].filter((p) => !(drive.viscous && p === 'plates')), final, { axle });
  for (const side of ['left', 'right'] as const) {
    const on = { axle, side };
    let at = split;
    let open: TorqueGate | null = twin ? 'side-clutch' : null;
    if (drive.cut === side) {
      at = path.add('decoupler', axle, ['decoupler'], at, on);
      open = 'decoupler';
    }
    at = path.add('halfshaft', axle, drive.solid ? ['halfshaft'] : ['cv', 'halfshaft'], at, { ...on, gate: open });
    if (drive.hub) at = path.add('hub', axle, ['hub-pinion', 'hub-gear'], at, on);
    if (drive.freewheel) at = path.add('freewheel', axle, ['freewheel-ring', 'freewheel'], at, on);
    path.add('wheel', axle, ['wheel'], at, { ...on, gate: drive.freewheel ? 'dog' : null });
  }
  return final;
}

/** The parts of a shaft along the car. */
const shaftParts = ({ axle, chain, forward }: ShaftPlan): string[] => [
  ...(forward === 'side' ? ['side-gears'] : []),
  ...(chain.flex ? ['flex-disc'] : []),
  forward ? `front-${forward}` : `prop-${axle}`,
  ...(chain.joints.length ? ['ujoint'] : []),
];

const driven = (axle: AxlePlan): axle is AxlePlan & { drive: DrivePlan } => axle.drive !== null;

function fromMotors(path: Path, plan: CarPlan & Pick<ElectricPlan, 'motors'>): void {
  for (const axle of [plan.front, plan.rear]) {
    const motor = plan.motors[axle.which === 'front' ? 0 : 1];
    if (!motor || !driven(axle)) continue;
    const at = path.add('motor', axle.which, ['winding', 'stator', motor.machine === 'induction' ? 'rotor-induction' : motor.machine === null ? 'rotor' : 'rotor-magnet'], null, { axle: axle.which });
    toWheels(path, axle, path.add('reduction', axle.which, ['motor-gears'], at, { axle: axle.which }), null);
  }
}

/** The steps from the flywheel or the motors to each driven wheel, each after the one it takes the torque from. */
export function torquePath(plan: CarPlan): TorqueStep[] {
  const path = new Path();
  if ('motors' in plan) {
    fromMotors(path, plan as CarPlan & Pick<ElectricPlan, 'motors'>);
    return path.steps;
  }
  const { front, rear, centre } = plan;
  const gears = path.add('gearbox', 'power', ['gears'], path.add('clutch', 'power', ['flywheel'], null));
  if (!centre) {
    for (const axle of [front, rear]) if (driven(axle)) toWheels(path, axle, gears, null);
    return path.steps;
  }
  if (!driven(front) || !driven(rear)) throw new Error('something between the axles, but only one of them is driven');
  const axles = { front, rear };
  const hung = centre.hung;
  /** Along the shaft to an axle, if one is drawn, and through a coupling on its nose. */
  const toAxle = (which: AxleName, after: number, gate: TorqueGate | null): number => {
    let at = after;
    let open = gate;
    const shaft = plan.shafts.find((s) => s.axle === which);
    if (shaft) {
      at = path.add('shaft', `prop-${which}`, shaftParts(shaft), at, { axle: which, gate: open });
      open = null;
    }
    if (hung === which && !centre.atGearbox) {
      at = path.add('coupling', 'centre', centre.body ? BODY_PARTS[centre.body] : ['coupling'], at, { axle: which });
      open = 'coupling';
    }
    return toWheels(path, axles[which], at, open);
  };

  if (centre.bevelBox) {
    // A transverse box: the ring gear of its own axle turns the bevel box as well, and that one the shaft back.
    const ring = toAxle('front', gears, null);
    toAxle('rear', path.add('transfer', 'centre', ['ptu'], ring, { axle: 'rear' }), null);
    return path.steps;
  }
  if (hung && !centre.atGearbox) {
    // The gearbox drives its own axle, and the shaft to the hung one goes on from the same output.
    for (const which of [hung === 'front' ? 'rear' : 'front', hung] as const) toAxle(which, gears, null);
    return path.steps;
  }
  const from = centre.transfer ? path.add('range', 'centre', ['range-high', 'range-low'], gears) : gears;
  const unit = centre.kind === 'through' ? path.add('through', 'centre', ['through-shaft'], from)
    : centre.atGearbox ? path.add('coupling', 'centre', ['gearbox-coupling'], from)
      : centre.body === 'dog' ? path.add('dog', 'centre', [...BODY_PARTS.dog, ...(centre.frontOutput ? ['dog-chain'] : [])], from)
        : path.add('centre', 'centre', centre.body && centre.body !== 'viscous' ? BODY_PARTS[centre.body] : ['centre', 'centre-gears', ...(centre.lock ? ['centre-lock'] : []), ...(centre.body ? BODY_PARTS.viscous : [])], from);
  // Of a part-time drive the dog brings in the axle that the gearbox has not in its own case: the front one behind a
  // transfer case, the rear one of a car whose gearbox carries the front final drive.
  const second = centre.atGearbox ? hung : centre.body !== 'dog' ? null : front.drive.inBox ? 'rear' : 'front';
  for (const which of ['front', 'rear'] as const) toAxle(which, unit, which !== second ? null : centre.atGearbox ? 'coupling' : 'dog');
  return path.steps;
}
