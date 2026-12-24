// The one Drive of the site (AudioHost in section.ts). Sound starts after the visitor's first gesture, as it always
// has. The volume and the mute are the site's, not a page's (sound-level.ts). A change of section hands the next one the
// Drive with no load and the engine off (the plan of the whole car, sound: one Drive).

import { Drive, type DriveSnapshot } from '../audio/drive.ts';
import type { Engine } from '../engine/kinematics.ts';
import type { Seconds } from '../shared/units.ts';
import type { AudioHost } from './section.ts';
import { SoundLevel } from './sound-level.ts';

export class ShellAudio implements AudioHost {
  current: Drive | null = null;
  snapshot: DriveSnapshot | null = null;
  readonly level = new SoundLevel();
  /** Silenced for the section shown (suspend), until the next change of section. */
  private suspended = false;

  constructor() {
    this.level.onChange(() => this.current?.setVolume(this.level.volume, this.level.muted));
  }

  drive(engine: Engine): Drive {
    if (!this.current) {
      this.current = new Drive(engine);
      this.current.setVolume(this.level.volume, this.level.muted);
    }
    if (this.suspended) this.current.pause(true);
    return this.current;
  }

  suspend(): void {
    if (this.suspended) return;
    this.release();
    this.suspended = true;
    // Off now rather than running down: the run-down would wait with the audio thread and play on coming back.
    this.current?.halt();
    this.current?.pause(true);
  }

  resume(): void {
    if (!this.suspended) return;
    this.suspended = false;
    this.current?.pause(false);
  }

  /**
   * Between two sections, after the one left has let go: the load comes off, the throttle closes, the crank is free and
   * the engine stops, so a new section starts from a quiet engine whatever the last one left on it. A suspended sound
   * comes back here.
   */
  release(): void {
    const drive = this.current;
    const suspended = this.suspended;
    this.suspended = false;
    if (!drive) return;
    if (suspended) drive.pause(false);
    drive.setLoad(null);
    drive.setPedal(0);
    drive.lock(null);
    drive.stop();
  }

  /** Once a frame, before the section's frame. A page held still reads the engine without moving it on. */
  tick(dt: number, held: boolean): void {
    const drive = this.current;
    if (drive) this.snapshot = held || this.suspended ? drive.snapshot() : drive.tick(dt as Seconds);
  }
}
