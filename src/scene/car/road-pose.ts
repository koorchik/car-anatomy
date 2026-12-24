// A car on the road as a recorded run has it (src/vehicle/road-record.ts), written into the assembly as the drive and
// the lap write theirs (src/ui/car/drive-mode.ts, lap-mode.ts): the whole car leans and rises about its centre of mass
// by the change from its pose at rest, the wheels stay on the road by their travel, and every shaft turns by the
// record's own angles. The car keeps its place under the camera, and what stands on the road is moved to it (roadZ).

import * as THREE from 'three';
import type { DrivePose } from '../../drivetrain/drive-pose.ts';
import { DEG_PER_RAD, type Metres, type SceneUnits, type Seconds } from '../../shared/units.ts';
import { cgPoint } from '../../vehicle/car.ts';
import { newRoadMoment, sampleRoad, type RoadMoment, type RoadRecord } from '../../vehicle/road-record.ts';
import { FL, FR, RL, RR } from '../../vehicle/wheel-bus.ts';
import type { CarAssembly, CarFrame } from './assembly.ts';
import { toScene } from './car-frame.ts';
import { ROAD_UNIT } from './road-look.ts';

export class RoadPose {
  /** The centre of mass and the middle of each contact patch, FL, FR, RL, RR, in the assembly's frame, scene units. */
  readonly cg: THREE.Vector3;
  readonly patches: readonly THREE.Vector3[];
  private readonly model: CarAssembly;
  /** Turns the gearbox by a record; null while the car's drivetrain is not built: only the places are known then. */
  readonly driven: DrivePose | null;
  /** The body at rest, a record's first sample. */
  private readonly rests = new WeakMap<RoadRecord, RoadMoment>();
  private readonly turn = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly offset = new THREE.Vector3();
  private readonly point = new THREE.Vector3();
  private readonly gear = { phi: new Float64Array(0), lever: 'N', gear: 'N', clutch: 0 };

  constructor(model: CarAssembly, driven: DrivePose | null) {
    this.model = model;
    this.driven = driven;
    this.cg = toScene(cgPoint(model.car));
    const { wheelbaseM, trackFrontM, trackRearM } = model.car.body;
    this.patches = [
      toScene([0, trackFrontM / 2, 0]),
      toScene([0, -trackFrontM / 2, 0]),
      toScene([-wheelbaseM, trackRearM / 2, 0]),
      toScene([-wheelbaseM, -trackRearM / 2, 0]),
    ];
  }

  /** How far the front axle stands ahead of the centre of mass. */
  get frontAxle(): Metres {
    return (-this.cg.z / ROAD_UNIT) as Metres;
  }

  /** Where a point of the road stands in the scene, `at` metres along it, once the centre of mass has come `distance`. */
  roadZ(at: number, distance: number): SceneUnits {
    return (this.cg.z + (at - distance) * ROAD_UNIT) as SceneUnits;
  }

  /** Writes a moment of `record` into the car's frame and leans the car; `dt` is the time shown since the last one. */
  write(frame: CarFrame, record: RoadRecord, m: RoadMoment, dt: number): void {
    this.lean(record, m);
    this.model.group.rotation.copy(this.turn);
    this.model.group.position.copy(this.offset);
    const { front, rear } = frame.chassis;
    for (const wheel of [FL, FR, RL, RR]) {
      const axle = wheel < 2 ? front : rear;
      const side = wheel % 2;
      axle.travel[side] = m.travel[wheel]!;
      axle.spin[side] = m.angle[wheel]!;
      // The flat of the road under the patch, as the body sees it: as far down as the body rose there. What stands on
      // the road is the profile the tyre is pressed on (SceneRoad.setRun), read at the wheel's own place on it.
      (axle.roadLift ??= [0, 0])[side] = -this.riseNow(wheel) / ROAD_UNIT;
      (axle.roadX ??= [0, 0])[side] = m.distance + record.axleX[wheel < 2 ? 0 : 1];
    }
    const e = frame.engine;
    e.theta = m.crank * DEG_PER_RAD;
    e.rpm = m.rpm;
    e.load = m.throttle;
    e.running = true;
    e.held = false;
    e.dt = dt;
    const g = this.gear;
    g.phi = m.phi as Float64Array<ArrayBuffer>;
    g.gear = record.gears[m.gear] ?? 'N';
    g.lever = record.gears[m.lever] ?? 'N';
    g.clutch = m.clutch;
    if (this.driven) frame.gearbox = this.driven.update(g, dt as Seconds);
  }

  /** How far the body stands over its place at rest above a wheel's patch at a moment of `record`, scene units. */
  rise(record: RoadRecord, m: RoadMoment, wheel: number): SceneUnits {
    this.lean(record, m);
    return this.riseNow(wheel) as SceneUnits;
  }

  /** The car level on its wheels, its centre of mass `distance` metres along the road. */
  level(frame: CarFrame, distance = 0): void {
    this.model.group.position.set(0, 0, 0);
    this.model.group.rotation.set(0, 0, 0);
    for (const axle of [frame.chassis.front, frame.chassis.rear]) {
      axle.travel[0] = axle.travel[1] = 0;
      axle.roadLift = [0, 0];
      const x = distance + this.frontAxle - (axle === frame.chassis.rear ? this.model.car.body.wheelbaseM : 0);
      axle.roadX = [x, x];
    }
  }

  /** The turn and the shift of the car at a moment. */
  private lean(record: RoadRecord, m: RoadMoment): void {
    let rest = this.rests.get(record);
    if (!rest) this.rests.set(record, (rest = sampleRoad(record, 0 as Seconds, newRoadMoment(record))));
    this.turn.set(m.pitch - rest.pitch, m.yaw, m.roll - rest.roll, 'YXZ');
    this.offset.copy(this.cg).applyEuler(this.turn).negate().add(this.cg);
    this.offset.y += (m.heave - rest.heave) * ROAD_UNIT;
  }

  private riseNow(wheel: number): number {
    const at = this.patches[wheel]!;
    return this.point.copy(at).applyEuler(this.turn).y + this.offset.y - at.y;
  }
}
