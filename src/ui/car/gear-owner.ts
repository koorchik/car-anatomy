// Who shifts in «The drive»: one control «Gears» whose positions are the driver of the lap, the box (a dual-clutch one in
// its D) and the visitor. A car offers those it has: a manual on the lap the driver and the visitor, a dual-clutch box on
// the straight the box and the visitor, and a manual on the straight has nobody to choose from. The position is read from
// the load's own frame, so a gear the visitor picks moves the control by itself, on either thread.

import type { Drive } from '../../audio/drive.ts';
import { t } from '../../i18n/t.ts';
import { onSegment, setSegment } from '../../shell/segmented.ts';
import type { VehicleFrame } from '../../vehicle/vehicle-frame.ts';
import './gear-owner.css';

export type GearOwner = 'driver' | 'box' | 'you';

/** The positions a car has on this road, in their order; fewer than two leave nothing to choose. */
export function gearOwners(lap: boolean, dual: boolean): GearOwner[] {
  return [...(lap ? (['driver'] as const) : []), ...(dual ? (['box'] as const) : []), 'you'];
}

/** Who shifts now. */
export function gearOwner(v: Pick<VehicleFrame, 'lap' | 'dct'>): GearOwner {
  if (v.lap?.ownGears) return 'driver';
  return v.dct?.auto ? 'box' : 'you';
}

/** What the position does: the control's own heading, so a low dash has no line more for it. */
function says(owner: GearOwner, gears: number): string {
  if (owner === 'driver') return t('Передачі вмикає водій');
  if (owner === 'box') return t('Передачі вибирає коробка');
  return t('Передачі вмикаєш ти, 1–{n}', { n: String(gears) });
}

const NAMES: Record<GearOwner, () => string> = {
  driver: () => t('водій'),
  box: () => t('коробка (D)'),
  you: () => t('ти'),
};

export const gearOwnerHtml = (id: string): string =>
  `<div class="gear-owner" id="${id}" hidden><h3></h3><div class="segmented" role="group" aria-label="${t('Хто перемикає передачі')}"></div></div>`;

export class GearOwnerSwitch {
  private readonly el: HTMLElement;
  private readonly group: HTMLElement;
  private readonly heading: HTMLElement;
  private readonly drive: () => Drive | null;
  private owners: GearOwner[] = [];
  private gears = 0;
  private shown: GearOwner | null = null;

  constructor(el: HTMLElement, drive: () => Drive | null) {
    this.el = el;
    this.drive = drive;
    this.group = el.querySelector('.segmented')!;
    this.heading = el.querySelector('h3')!;
    onSegment(this.group, (owner) => this.pick(owner as GearOwner));
  }

  /** Another car, or another road under it: the load starts with the driver, or the box, on the gears. */
  setCar(lap: boolean, dual: boolean, gears: number): void {
    this.owners = gearOwners(lap, dual);
    this.gears = gears;
    this.el.hidden = this.owners.length < 2;
    this.group.innerHTML = this.owners.map((o) => `<button type="button" data-v="${o}" aria-pressed="false">${NAMES[o]()}</button>`).join('');
    this.shown = null;
    this.show(this.owners[0]!);
  }

  frame(v: VehicleFrame): void {
    this.show(gearOwner(v));
  }

  /** The visitor picked a gear. From the driver it takes the gears; from the box too once the car goes: the first one only sets a D off. */
  visitorShifts(v: VehicleFrame | null | undefined, forward: boolean): void {
    if (!v) return;
    const owner = gearOwner(v);
    if (owner === 'driver' || (owner === 'box' && forward && Math.abs(v.speed) > 1)) this.pick('you');
  }

  private pick(owner: GearOwner): void {
    const drive = this.drive();
    if (!drive) return;
    if (this.owners.includes('driver')) drive.loadCommand({ kind: 'vehicle', action: 'lapGears', driver: owner === 'driver' });
    if (this.owners.includes('box') && owner !== 'driver') drive.loadCommand({ kind: 'vehicle', action: 'dctAuto', on: owner === 'box' });
  }

  private show(owner: GearOwner): void {
    if (owner === this.shown) return;
    this.shown = owner;
    setSegment(this.group, owner);
    this.heading.textContent = says(owner, this.gears);
  }
}
