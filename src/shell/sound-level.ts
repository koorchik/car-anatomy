// The site's one volume and mute (AudioHost.level). There is one engine to hear on the site (audio-host.ts), so there is
// one level to hear it at: a mute pressed on one page holds on the next, and every page's sound button and slider show
// it. A page changes it here and draws from it; only the audio host hands it to the Drive.

export class SoundLevel {
  private level = 0.8;
  private off = false;
  /** The last volume that could be heard: what the sound comes back at after the slider was moved to nothing. */
  private audible = 0.8;
  private readonly listeners: Array<() => void> = [];

  /** 0–1. */
  get volume(): number {
    return this.level;
  }

  get muted(): boolean {
    return this.off;
  }

  /** The slider: moved to nothing it is a mute, moved from there the sound is back. */
  setVolume(volume: number): void {
    this.set(volume, volume === 0);
  }

  setMuted(muted: boolean): void {
    this.set(!muted && this.level === 0 ? this.audible : this.level, muted);
  }

  /** Called after every change, whichever page made it. */
  onChange(listener: () => void): void {
    this.listeners.push(listener);
  }

  private set(volume: number, muted: boolean): void {
    if (volume === this.level && muted === this.off) return;
    this.level = volume;
    if (volume > 0) this.audible = volume;
    this.off = muted;
    for (const listener of this.listeners) listener();
  }
}
