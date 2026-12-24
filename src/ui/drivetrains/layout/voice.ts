// The sound of the layouts' pages (stage V10b): one PageSound for the page, whichever scene is on, at the site's volume
// and mute (sound-level.ts) and with one place to listen from. A scene with sound puts the controls into its action column (`...voiceColumn()` in
// actionColumnHtml), joins the column in mount(), and says every frame what its car sounds like: rig() for a rig stepped
// on this thread, motors() for the motors on its axles, knock() for the backlash of a replayed run. A scene that says
// nothing is silent. The page sends the frame after the scene has drawn it.

import { PageSound } from '../../../audio/page-sound.ts';
import type { PageSoundFrame } from '../../../audio/page-voice.ts';
import type { ListenPosition } from '../../../audio/synth.ts';
import type { MotorTones } from '../../../drivetrain/motor-sound.ts';
import { t } from '../../../i18n/t.ts';
import { Joules, Seconds } from '../../../shared/units.ts';
import type { SoundLevel } from '../../../shell/sound-level.ts';
import { newTyreSlip, tyreSlip, type TyreSlip } from '../../../vehicle/tyre-slip.ts';
import type { VehicleStep } from '../../../vehicle/vehicle-step.ts';
import { ActionColumn, type ActionColumnModel, type ActionHandlers } from '../../widgets/action-column.ts';

const PLACES: ReadonlyArray<readonly [ListenPosition, () => string]> = [
  ['exhaust', () => t('Біля авто')],
  ['bay', () => t('Під капотом')],
  ['cabin', () => t('У салоні')],
];

/** What a scene with sound adds to the model of its action column: the mute, the volume and where to listen from. */
export const voiceColumn = (): Pick<ActionColumnModel, 'sound' | 'extra'> => ({
  sound: true,
  extra: `<select class="dlp-listen" aria-label="${t('Звідки слухати')}" title="${t('Звідки слухати')}">${PLACES.map(([id, label]) => `<option value="${id}">${label()}</option>`).join('')}</select>`,
});

export class SceneVoice {
  readonly sound = new PageSound();
  private readonly columns: HTMLElement[] = [];
  private level!: SoundLevel;
  /** The visitor picked the place here: it stays, whatever the engine is heard from. */
  private picked = false;
  // What the scene said on this frame.
  private readonly slip: TyreSlip = newTyreSlip();
  private onRoad = false;
  private lashJ = 0;
  private pace = 1;
  private tones: readonly MotorTones[] = [];

  /** The site's volume and mute, for this sound and every column that joins after. */
  follow(level: SoundLevel): void {
    this.level = level;
    const apply = (): void => this.sound.setLevel(level.muted ? 0 : level.volume);
    level.onChange(apply);
    apply();
  }

  /** The action column `root` with voiceColumn()'s controls, worked by the page's sound. */
  join(root: HTMLElement, handlers: Pick<ActionHandlers, 'primary'>): ActionColumn {
    const column = new ActionColumn(root, handlers);
    column.follow(this.level);
    const places = root.querySelector<HTMLSelectElement>('.dlp-listen')!;
    places.addEventListener('change', () => {
      this.picked = true;
      this.setListen(places.value as ListenPosition);
    });
    // Any press in the column is a gesture the browser lets the sound start from.
    root.addEventListener('click', () => this.wake());
    this.columns.push(root);
    return column;
  }

  /** From a gesture: the sound may start. */
  wake(): void {
    this.sound.wake();
  }

  private setListen(listen: ListenPosition): void {
    this.sound.setListen(listen);
    // Every scene's column shows the same sound.
    for (const root of this.columns) root.querySelector<HTMLSelectElement>('.dlp-listen')!.value = listen;
  }

  /** M: mutes or lets through the scene's sound; false when the scene shown has none. */
  toggleMute(): boolean {
    if (!this.columns.some((root) => !root.hidden)) return false;
    this.wake();
    this.level.setMuted(!this.level.muted);
    return true;
  }

  /** The page came. Until the visitor picks a place here, it is heard from where the site's engine was last heard from. */
  enter(listen: ListenPosition | undefined): void {
    if (listen && !this.picked) this.setListen(listen);
    this.sound.pause(false);
  }

  leave(): void {
    // The voice waits with its last note: without this the visitor would hear it again on coming back.
    this.send(0);
    this.sound.pause(true);
  }

  // ---- What the scene's car sounds like now ----

  /** A rig on this thread: its tyres and the blows of its backlash. `pace`: the car's seconds per second on the page. */
  rig(vehicle: VehicleStep, pace: number): void {
    tyreSlip(vehicle.bus, this.slip);
    this.onRoad = true;
    this.pace = pace;
    this.knock(vehicle.solver.lashEnergy);
    vehicle.solver.lashEnergy = Joules(0);
    vehicle.solver.lashHits = 0;
  }

  /** The motors of the car (motorTones); heard at the real pace alone. */
  motors(tones: readonly MotorTones[], pace: number): void {
    this.tones = tones;
    this.pace = pace;
  }

  /** The backlash closed with this energy, J, since the last frame (knocksBetween for a replay). */
  knock(joules: number): void {
    this.lashJ += joules;
  }

  /** Sends what the scene said, and forgets it; `dt` 0, a page held still, is silent. */
  send(dt: number): void {
    const on = dt > 0;
    const frame: PageSoundFrame = { tyres: on && this.onRoad ? this.slip : null, motors: on ? this.tones : [], lashJ: Joules(on ? this.lashJ : 0), pace: this.pace, dt: Seconds(dt) };
    this.sound.send(frame);
    this.onRoad = false;
    this.lashJ = 0;
    this.tones = [];
  }
}
