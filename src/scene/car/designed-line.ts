// The far part of a build's drive in the 3D of a whole car (stage V9c): what a drive other than the maker's puts beyond
// the gearbox's case, a unit between the axles, a propshaft and the far axle's final drive, drawn by LightTrain, which
// the overview's WRX STI has too. The axle over the gearbox keeps its final drive in the gearbox's case; the chassis
// draws the halfshafts of the driven axles. What stands where is the caller's (src/car-designer/designed-drive.ts).

import { newDrivelineFrame, type DrivelineFrame } from '../../drive-layout/driveline-frame.ts';
import type { CentreMode } from '../../drivetrain/awd-rig.ts';
import type { Driveline } from '../../drivetrain/driveline-record.ts';
import type { Radians } from '../../shared/units.ts';
import { tyreRadiiM, type CarRecord, type Vec3 } from '../../vehicle/car.ts';
import { LightTrain, type FarLine } from '../driveline/light-train.ts';
import type { MeshQuality } from '../gearbox/gear-mesh.ts';
import type { SceneModel } from '../model-types.ts';

export interface DesignedLine extends FarLine {
  driveline: Driveline;
  /** From the unit behind the gearbox to the far pinion's flange, front-axle frame. */
  points: Vec3[];
  /** The device the unit shows. */
  mode: CentreMode;
  /** The front axle's share at the unit between the axles. */
  share: number;
}

/** How brightly a clutch between the axles is lit: the car stands, so it only shows which part holds the axle. */
const CLAMPED = 0.6;

export class DesignedLineModel extends LightTrain implements SceneModel<DrivelineFrame> {
  readonly line: DesignedLine;
  private readonly shown = newDrivelineFrame();
  /** Turns of the far wheels per turn of the near ones on a straight. */
  private readonly nearTurn: number;

  constructor(car: CarRecord, line: DesignedLine, quality: MeshQuality) {
    super(car, line.driveline, { prefix: 'gbx-awd-', quality, inCar: { points: line.points, line } });
    this.line = line;
    const radii = tyreRadiiM(car);
    this.nearTurn = line.far === 'front' ? radii.rear / radii.front : radii.front / radii.rear;
    this.shown.mode = line.mode;
    this.shown.coupling = CLAMPED;
    this.shown.locked = line.mode === 'locked';
  }

  /**
   * By the spin of the wheels (left and right), rad: the case by its two, the pinion by the case through the drawn teeth,
   * so every mesh is exact. The unit's drum turns with the mean of the two axles by their shares, as its gears hold it.
   * The shaft turns with the far pinion, or ahead of a clutch on that axle's nose with the drum: the near axle turns both.
   */
  turn(front: ArrayLike<number>, rear: ArrayLike<number>): void {
    const { line, shown, farRatio } = this;
    const forward = line.far === 'front';
    const own = forward ? front : rear;
    const other = forward ? rear : front;
    const nearShare = forward ? 1 - line.share : line.share;
    const a = shown.angles.axles[forward ? 0 : 1]!;
    a.sides[0] = own[0]! as Radians;
    a.sides[1] = own[1]! as Radians;
    a.diffCase = ((own[0]! + own[1]!) / 2) as Radians;
    a.pinion = (a.diffCase * farRatio) as Radians;
    const near = ((other[0]! + other[1]!) / 2) * this.nearTurn;
    const drum = a.pinion + nearShare * (near - a.diffCase) * farRatio;
    shown.angles.centreCase = drum as Radians;
    const shaft = line.centre === 'coupling' ? drum : a.pinion;
    // The shaft's own axis points at its axle: a front one's turns the other way about it than its pinion's does.
    a.prop = (forward ? -shaft : shaft) as Radians;
    this.update(shown);
  }
}
