// The keys of a pedal in focus, the same for the gas (pedal.ts) and for the brake and the clutch of every car's dash:
// ↑ and → press it a step further, ↓ and ← let it up a step, Home lets it go and End floors it. A foot pedal is also
// pressed for as long as Enter or Space is held on it, as its own key (B, C) does. The page's keys do not hear any of
// these: ↑ on the brake must not open the gas.

const STEP = 0.1;

/** Where a key puts a pedal that stands at `value`, 0–1 in steps of a tenth; null for a key that does not move it. */
export function pedalStep(key: string, value: number): number | null {
  const to = (v: number): number => Math.min(1, Math.max(0, Math.round(v * 10) / 10));
  switch (key) {
    case 'ArrowUp':
    case 'ArrowRight':
      return to(value + STEP);
    case 'ArrowDown':
    case 'ArrowLeft':
      return to(value - STEP);
    case 'Home':
      return 0;
    case 'End':
      return 1;
    default:
      return null;
  }
}

export interface FootPedalHost {
  /** Where the pedal stands now, 0–1. */
  value(): number;
  /** The arrows put the pedal here, and it stays. */
  set(value: number): void;
  /** Enter or Space went down on the pedal, or came up: as its own key. */
  hold(on: boolean): void;
}

/** Works the foot pedal `el` (role="slider") from the keyboard while it has focus. */
export function footPedalKeys(el: HTMLElement, host: FootPedalHost): void {
  let holding = false;
  const hold = (on: boolean): void => {
    if (on === holding) return;
    holding = on;
    host.hold(on);
  };
  el.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const press = event.key === 'Enter' || event.key === ' ';
    const to = press ? null : pedalStep(event.key, host.value());
    if (!press && to === null) return;
    event.preventDefault();
    event.stopPropagation();
    if (to !== null) {
      if (to !== host.value()) host.set(to);
    } else if (!event.repeat) hold(true);
  });
  el.addEventListener('keyup', (event) => {
    if (event.key === 'Enter' || event.key === ' ') hold(false);
  });
  // Focus gone with the key down, to another element or another window: the pedal comes up.
  el.addEventListener('blur', () => hold(false));
}
