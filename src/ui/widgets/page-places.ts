// Whose is what in the places a section's pages share. A host of several pages (src/ui/tyres/host.ts) shows one of them at
// a time and hides what the others put into the shell's slots. A page adds most of it as it is mounted, but a scene that
// comes on demand adds its columns to the dash later, so the host looks at the dash again before it leaves a page.

export class PagePlaces<Id extends string> {
  private readonly places: () => readonly HTMLElement[];
  private readonly away: string;
  private known = new WeakSet<Element>();
  private readonly owned = new Map<Element, Id>();

  /** `places` lists the parents pages add to; `away` is the attribute that hides an element of a page not shown. */
  constructor(places: () => readonly HTMLElement[], away: string) {
    this.places = places;
    this.away = away;
  }

  /**
   * Everything new since the last look is page `id`'s; with null it is nobody's: the shell's, or another section's.
   * `places` narrows the look: while a page is shown the shell writes in most places too, but not in the dash.
   */
  claim(id: Id | null, places = this.places()): void {
    for (const place of places) {
      for (const el of Array.from(place.children)) {
        if (this.known.has(el)) continue;
        this.known.add(el);
        if (id !== null) this.owned.set(el, id);
      }
    }
  }

  /** Shows the elements of page `id` and hides the others'. */
  reveal(id: Id): void {
    for (const [el, owner] of this.owned) {
      if (!el.isConnected) {
        this.owned.delete(el);
        continue;
      }
      if (owner === id) el.removeAttribute(this.away);
      else el.setAttribute(this.away, '');
    }
  }
}
