// Steps 7 to 9 of «How a car works» on the road: the route's car goes through runs worked out whole beforehand
// (src/vehicle/route-runs.ts), and here one of them is played, in real time or slowed down, on the car the route has on
// its stage. What the picture and the card show is read off the record at the moment shown (road-readings.ts), so a run
// slowed eightfold is the same run, and one more press starts it from its beginning.
//
// The road appears under the car as step 7 comes and goes as step 9 is left. The car stays under the camera and the road
// moves, as in «the drive»; the hump and the marks of a stop are moved with it. A chunk of its own, brought while the
// visitor still reads step 6 (page.ts); the runs are worked out beside it, in a worker (road-runner.ts).

import { DrivePose } from '../../drivetrain/drive-pose.ts';
import type { CarAssembly, CarFrame } from '../../scene/car/assembly.ts';
import { focusOnly, LEFT_OUT_LAYER } from '../../scene/car/detail.ts';
import { HighlightOverlay } from '../../scene/car/highlight-overlay.ts';
import { ROAD_COLOURS, ROAD_UNIT, RoadRoom, SNOW_COLOURS } from '../../scene/car/road-look.ts';
import { RoadModel } from '../../scene/car/road-model.ts';
import { RoadPose } from '../../scene/car/road-pose.ts';
import { chalkMaterial, ChalkMark, humpGeometry, type LightTrace, PushArrows, stopMarks, traceMaterial, wheelTraces } from '../../scene/car/road-show.ts';
import { DRIVE_OVERLAY, LIGHT_TRACE, SUSPENSION_FORCE } from '../../scene/palette.ts';
import { IndependentAxleModel } from '../../scene/suspension/axle-model.ts';
import type { SectionContext } from '../../shell/section.ts';
import { type Joules, KmPerH, Metres, SceneUnits, Seconds } from '../../shared/units.ts';
import { pathRoads } from '../../suspension/road.ts';
import { newRoadMoment, roadDuration, sampleRoad, type RoadMoment, type RoadRecord } from '../../vehicle/road-record.ts';
import { HUMP_AT, HUMP_LENGTH } from '../../vehicle/route-runs.ts';
import { FL, RL } from '../../vehicle/wheel-bus.ts';
import * as THREE from 'three';
import { partsOf } from './places.ts';
import type { RouteCar } from './road-job.ts';
import type { RoadRuns } from './road-queue.ts';
import { Pace } from './live.ts';
import { carKmh, drivenKmh, lockedAt, runOf, startDistance, stopOf, stopShown, swingOf, timeAt, type StopRecord } from './road-readings.ts';
import { routeRuns } from './road-runner.ts';
import { RoadSound } from './road-sound.ts';
import { HUMP_FACTOR, newRoadReading, runKey, runsFor, type RoadChoice, type RoadReading, type RoadStepId, type RoadSurface, type RunKey } from './road-steps.ts';
import type { HowStepId } from './steps.ts';

/** Seconds the road takes to come out of the background under the car, and the last of a run it slows down in [our choice]. */
const APPEAR_S = 0.7;
const SETTLE_S = 0.5;
/**
 * The heat in one front disc at which it glows its brightest here [illustration: about what a stop from 50 km/h puts
 * there when no wheel locks. A real disc only grows warmer from it and does not glow].
 */
const GLOW_J = 40_000 as Joules;
/** The brightest glow, a share of a highlight's look: a disc is steel, brighter than the parts lit elsewhere. */
const GLOW = 1.35;
/** The light traces run beside the car, off the tyre's outer face; the body's above the hub's, scene units. */
const TRACE_AT = { outside: 0.5, body: 5.2 } as const;

/** The strut is glass here, so its tint is seen through twice: less of it than of a solid part's. */
const DAMPER_LIGHT = 0.6;

interface Playing {
  key: RunKey;
  record: RoadRecord;
  m: RoadMoment;
  /** The moment shown, and the one the playing began with. */
  t: Seconds;
  from: Seconds;
  /** The moment the whole car is over the hump, which slow motion has shown by then (HowRoad.hurry); null without one. */
  past: Seconds | null;
  stop: StopRecord | null;
  done: boolean;
}

export class HowRoad {
  readonly runs: RoadRuns<RouteCar>;
  reading: RoadReading = newRoadReading('tyre');
  private readonly ctx: SectionContext;
  private readonly model: CarAssembly;
  private readonly frameState: CarFrame;
  private readonly choice: RoadChoice;
  /** The gearbox's pose of a standing car, the scene's own. */
  private readonly standing: CarFrame['gearbox'];
  private pose: RoadPose | null = null;
  private readonly sound: RoadSound;
  private step: RoadStepId | null = null;
  private play: Playing | null = null;
  /** The run the visitor waits for. */
  private waited: RunKey | null = null;
  private readonly roads: Partial<Record<RoadSurface, RoadModel>> = {};
  /** What the road draws with, never on the stage: its shaders are made before step 7 and kept from step to step. */
  readonly look = new THREE.Group();
  /** What stands on the road, moved with it: the hump, the marks of a stop and the traces of light. */
  private readonly onRoad = new THREE.Group();
  private fixed: { key: string; mesh: THREE.Mesh } | null = null;
  private traces: LightTrace[] = [];
  private arrows: PushArrows | null = null;
  private chalk: ChalkMark | null = null;
  private heat: HighlightOverlay | null = null;
  private damperLight: HighlightOverlay | null = null;
  private shown = 0;
  /** The speed of the picture, a share of the real one, on its way to the one chosen. */
  private readonly pace = new Pace();
  /** Whose the speed over the hump is: the step's own, slow over it and real after it, or the visitor's. */
  private speed: 'slow' | 'real' | 'visitor' = 'slow';
  private readonly roadRoom = new RoadRoom();
  /** The run whose pose the idle picture has. */
  private posed = '';

  /**
   * `frameState`: what the scene shows its car by; `standing`: the gearbox of a standing car in it; the choice is the
   * page's own object and changes under the hand. `runs`: a test's own.
   */
  constructor(ctx: SectionContext, model: CarAssembly, frameState: CarFrame, standing: CarFrame['gearbox'], choice: RoadChoice, runs?: RoadRuns<RouteCar>) {
    this.ctx = ctx;
    this.model = model;
    this.frameState = frameState;
    this.choice = choice;
    this.standing = standing;
    this.runs = runs ?? routeRuns(ctx.idle);
    this.sound = new RoadSound(ctx.audio, model.engine);
    this.onRoad.name = 'how-road';
    const road = (this.roads.dry = new RoadModel(ROAD_COLOURS));
    road.setView(ctx.view.mode);
    // A shader depends on what the geometry has too: the road's own, and bare points as a mark's and a trace's.
    const points = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(9, 3));
    this.look.add(new THREE.Mesh((road.group.children[0] as THREE.Mesh).geometry, road.look.material), ...[chalkMaterial(), traceMaterial(LIGHT_TRACE.wheel)].map((m) => new THREE.Mesh(points, m)));
  }

  /** The runs a step of the route may want, worked out while it is read. */
  ready(id: HowStepId): void {
    this.runs.want(runsFor(id, this.choice), this.waited);
  }

  /** The page is left: nothing more is worked out until it is shown again. */
  rest(): void {
    this.waited = null;
    this.runs.want([]);
  }

  /** The road under the car at a step, or (null) the car off the road, as every other step has it. */
  show(step: RoadStepId | null): void {
    if (step === this.step) {
      this.relight();
      return;
    }
    const last = this.step;
    this.dropStep();
    this.step = step;
    if (!step) {
      if (last) this.offRoad();
      return;
    }
    this.reading = newRoadReading(step);
    this.speed = 'slow';
    if (!last) {
      this.shown = matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 0;
      this.ctx.stage.scene.add(this.onRoad);
    }
    if (step === 'tyre') {
      const tyre = this.mesh('susp.rear.tyre');
      this.chalk = new ChalkMark(tyre);
      this.arrows = new PushArrows(this.roadPose, SceneUnits(tyre.geometry.boundingBox!.max.x + 0.3));
      this.arrows.update(null, 0);
      this.model.group.parent?.add(this.arrows.group);
    } else if (step === 'brakes') {
      this.chalk = new ChalkMark(this.mesh('susp.front.tyre'));
    }
    this.relight();
    this.stand();
  }

  /** The choice has changed: the car waits at the start of its run again. */
  chosen(): void {
    if (!this.step) return;
    this.waited = null;
    this.ready(this.step);
    this.stand();
    this.relight();
  }

  /** Plays the run chosen from its start, as soon as it is worked out. */
  press(): void {
    if (!this.step) return;
    const key = runKey(this.step, this.choice);
    this.waited = key;
    if (this.step === 'spring' && this.speed === 'real' && this.ctx.time.mode === 'real') {
      this.ctx.time.open('slowdown', HUMP_FACTOR);
      this.speed = 'slow';
    }
    this.stand();
    if (this.runs.failed) {
      this.reading.state = 'failed';
      return;
    }
    this.reading.state = 'waiting';
    this.ready(this.step);
    this.begin();
  }

  /** The visitor lets the engine be heard this loud, or not. */
  setSound(on: boolean): void {
    this.sound.set(on, this.step !== null);
  }

  /** A frame of the road; true when it has posed the car. A car not `down` from the lift yet waits there, and its run with it. */
  frame(dt: number, down = true): boolean {
    const { step } = this;
    if (!step) return false;
    this.appear(dt);
    if (!down) {
      // It is posed again once it stands on the road.
      this.posed = '';
      return true;
    }
    if (this.waited) this.begin();
    if (this.runs.failed && this.reading.state === 'waiting') this.reading.state = 'failed';
    const { play } = this;
    if (!play || play.done) {
      // A run that has just been worked out: the car waits in the pose it will start in.
      if (!play) this.poseStart();
      this.sound.frame(this.runs.car, null, null, this.realTime);
      return true;
    }
    const end = roadDuration(play.record);
    // Out of the run gently: a car that is still going is not cut off at a stroke.
    const rate = Math.min(1, Math.max(0.08, (end - play.t) / SETTLE_S));
    this.hurry(play);
    const shown = dt * this.pace.toward(this.ctx.time.factor, dt) * rate;
    play.t = Seconds(Math.min(end, play.t + shown));
    play.done = end - play.t < 0.005;
    this.draw(play, shown);
    this.read(play);
    this.sound.frame(this.runs.car, play.done ? null : play.record, play.m, this.realTime);
    return true;
  }

  /**
   * The hump is over in half a second, and an eighth of its speed shows how the wheel climbs it. The body then rocks for
   * seconds, and so slowed down it would seem to stand still: past the hump the run goes on in real time. A visitor who
   * has chosen a speed of their own keeps it.
   */
  private hurry({ t, past }: Playing): void {
    const { time } = this.ctx;
    if (this.step !== 'spring' || past === null) return;
    if (this.speed === 'real' && time.mode !== 'real') this.speed = 'visitor';
    if (this.speed !== 'slow' || t < past || time.mode !== 'slowdown' || time.factor !== HUMP_FACTOR) return;
    if (time.open('real')) this.speed = 'real';
  }

  /** The step's own lights and ghosts have just been laid on again (scene.ts): the road's own over them. */
  relight(): void {
    this.damperLight?.dispose();
    this.damperLight = null;
    this.heat?.dispose();
    this.heat = null;
    const { step } = this;
    this.setDampers(step !== 'spring' || this.choice.dampers);
    if (step === 'brakes') {
      const discs = partsOf(this.model, { keys: ['susp.front.brake-disc'] });
      this.heat = new HighlightOverlay(discs, DRIVE_OVERLAY.heat);
      this.glow();
    }
    if (step) for (const road of Object.values(this.roads)) road.setView(this.ctx.view.mode);
  }

  dispose(): void {
    this.show(null);
    for (const road of Object.values(this.roads)) road.dispose();
    for (const mesh of this.look.children) ((mesh as THREE.Mesh).material as THREE.Material).dispose();
    this.sound.set(false, false);
  }

  /** What stands on the road in the scene, for the test. */
  get road(): { group: THREE.Group; hump: THREE.Mesh | null; arrows: PushArrows | null; pose: RoadPose } {
    return { group: this.onRoad, hump: this.fixed?.mesh ?? null, arrows: this.arrows, pose: this.roadPose };
  }

  /** The play now, for checks. */
  get playing(): Readonly<Playing> | null {
    return this.play;
  }

  private get realTime(): boolean {
    return this.ctx.time.mode === 'real' && !this.ctx.time.frozen;
  }

  /** The pose needs the drivetrain's core only to turn the gearbox; the places it knows come from the car itself. */
  private get roadPose(): RoadPose {
    const car = this.runs.car;
    if (car && this.pose?.driven) return this.pose;
    if (!car && this.pose) return this.pose;
    const driven = car ? new DrivePose(this.model.gearboxModel.box, car.spec.drivetrain, car.box) : null;
    return (this.pose = new RoadPose(this.model, driven));
  }

  /** The left one of the tyres of an axle. */
  private mesh(key: string): THREE.Mesh {
    return partsOf(this.model, { keys: [key], pick: 'left' })[0]!.mesh;
  }

  /** Starts the run the visitor waits for once it is there. */
  private begin(): void {
    const key = this.waited;
    const record = key && this.runs.get(key);
    if (!key || !record) return;
    this.waited = null;
    const previous = this.reading.stop ?? this.reading.previous;
    this.setUp(key, record);
    this.reading = { ...newRoadReading(this.step!), state: 'playing', previous };
    // At an eighth of its speed the body's slow swinging does not show beside the car: the card draws all of it at once.
    if (this.step === 'spring') this.reading.swing = swingOf(record, this.play!.from, (m) => Metres(this.roadPose.rise(record, m, FL) / ROAD_UNIT));
  }

  /** A run ready to play, at the moment its playing starts. */
  private setUp(key: RunKey, record: RoadRecord): void {
    const run = runOf(key);
    const m = newRoadMoment(record);
    const from = timeAt(record, startDistance(run, this.roadPose.frontAxle), m);
    const stop = this.step === 'brakes' ? stopOf(record) : null;
    const rearAxle = Metres(this.roadPose.frontAxle - this.model.car.body.wheelbaseM);
    const past = this.step === 'spring' ? timeAt(record, Metres(HUMP_AT + HUMP_LENGTH - rearAxle), m) : null;
    this.play = { key, record, m, t: from, from, past, stop, done: false };
    this.pace.value = this.ctx.time.factor;
    this.dropTraces();
    if (this.step === 'spring') {
      const p = this.roadPose.patches[FL]!;
      const tyre = this.mesh('susp.front.tyre');
      const box = new THREE.Box3().setFromObject(tyre);
      this.traces = wheelTraces(record, from, this.roadPose, FL, { x: box.max.x + TRACE_AT.outside, hub: tyre.geometry.boundingBox!.max.y + p.y, body: TRACE_AT.body });
      this.onRoad.add(...this.traces.map((t) => t.mesh));
    }
    this.placeFixed(stop);
    this.draw(this.play, 0);
  }

  /** The car stands at the start of the run chosen: on its wheels until the run is there, then as the run has it. */
  private stand(): void {
    // The stop made last stays beside the next attempt.
    const { stop, previous } = this.reading;
    this.play = null;
    this.posed = '';
    this.dropTraces();
    this.reading = { ...newRoadReading(this.step!), previous: stop ?? previous };
    this.arrows?.update(null, 0);
    this.chalk?.turn(0);
    this.glow();
    this.ctx.time.clock(null);
    this.placeFixed(null);
    this.poseStart();
    this.model.update(this.frameState);
  }

  /** The car waiting: where the run chosen starts, with its hump ahead already. */
  private poseStart(): void {
    const key = runKey(this.step!, this.choice);
    const record = this.runs.get(key);
    const now = `${key} ${record ? 'ready' : 'waits'}`;
    if (now === this.posed) return;
    this.posed = now;
    const pose = this.roadPose;
    const run = runOf(key);
    const distance = startDistance(run, pose.frontAxle);
    if (record) {
      const m = newRoadMoment(record);
      sampleRoad(record, timeAt(record, distance, m), m);
      pose.write(this.frameState, record, m, 0);
    } else {
      pose.level(this.frameState, distance);
      this.frameState.gearbox = this.standing;
    }
    this.setProfile(run);
    this.moveRoad(distance, 0);
    this.model.update(this.frameState);
  }

  private draw(play: Playing, shown: number): void {
    const { record, m } = play;
    sampleRoad(record, play.t, m);
    this.roadPose.write(this.frameState, record, m, shown);
    this.model.update(this.frameState);
    this.moveRoad(m.distance, m.y);
    this.arrows?.update(m, shown || 1);
    // A picture slowed down is taken as much sooner: the mark is as long as what the eye sees turn.
    this.chalk?.turn(m.omega[this.step === 'tyre' ? RL : FL]! * this.pace.value);
    for (const trace of this.traces) trace.show(play.t);
    this.glow(m.brakeJ[FL]! as Joules);
  }

  private read(play: Playing): void {
    const { m, record, stop } = play;
    const r = this.reading;
    r.state = play.done ? 'done' : 'playing';
    r.car = carKmh(m);
    r.wheel = drivenKmh(record, m);
    r.played = (play.t - play.from) / (roadDuration(record) - play.from);
    if (stop) {
      r.locked = lockedAt(record, m);
      r.braked = m.brake > 0 ? Metres(Math.min(m.distance - stop.from, stop.metres ?? Infinity)) : null;
      if (!r.stop && record.stop && play.t >= record.stop.t) {
        r.stop = stopShown(stop, this.choice.pedal, this.choice.surface);
        r.car = KmPerH(0);
      }
      if (r.stop) r.braked = r.stop.metres;
    }
    this.ctx.time.clock(play.t - play.from);
  }

  /** The disc by the heat its brake has taken. */
  private glow(heat = (this.play?.m.brakeJ[FL] ?? 0) as Joules): void {
    this.heat?.setStrength(Math.min(1, heat / GLOW_J) * GLOW);
  }

  /** The road and what stands on it, under a car that has come that far. */
  private moveRoad(distance: number, y: number): void {
    const road = this.surfaceRoad();
    road.setDistance(distance, y);
    this.onRoad.position.set(-y * ROAD_UNIT, 0, this.roadPose.roadZ(0, distance));
  }

  /** The road of the surface chosen, on the stage in the place of the other one. */
  private surfaceRoad(): RoadModel {
    const surface = this.surface;
    let road = this.roads[surface];
    if (!road) {
      road = this.roads[surface] = new RoadModel(surface === 'snow' ? SNOW_COLOURS : ROAD_COLOURS);
      road.setView(this.ctx.view.mode);
    }
    if (!road.group.parent) {
      for (const other of Object.values(this.roads)) other.group.removeFromParent();
      this.ctx.stage.scene.add(road.group);
    }
    return road;
  }

  private get surface(): RoadSurface {
    return this.step === 'spring' ? 'dry' : this.choice.surface;
  }

  private appear(dt: number): void {
    this.shown = Math.min(1, this.shown + dt / APPEAR_S);
    const road = this.surfaceRoad();
    road.look.setShown(this.shown);
    const fits = this.roadRoom.check(this.model.group, this.ctx.view.mode, this.ctx.stage.shadows);
    road.group.visible = fits;
    this.onRoad.visible = fits;
  }

  /** The hump of the step's run, or the marks of its stop; `stop` null: none until the brake's record is there. */
  private placeFixed(stop: StopRecord | null): void {
    const step = this.step;
    const previous = this.reading.previous ?? this.reading.stop;
    const key = step === 'spring' ? 'hump' : step === 'brakes' && stop ? `stop ${stop.from} ${stop.metres} ${previous?.metres} ${this.surface}` : '';
    if (this.fixed?.key === key) return;
    if (this.fixed) {
      this.fixed.mesh.removeFromParent();
      this.fixed.mesh.geometry.dispose();
      this.fixed = null;
    }
    if (!key) return;
    // The front axle is where the eye is on this step, and the marks are measured from it.
    const geometry = stop
      ? stopMarks(Metres(stop.from + this.roadPose.frontAxle), Metres((stop.metres ?? 0) + 5), previous?.metres ?? null, this.surface === 'snow')
      : humpGeometry(runOf(runKey('spring', this.choice)).paths)!;
    const mesh = this.surfaceRoad().look.mesh(geometry);
    mesh.name = key.split(' ')[0]!;
    this.fixed = { key, mesh };
    this.onRoad.add(mesh);
  }

  /** The profile of the road the tyres are pressed on. */
  private setProfile(run: ReturnType<typeof runOf> | null): void {
    const paths = run?.paths ? pathRoads(run.paths) : null;
    for (const axle of [this.model.chassisModel.front, this.model.chassisModel.rear]) {
      if (!(axle instanceof IndependentAxleModel)) continue;
      axle.left.setRoad(paths?.left ?? null);
      axle.right.setRoad(paths?.right ?? null);
    }
  }

  /**
   * The damper lit in its own colour, or taken away: its rod, its piston and its oil go, as if it had lost them, and the
   * empty strut stays, for the wheel hangs on it.
   */
  private setDampers(on: boolean): void {
    const inner = partsOf(this.model, { keys: ['susp.front.damper-rod', 'susp.front.damper-piston', 'susp.front.damper-oil'] });
    for (const { mesh } of inner) {
      // Back on only what this took away: the overview's own detail uses the same layer (detail.ts).
      if (!on && mesh.layers.isEnabled(0)) {
        mesh.layers.set(LEFT_OUT_LAYER);
        mesh.userData.takenAway = true;
      } else if (on && mesh.userData.takenAway) {
        // On another step the overview's detail has already said whether the inner parts are drawn.
        if (this.step === 'spring' || !focusOnly(mesh.userData.part as string)) mesh.layers.set(0);
        mesh.userData.takenAway = false;
      }
    }
    if (on && this.step === 'spring') {
      const lit = partsOf(this.model, { keys: ['susp.front.strut', 'susp.front.damper-rod'], pick: 'left' });
      this.damperLight = new HighlightOverlay(lit, SUSPENSION_FORCE.damper);
      this.damperLight.setStrength(DAMPER_LIGHT);
    }
  }

  private dropTraces(): void {
    for (const trace of this.traces) trace.dispose();
    this.traces = [];
  }

  private dropStep(): void {
    this.waited = null;
    this.play = null;
    this.dropTraces();
    this.chalk?.dispose();
    this.arrows?.group.removeFromParent();
    this.arrows?.dispose();
    this.chalk = this.arrows = null;
    this.posed = '';
  }

  /** The car on the floor of the stage again, as the other steps have it. */
  private offRoad(): void {
    this.relight();
    this.placeFixed(null);
    this.setProfile(null);
    this.roadPose.level(this.frameState);
    this.frameState.gearbox = this.standing;
    this.model.update(this.frameState);
    this.onRoad.removeFromParent();
    for (const road of Object.values(this.roads)) road.group.removeFromParent();
    this.ctx.time.clock(null);
    this.sound.leave();
  }
}
