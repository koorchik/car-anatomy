// The drive modes of the scene of two cars (stage W10): a switch for each car that has modes, and beside it the same pedal in
// two modes of the car last switched (src/ui/drive-modes/pedal-pair.ts). The rigs of the scene stay in first with their
// engines at one speed, so of a mode they show the pedal and the clutch of the second axle; the shifts are the runs'.
// The modes chosen stay while the visitor walks through the pairs.

import { driveModesOfCar, type DriveMode, type DriveModeSet } from '../../../data/drive-modes.ts';
import { t } from '../../../i18n/t.ts';
import type { PairSide } from '../../../scene/driveline/pair-model.ts';
import { onSegment, setSegment } from '../../../shell/segmented.ts';
import { PedalPair } from '../../drive-modes/pedal-pair.ts';
import { modeButtonsHtml } from '../../drive-modes/words.ts';
import type { BodyCarId } from '../../../data/ids.ts';

export interface ModeCar {
  readonly id: BodyCarId;
  readonly name: string;
}

const SIDES: readonly PairSide[] = ['a', 'b'];

/** The two columns of the dash; both hidden for a pair without modes. */
export const modesHtml = (): string => `<section class="dash-col dlx-modes" id="dlx-modes" hidden>
      <h4>${t('Режим')}</h4>
      ${SIDES.map((side) => `<div class="dlx-mode-car" id="dlx-mode-${side}"><span class="dlx-mode-name"></span><div class="segmented" role="group"></div><span class="dlx-mode-none">${t('без режимів')}</span></div>`).join('')}
    </section>
    <section class="dash-col dlx-same" id="dlx-same" hidden></section>`;

/** The car whose modes are compared before the visitor has touched a switch: the one with more of them, the right one of equals. */
export function comparedSide(sets: Readonly<Record<PairSide, DriveModeSet | null>>): PairSide | null {
  const [a, b] = [sets.a?.modes.length ?? 0, sets.b?.modes.length ?? 0];
  return a || b ? (a > b ? 'a' : 'b') : null;
}

export class PairModes {
  readonly pedals: PedalPair;
  private readonly root: { modes: HTMLElement; same: HTMLElement; car: Record<PairSide, HTMLElement> };
  private readonly chosen = new Map<string, string>();
  private cars!: Record<PairSide, ModeCar>;
  private sets: Record<PairSide, DriveModeSet | null> = { a: null, b: null };
  private compared: PairSide | null = null;
  private away = false;

  /** `find`: an element of modesHtml in the page; `picked`: a car has another mode. */
  constructor(find: (id: string) => HTMLElement, picked: (side: PairSide) => void, reducedMotion: boolean) {
    this.root = { modes: find('dlx-modes'), same: find('dlx-same'), car: { a: find('dlx-mode-a'), b: find('dlx-mode-b') } };
    this.pedals = new PedalPair(reducedMotion);
    this.root.same.append(this.pedals.element);
    for (const side of SIDES) {
      onSegment(this.segment(side), (id) => {
        this.chosen.set(this.cars[side].id, id);
        this.compared = side;
        this.draw();
        picked(side);
      });
    }
  }

  setCars(cars: Record<PairSide, ModeCar>): void {
    this.cars = cars;
    this.sets = { a: driveModesOfCar(cars.a.id), b: driveModesOfCar(cars.b.id) };
    this.compared = comparedSide(this.sets);
    for (const side of SIDES) {
      const set = this.sets[side];
      const group = this.segment(side);
      group.innerHTML = set ? modeButtonsHtml(set, this.mode(side)!.id) : '';
      group.hidden = !set;
      group.setAttribute('aria-label', t('Режим {car}', { car: cars[side].name }));
      this.root.car[side].querySelector('.dlx-mode-name')!.textContent = cars[side].name;
      this.root.car[side].querySelector<HTMLElement>('.dlx-mode-none')!.hidden = !!set;
    }
    this.draw();
  }

  /** The mode a car is in: its own first one until the visitor picks another; null for a car without modes. */
  mode(side: PairSide): DriveMode | null {
    const set = this.sets[side];
    if (!set) return null;
    return set.modes.find((m) => m.id === this.chosen.get(this.cars[side].id)) ?? set.modes[0]!;
  }

  /** The two runs give their place in the dash to something else. */
  giveWay(away: boolean): void {
    if (away === this.away) return;
    this.away = away;
    this.root.same.hidden = away || !this.compared;
  }

  frame(dt: number): void {
    if (this.compared && !this.away) this.pedals.frame(dt);
  }

  private draw(): void {
    const { compared } = this;
    this.root.modes.hidden = !compared;
    this.root.same.hidden = this.away || !compared;
    for (const side of SIDES) if (this.sets[side]) setSegment(this.segment(side), this.mode(side)!.id);
    if (compared) this.pedals.show(this.cars[compared].id, this.cars[compared].name, this.sets[compared]!, this.mode(compared)!.id);
  }

  private segment(side: PairSide): HTMLElement {
    return this.root.car[side].querySelector<HTMLElement>('.segmented')!;
  }
}
