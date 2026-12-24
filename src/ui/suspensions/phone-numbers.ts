// The scenes' columns of numbers in the left panel 'Performance' on a phone (the plan of one layout, Dash and LeftPanel):
// there the dash keeps one height and scrolls sideways, and a column of five numbers would make it too tall or too
// small to read. On a desktop each column goes back into its dash at the place it came from. The columns keep their
// ids, so the scenes write them wherever they stand.

export class PhoneNumbers {
  private readonly box: HTMLElement;
  private readonly columns: Array<{ column: HTMLElement; dash: HTMLElement; anchor: Comment }> = [];

  private small = false;

  /** `box` is the left panel's body. */
  constructor(box: HTMLElement) {
    this.box = box;
  }

  /** Takes in a scene's dash, with at most one `.susp-dash-numbers`, once its columns are there. */
  add(dash: HTMLElement): void {
    const column = dash.querySelector<HTMLElement>(':scope > .susp-dash-numbers');
    if (!column) return;
    const anchor = document.createComment('numbers');
    column.before(anchor);
    this.columns.push({ column, dash, anchor });
    this.place(this.small);
  }

  /** Puts the columns into the panel on a phone and back into their dashes otherwise. */
  place(small: boolean): void {
    this.small = small;
    for (const { column, anchor } of this.columns) {
      if (small && column.parentElement !== this.box) this.box.append(column);
      else if (!small && column.parentElement === this.box) anchor.after(column);
    }
    this.sync();
  }

  /** In the panel only the column of the dash shown is seen. */
  sync(): void {
    for (const { column, dash } of this.columns) column.hidden = column.parentElement === this.box && dash.hidden;
  }
}
