// The engine heard on the road of «How a car works»: in real time it follows the run shown through the lap replay's
// load (lap-trace-load.ts), which drives it as the car would, and idles while the car waits; slowed down it is silent,
// for a sound slowed down would be another engine's. Only for a visitor who has started it, here or on a step before.

import type { DriveBuild } from '../../car-designer/drive.ts';
import type { Drive } from '../../audio/drive.ts';
import type { Engine } from '../../engine/kinematics.ts';
import type { AudioHost } from '../../shell/section.ts';
import { newLapFollow } from '../../vehicle/lap-trace-follow.ts';
import { lapTraceSpec } from '../../vehicle/lap-trace-load.ts';
import { newRoadMoment, type RoadMoment, type RoadRecord } from '../../vehicle/road-record.ts';
import { roadFollow } from './road-readings.ts';

/** How often the load hears where the run is, ms: about the rate its regulator reads ahead at (lap-trace-load.ts). */
const EVERY_MS = 50;

export class RoadSound {
  private readonly audio: AudioHost;
  private readonly engine: Engine;
  private wanted: boolean | null = null;
  /** The site's engine while it is heard on the road. */
  private drive: Drive | null = null;
  private paused = false;
  /** The run's load is on the crank, and holds its revs now. */
  private loaded = false;
  private following = false;
  private sentAt = 0;
  private readonly follow = newLapFollow();
  private ahead: RoadMoment | null = null;

  constructor(audio: AudioHost, engine: Engine) {
    this.audio = audio;
    this.engine = engine;
  }

  /** The visitor's own choice, or the engine they started on a step before; off while another page has the site muted. */
  get on(): boolean {
    return !this.audio.level.muted && (this.wanted ?? this.audio.current?.wantsRunning ?? false);
  }

  /**
   * From the visitor's own gesture: a browser lets a sound start only out of one. Off the road (`here` false) the wish
   * is only kept: the engine starts with the first frame on it.
   */
  set(on: boolean, here: boolean): void {
    this.wanted = on;
    // The road's switch is its sound on and off: on, it is heard, whatever mute another page left.
    if (on) this.audio.level.setMuted(false);
    if (!on) this.leave();
    else if (here) this.start();
  }

  /** A frame: the run shown and its moment, or null while the car waits. */
  frame(car: DriveBuild | null, record: RoadRecord | null, m: RoadMoment | null, realTime: boolean): void {
    if (!this.on) return;
    if (!this.drive) this.start();
    const drive = this.drive!;
    if (this.paused === realTime) drive.pause((this.paused = !realTime));
    if (!realTime) return;
    if (!car || !record || !m) {
      if (!this.following) return;
      this.following = false;
      drive.setPedal(0);
      drive.loadCommand({ kind: 'lap-trace', action: 'off' });
      return;
    }
    if (!this.loaded) {
      this.loaded = true;
      drive.setTorqueMap(car.map);
      drive.setLoad(lapTraceSpec(car.map));
    }
    const now = performance.now();
    if (this.following && now - this.sentAt < EVERY_MS) return;
    this.following = true;
    this.sentAt = now;
    if (this.ahead?.row.length !== record.stride) this.ahead = newRoadMoment(record);
    const f = roadFollow(record, m, this.ahead, this.follow);
    drive.setPedal(f.throttle);
    drive.loadCommand({ kind: 'lap-trace', action: 'follow', rpm: f.rpm, rate: f.rate, throttle: f.throttle });
  }

  /** Off the road: the engine lets go of the run and is quiet, as the other steps have it. */
  leave(): void {
    const { drive } = this;
    if (!drive) return;
    this.drive = null;
    this.following = false;
    if (this.loaded) {
      this.loaded = false;
      drive.setLoad(null);
      drive.setTorqueMap(null);
    }
    drive.setPedal(0);
    this.audio.suspend();
  }

  private start(): void {
    if (this.drive) return;
    this.audio.resume();
    const drive = (this.drive = this.audio.drive(this.engine));
    this.paused = false;
    drive.setEngine(this.engine);
    drive.lock(null);
    if (drive.wantsRunning) return;
    void drive.ensureAudio().then(() => {
      // Switched off, or the road left, while the sound was starting.
      if (this.on && this.drive === drive) drive.start();
    });
  }
}
