// One volume and one mute for the site (src/shell/sound-level.ts). There is one Drive behind every page, but each page
// used to keep a mute and a slider of its own: the sound muted while a car was driven stayed off on the next page,
// whose button said it was on, and the slider of one page did not know where another had left the volume. Here are the
// visitor's steps on the columns of two pages.

import { describe, expect, it, vi } from 'vitest';
import type { Drive } from '../src/audio/drive.ts';
import { buildEngine } from '../src/engine/kinematics.ts';
import { engineById } from '../src/data/engines.ts';
import { ActionColumn } from '../src/ui/widgets/action-column.ts';
import { standIns } from './audio-thread.ts';

standIns();
const { ShellAudio } = await import('../src/shell/audio-host.ts');
const { SceneVoice } = await import('../src/ui/drivetrains/layout/voice.ts');

/** The sound's button and slider of a page and the row they stand in, as far as ActionColumn works them. */
class Control {
  value = '0.8';
  innerHTML = '';
  readonly classList = { add: (): void => undefined, remove: (): void => undefined };
  private readonly pressed: Record<string, () => void> = {};
  private readonly attributes: Record<string, string> = {};
  addEventListener(type: string, listener: (event: unknown) => void): void {
    this.pressed[type] = () => listener({ target: this });
  }
  setAttribute(name: string, value: string): void {
    this.attributes[name] = value;
  }
  get muted(): boolean {
    return this.attributes['aria-pressed'] === 'true';
  }
  click(): void {
    this.pressed.click!();
  }
  slide(value: number): void {
    this.value = String(value);
    this.pressed.input!();
  }
}

function site(): { audio: InstanceType<typeof ShellAudio>; page: () => { button: Control; slider: Control } } {
  const audio = new ShellAudio();
  const page = (): { button: Control; slider: Control } => {
    const parts: Record<string, Control> = { '.action-primary': new Control(), '.action-mute': new Control(), '.action-volume': new Control(), '.action-sound': new Control() };
    const column = new ActionColumn({ querySelector: (s: string) => parts[s] } as unknown as HTMLElement, { primary: () => undefined });
    column.follow(audio.level);
    return { button: parts['.action-mute']!, slider: parts['.action-volume']! };
  };
  return { audio, page };
}

/** What the Drive was last told to play at. */
const heard = (drive: Drive): { volume: number; muted: boolean } => {
  const { volume, muted } = drive as unknown as { volume: number; muted: boolean };
  return { volume, muted };
};

describe('the sound of the site', () => {
  it('a mute pressed on one page is shown and undone on the next', () => {
    const { audio, page } = site();
    const drive = audio.drive(buildEngine(engineById('i4')!));
    const car = page();
    const engines = page();
    car.button.click();
    expect(heard(drive).muted).toBe(true);
    expect(engines.button.muted).toBe(true);
    engines.button.click();
    expect(heard(drive).muted).toBe(false);
    expect(car.button.muted).toBe(false);
  });

  it('a page opened later shows the volume another one set, and so does an engine first started after it', () => {
    const { audio, page } = site();
    page().slider.slide(0.3);
    const later = page();
    expect(Number(later.slider.value)).toBe(0.3);
    expect(heard(audio.drive(buildEngine(engineById('i4')!)))).toEqual({ volume: 0.3, muted: false });
  });

  it('a slider at nothing is a mute; the button brings back the volume it had', () => {
    const { audio, page } = site();
    const drive = audio.drive(buildEngine(engineById('i4')!));
    const { button, slider } = page();
    slider.slide(0.5);
    slider.slide(0);
    expect(button.muted).toBe(true);
    button.click();
    expect(heard(drive)).toEqual({ volume: 0.5, muted: false });
    expect(Number(slider.value)).toBe(0.5);
  });

  it('tells the Drive only of a change', () => {
    const { audio } = site();
    const drive = audio.drive(buildEngine(engineById('i4')!));
    const set = vi.spyOn(drive, 'setVolume');
    audio.level.setMuted(false);
    expect(set).not.toHaveBeenCalled();
    audio.level.setMuted(true);
    expect(set).toHaveBeenCalledTimes(1);
  });

  it('the drivetrain pages, whose sound is not the Drive\'s, keep to it too', () => {
    const { audio, page } = site();
    const engines = page();
    const voice = new SceneVoice();
    const heardAt = vi.spyOn(voice.sound, 'setLevel');
    voice.follow(audio.level);
    const parts: Record<string, Control> = { '.action-primary': new Control(), '.action-mute': new Control(), '.action-volume': new Control(), '.action-sound': new Control(), '.dlp-listen': new Control() };
    voice.join({ querySelector: (s: string) => parts[s], addEventListener: () => undefined, hidden: false } as unknown as HTMLElement, { primary: () => undefined });
    engines.slider.slide(0.4);
    expect(heardAt).toHaveBeenLastCalledWith(0.4);
    expect(Number(parts['.action-volume']!.value)).toBe(0.4);
    parts['.action-mute']!.click();
    expect(heardAt).toHaveBeenLastCalledWith(0);
    expect(engines.button.muted).toBe(true);
  });
});
