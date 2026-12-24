// What a step of a demonstration does with a scene: the brakes it puts on the page and the controls it sets over the car as
// made, and what a hand would press then. Types alone, for the scenes and the steps lie in chunks of their own.

import type { BrakeDesign } from '../../brake-designer/design.ts';
import type { AbsStretch } from './abs-playback.ts';
import type { AbsSetup } from './abs-setup.ts';
import type { EspSetup } from './esp-setup.ts';
import type { HeatSetup } from './heat-setup.ts';
import type { PressSetup } from './press-setup.ts';
import type { BrakeSetup } from './setup.ts';

/** What a step changes on the brakes of the page; none, and the car is as made. */
interface Worn {
  readonly brakes?: (made: BrakeDesign) => BrakeDesign;
}

export type DemoAct = Worn &
  (
    /** The brakes held by the button, or the event 'Flat out'. */
    | { readonly scene: 'balance'; readonly setup: Partial<BrakeSetup>; readonly does: 'hold' | 'flat-out' }
    /** The foot that asks the sound brakes for 1 g. */
    | { readonly scene: 'press'; readonly setup: Partial<PressSetup> }
    | { readonly scene: 'abs'; readonly setup: Partial<AbsSetup>; readonly stretch: AbsStretch }
    /** The run from its start to its end. */
    | { readonly scene: 'esp'; readonly setup: Partial<EspSetup> }
    /** From the start of the run, from so many laps before its end, or from the halt; `on` goes on past the halt by itself, `edge` looks along the disc. */
    | { readonly scene: 'heat'; readonly setup: Partial<HeatSetup>; readonly from: 'start' | 'stand' | { readonly lapsLeft: number }; readonly on?: boolean; readonly edge?: boolean }
  );
