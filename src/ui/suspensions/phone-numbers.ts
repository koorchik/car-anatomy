// The scenes' columns of numbers in the left panel 'Performance' on a phone (the plan of one layout, Dash and LeftPanel):
// there the dash keeps one height and scrolls sideways, and a column of five numbers would make it too tall or too
// small to read. On a desktop each column goes back into its dash at the place it came from. The columns keep their
// ids, so the scenes write them wherever they stand.

export class PhoneNumbers {
  private readonly box: HTMLElement;
  private readonly columns: Array<{ column: HTMLElement; dash: HTMLElement; anchor: Comment }> = [];

  /** `box` is the left panel's body; `dashes` are the scenes' dashes, each with at most one `.susp-dash-numbers`. */
  constructor(box: HTMLElement, dashes: readonly HTMLElement[]) {
    this.box = box;
    for (const dash of dashes) {
      const column = dash.querySelector<HTMLElement>(':scope > .susp-dash-numbers');
      if (!column) continue;
      const anchor = document.createComment('numbers');
      column.before(anchor);
      this.columns.push({ column, dash, anchor });
    }
  }

  /** Puts the columns into the panel on a phone and back into their dashes otherwise. */
  place(small: boolean): void {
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
