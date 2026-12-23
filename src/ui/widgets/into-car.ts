// The way of a designed part into the car, the same in every part's designer (engine, gearbox, drivetrain, suspension):
//   - "Put in the car" is the page's primary action, first under the title, wherever the visitor came from: the part
//     goes into the kept build, or starts one (store.ts), and the car builder opens with it;
//   - a part opened from the builder (`ret=car`) is kept apart from the visitor's own last design (unit-store.ts);
//   - "← To the car builder" with changes nobody put in asks first, in a status card: put them in, or go back without.
//
// A designer makes one of these, calls enter() once an address's design is shown, edited() after every change and
// write() with its address a moment later, leaves with leave(), and spreads title() into what it says to the TitleBlock.

import { BACK_TO_BUILD, cameFromCar, putInCar, type CarUnit } from '../../car-designer/store.ts';
import { keepOwnDesign, keepUnitForCar, ownDesign, unitForCar, type UnitKind } from '../../car-designer/unit-store.ts';
import { t } from '../../i18n/t.ts';
import { router, type RouteTarget } from '../../shell/router.ts';
import type { Route } from '../../shell/routes.ts';
import type { StatusCard } from '../../shell/section.ts';
import type { PageAction, TitleState } from '../../shell/title-block.ts';
import { DESIGNER_WORDS } from './designer-actions.ts';

export interface PartPage {
  kind: UnitKind;
  /** The section's status card the question stands in. */
  card(): StatusCard;
  /** The design shown, as its link code. */
  code(): string;
  /** The part to put in; null when the builder has no car for it. */
  unit(): CarUnit | null;
  /** Writes the address of the design shown now, and drops the page's own pending write, which would land over the builder's. */
  settle(): void;
}

/** "Put in the car" as every part's designer offers it. */
export const putInCarAction = (run: () => void): PageAction => ({ key: 'put-in-car', label: DESIGNER_WORDS.putInCar(), primary: true, run });

export class IntoCar {
  private readonly page: PartPage;
  /** The part shown is the car's: the address it was opened at said so. */
  private forCar = false;
  private question: StatusCard | null = null;
  /** The design the question on the page is about. */
  private asked: string | null = null;
  /** The design changed since it was last kept. */
  private unkept = false;

  constructor(page: PartPage) {
    this.page = page;
  }

  /** The code of the design an address without one opens: the car's part on the way from the builder, else the visitor's own. */
  static savedCode(kind: UnitKind, route: Pick<Route, 'query'>): string | null {
    return (cameFromCar(route) ? unitForCar(kind)?.now : null) ?? ownDesign(kind);
  }

  /** An address of the page is open and its design shown. The same part again (a reload) keeps what it was opened with. */
  enter(route: Pick<Route, 'query'>): void {
    this.forCar = cameFromCar(route);
    this.ask(false);
    if (!this.forCar) return;
    const code = this.page.code();
    if (unitForCar(this.page.kind)?.now !== code) keepUnitForCar(this.page.kind, { opened: code, now: code });
  }

  /** The page shows the design anew, already the new one: a question about another goes. A page may call it when only its figures came. */
  edited(): void {
    this.unkept = true;
    if (this.asked !== null && this.asked !== this.page.code()) this.ask(false);
  }

  /** Keeps the design shown between visits: the car's part apart from the visitor's own. */
  keep(): void {
    this.unkept = false;
    const code = this.page.code();
    if (this.forCar) keepUnitForCar(this.page.kind, { opened: unitForCar(this.page.kind)?.opened ?? code, now: code });
    else keepOwnDesign(this.page.kind, code);
  }

  /** The page's delayed write: its address, and the design kept. A page being left keeps the design alone: the address is another's. */
  write(address: RouteTarget): void {
    const now = router.current;
    if (now.section === address.section && now.page === address.page) router.replace(address);
    this.keep();
  }

  /** The page goes. A change made right before it, which the page's delayed write has not kept yet, is kept now. */
  leave(): void {
    if (this.unkept) this.keep();
    this.ask(false);
  }

  /** The page's primary action, or none where the builder has no car for the part. */
  actions(): PageAction[] {
    return this.page.unit() ? [putInCarAction(() => this.put())] : [];
  }

  /** What the page adds to its TitleState besides its actions. */
  title(): Pick<TitleState, 'wayBack'> {
    return this.forCar ? { wayBack: () => this.wayBack() } : {};
  }

  put(): void {
    const unit = this.page.unit();
    if (!unit) return;
    // The address goes in now, so Back brings the part as left.
    this.page.settle();
    this.keep();
    if (this.forCar) keepUnitForCar(this.page.kind, null);
    putInCar(unit);
    router.push(BACK_TO_BUILD);
  }

  /** Whether the way back waits for an answer: the part is not the one it was opened with. */
  private wayBack(): boolean {
    if (this.page.code() === unitForCar(this.page.kind)?.opened) return false;
    this.ask(true);
    return true;
  }

  private ask(on: boolean): void {
    this.asked = on ? this.page.code() : null;
    if (!on && !this.question) return;
    const card = (this.question ??= this.page.card());
    if (on) {
      const fits = this.page.unit() !== null;
      card.set({
        title: t('Зміни ще не в авто'),
        text: fits ? t('Поставити змінену деталь у збірку чи повернутися до неї, як була?') : t('У конструкторі авто для цієї деталі немає авто, тож зміни туди не потраплять.'),
        tone: 'warn',
        actions: [
          ...(fits ? [{ key: 'put', label: t('Поставити змінене'), primary: true, run: () => this.put() }] : []),
          {
            key: 'back',
            label: t('Повернутися без змін'),
            run: () => {
              this.page.settle();
              this.keep();
              router.push(BACK_TO_BUILD);
            },
          },
        ],
      });
    }
    card.show(on);
    // The answer is a key away: the card opens far from the link that asked.
    if (on) card.el.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
  }
}
