// The right panel's tab 'Setup' on an engine of the catalogue (panels.ts): the switches the page already has, in one
// place a phone reaches as easily as a desktop. The dyno's own button, the systems layers, the force arrows, the
// exaggerated vibrations and the ways into the engine's cylinder and to the designer. Nothing here is computed anew: each switch works the same thing
// as its twin in the tool row, and the tab follows whatever the visitor changed there.

import type { LayerId } from '../../scene/systems/styles.ts';

export interface SettingsActions {
  layer(id: LayerId): void;
  forces(on: boolean): void;
  shake(on: boolean): void;
}

/** What is on now, as the page's own switches say. */
export interface SettingsState {
  layer(id: LayerId): boolean;
  forces: boolean;
  shake: boolean;
}

export class EngineSettings {
  readonly root: HTMLElement;
  private readonly layers: HTMLInputElement[];
  private readonly forces: HTMLInputElement;
  private readonly shake: HTMLInputElement;
  private readonly cylinder: HTMLAnchorElement;
  private readonly designer: HTMLAnchorElement;

  /** Works the tab of markup.ts (panelHtml) that is `root`. */
  constructor(root: HTMLElement, actions: SettingsActions) {
    this.root = root;
    this.layers = [...root.querySelectorAll<HTMLInputElement>('input[data-settings-layer]')];
    this.forces = root.querySelector<HTMLInputElement>('#settings-forces')!;
    this.shake = root.querySelector<HTMLInputElement>('#settings-shake')!;
    this.cylinder = root.querySelector<HTMLAnchorElement>('#settings-cylinder')!;
    this.designer = root.querySelector<HTMLAnchorElement>('#settings-designer')!;
    root.addEventListener('change', (event) => {
      const input = event.target as HTMLInputElement;
      const layer = input.dataset.settingsLayer as LayerId | undefined;
      if (layer) actions.layer(layer);
      else if (input === this.forces) actions.forces(input.checked);
      else if (input === this.shake) actions.shake(input.checked);
    });
  }

  /** Where the links lead from the engine shown; one without pistons has no cylinder to look into. */
  setEngine(id: string, rotary: boolean): void {
    this.designer.href = `#/designer/from/${id}`;
    this.cylinder.href = `#/cylinder/${id}`;
    this.cylinder.hidden = rotary;
  }

  /** Whether the tab is in sight: only then does it need to follow the page. */
  get shown(): boolean {
    return !this.root.hidden && !this.root.hasAttribute('data-section-away');
  }

  /** Brings the switches up to date with the page. Cheap: called each frame while the tab is in sight. */
  sync(state: SettingsState): void {
    for (const box of this.layers) {
      const on = state.layer(box.dataset.settingsLayer as LayerId);
      if (box.checked !== on) box.checked = on;
    }
    if (this.forces.checked !== state.forces) this.forces.checked = state.forces;
    if (this.shake.checked !== state.shake) this.shake.checked = state.shake;
  }
}
