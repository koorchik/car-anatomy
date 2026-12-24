// How much of a page's code has come, for the line of progress of the page on its way (boot-frame.ts). Counted, not
// guessed: every chunk a page asks for stands in the document's <head> as a link from the moment it is asked for (Vite
// adds a modulepreload or a stylesheet for the chunk and all it imports), and the link says when it is here. The build
// writes the sizes of the heavy chunks and of each section's whole path into the page (scripts/chunk-sizes.ts), so
// Three.js counts for what it weighs. In the dev server there are neither links nor sizes, and no number is shown.

/** What the build says of its chunks: kB gzip by file name, the heavy ones, and of the path to each section's first page. */
export interface ChunkSizes {
  files: Readonly<Record<string, number>>;
  paths: Readonly<Record<string, number>>;
}

/** What a chunk too light to be listed counts for, kB gzip. */
export const SMALL_CHUNK_KB = 3;

/** Never full: that would say the page is here, and then there is no line to say it. */
const MOST = 0.99;

/** With nothing on its way for this long, ms, the line is free: time enough for a dictionary that came to ask for the chunk it belongs to. */
const QUIET_MS = 40;

const fileOf = (url: string): string => url.slice(url.lastIndexOf('/') + 1).split('?')[0]!;

export class LoadCount {
  private readonly sizes: ChunkSizes;
  private readonly waited = new Map<string, number>();
  private asked = 0;
  private came = 0;
  private shown = 0;
  private onTheWay = 0;
  private readonly waiting = new Set<() => void>();
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(sizes: ChunkSizes) {
    this.sizes = sizes;
  }

  /** A chunk was asked for; a second link to one is the same chunk. */
  ask(url: string): void {
    const file = fileOf(url);
    if (this.waited.has(file)) return;
    const kb = this.sizes.files[file] ?? SMALL_CHUNK_KB;
    this.waited.set(file, kb);
    this.asked += kb;
    this.onTheWay++;
    this.settle();
  }

  /** It is here. */
  come(url: string): void {
    const file = fileOf(url);
    const kb = this.waited.get(file);
    if (!kb) return;
    this.came += kb;
    this.waited.set(file, 0);
    this.onTheWay--;
    this.settle();
  }

  /**
   * Settles once every chunk asked for is here, at least one of them asked for after the call: the line is free then,
   * while the chunks have yet to run, which on a slow processor takes as long as a few round trips.
   */
  quiet(): Promise<void> {
    return new Promise((done) => this.waiting.add(done));
  }

  private settle(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
    if (this.onTheWay || !this.waiting.size) return;
    this.timer = setTimeout(() => {
      for (const done of this.waiting) done();
      this.waiting.clear();
    }, QUIET_MS);
  }

  /**
   * The share that has come of what the path to `section` weighs, or of what was asked for where that is more (English
   * asks for its dictionaries as well). It never goes back. Null while nothing was asked for.
   */
  share(section: string): number | null {
    const total = Math.max(this.sizes.paths[section] ?? 0, this.asked);
    if (!total) return null;
    this.shown = Math.max(this.shown, Math.min(MOST, this.came / total));
    return this.shown;
  }

  /** Another page's path: its share starts from what it has already. */
  restart(): void {
    this.shown = 0;
  }
}

/** The sizes the build wrote into the page; none in the dev server. */
export function readSizes(doc: Document): ChunkSizes {
  const text = doc.getElementById('chunk-sizes')?.textContent;
  return text ? (JSON.parse(text) as ChunkSizes) : { files: {}, paths: {} };
}

/** Counts the chunks asked for from now on, and says when one is asked for or has come. Returns what stops it. */
export function watchChunks(head: HTMLHeadElement, count: LoadCount, changed: () => void): () => void {
  const seen = new MutationObserver((records) => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (!(node instanceof HTMLLinkElement) || !/^(modulepreload|preload|stylesheet)$/.test(node.rel)) continue;
        count.ask(node.href);
        node.addEventListener('load', () => {
          count.come(node.href);
          changed();
        });
      }
    }
    changed();
  });
  seen.observe(head, { childList: true });
  return () => seen.disconnect();
}
