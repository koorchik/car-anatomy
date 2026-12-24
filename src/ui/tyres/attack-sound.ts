// The engine on the laps against the clock, as the car's own lap has it (src/ui/car/lap-mode.ts): the lap's revs and
// throttle through the lap-trace load, so that an engine with a boost keeps it. Fetched when the sound is first asked
// for: the engine and its torque map are most of a section.

import { engineById } from '../../data/engines.ts';
import { catalogueTorqueMap } from '../../designer/torque-map.ts';
import { buildEngine, type Engine } from '../../engine/kinematics.ts';
import type { EngineTorqueMap } from '../../engine/torque-map.ts';
import type { AudioHost } from '../../shell/section.ts';
import type { Seconds } from '../../shared/units.ts';
import { lapFollowAt, newLapFollow } from '../../vehicle/lap-trace-follow.ts';
import { lapTraceSpec } from '../../vehicle/lap-trace-load.ts';
import type { LapTrace } from '../../vehicle/lap.ts';

/** Real milliseconds between two commands to the engine. */
const EVERY_MS = 50;

export class AttackSound {
  private readonly audio: AudioHost;
  private readonly engine: Engine;
  private readonly map: EngineTorqueMap;
  private readonly follow = newLapFollow();
  private held = false;
  private idling = false;
  private last = -Infinity;

  constructor(audio: AudioHost, engineId: string) {
    this.audio = audio;
    const spec = engineById(engineId)!;
    this.engine = buildEngine(spec);
    this.map = catalogueTorqueMap(spec);
  }

  /** Lets the browser start the sound; to be called under the visitor's own press. */
  wake(): void {
    void this.audio.drive(this.engine).ensureAudio();
  }

  /** The engine at this moment of the lap, or at idle while the car stands; `wanted` is asked again once the audio is up. */
  play(trace: LapTrace, time: Seconds, moving: boolean, now: number, wanted: () => boolean): void {
    if (moving ? now - this.last < EVERY_MS : this.idling) return;
    this.last = now;
    this.idling = !moving;
    const drive = this.audio.drive(this.engine);
    if (!this.held) {
      this.held = true;
      drive.setEngine(this.engine);
      drive.lock(null);
      drive.setTorqueMap(this.map);
      drive.setLoad(lapTraceSpec(this.map));
    }
    const { state } = drive.snapshot();
    if (!drive.wantsRunning || state === 'off' || state === 'stopping') void drive.startWhenReady(wanted);
    if (!moving) {
      drive.loadCommand({ kind: 'lap-trace', action: 'off' });
      drive.setPedal(0);
      return;
    }
    lapFollowAt(trace, time, this.follow);
    drive.setPedal(this.follow.throttle);
    drive.loadCommand({ kind: 'lap-trace', action: 'follow', rpm: this.follow.rpm, rate: this.follow.rate, throttle: this.follow.throttle });
  }

  /** The engine off and out of the lap's hands. */
  stop(): void {
    this.idling = false;
    this.last = -Infinity;
    const drive = this.audio.current;
    if (!drive || !this.held) return;
    this.held = false;
    drive.setLoad(null);
    drive.setTorqueMap(null);
    drive.setPedal(0);
    drive.stop();
  }
}
