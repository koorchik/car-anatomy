// The names over the ghosts of a race (scene/driveline/ghost-cars.ts), in the colours of their lanes. One that has left
// the picture says so at the edge it went over, or the winner would be gone from sight without a word; two in one place
// stand over each other.

import * as THREE from 'three';
import type { LaunchLane } from '../../../drive-layout/launch-bound.ts';
import { demoCardRect } from '../../widgets/demo-cover.ts';
import type { SceneHost } from './scene.ts';

/** A label keeps this far from the edge of the free area, and is about this high, px. */
const EDGE_PX = 8;
const LABEL_PX = 26;

interface Label {
  readonly el: HTMLElement;
  text: string;
  /** Half its width as last written. */
  halfPx: number;
}

/** What a scene says of one label: it writes where the ghost's roof is, world, into `at`. */
export interface LabelAt {
  k: number;
  readonly at: THREE.Vector3;
}

export class GhostLabels {
  private readonly host: SceneHost;
  private labels: Label[] = [];
  private readonly ask: LabelAt = { k: 0, at: new THREE.Vector3() };
  /** Where the page's title and its buttons stand, and the labels placed this frame: left, right, bottom. */
  private titleBoxes: DOMRect[] = [];
  private readonly placed: number[] = [];
  /** The open card of the steps, which stands over the labels. */
  private card: DOMRect | null = null;
  /** The shell's title block and its row of tools. */
  private title: HTMLElement | null = null;
  private tools: HTMLElement | null = null;

  constructor(host: SceneHost) {
    this.host = host;
  }

  /** A label for each ghost, by its lane, in place of the last race's. */
  set(lanes: readonly LaunchLane[]): void {
    for (const { el } of this.labels) el.remove();
    this.labels = lanes.map((lane) => {
      const el = document.createElement('span');
      el.className = 'dlp-shaft dlp-ghost';
      el.dataset.lane = lane;
      this.host.el('dlp-shafts').append(el);
      return { el, text: '', halfPx: 0 };
    });
  }

  /** Finds the page's title and the steps' card anew: as often as a scene writes its figures. */
  measure(): void {
    this.title ??= this.host.ctx.slots.root.querySelector<HTMLElement>('.engine-name')!;
    this.titleBoxes = Array.from(this.title.querySelectorAll('h1, p, a, button'), (el) => el.getBoundingClientRect());
    this.card = demoCardRect();
  }

  /** Puts every label over its ghost. `say` gives its text and writes where it hangs; null: no label now. */
  draw(say: (label: LabelAt) => string | null): void {
    if (!this.labels.length) return;
    const { host, ask, placed } = this;
    const { camera, renderer } = host.ctx.stage;
    const canvas = renderer.domElement.getBoundingClientRect();
    // The labels' box is the free part of the stage, between the panels; the row of tools stands at its bottom.
    const box = host.el('dlp-shafts').getBoundingClientRect();
    this.tools ??= host.ctx.slots.root.querySelector<HTMLElement>('.tool-row')!;
    const tools = this.tools.getBoundingClientRect();
    // The steps' card covers the lower part of a phone's stage, and on a desktop a place at its left.
    const { card } = this;
    const sheet = card !== null && card.width >= box.width - 2 * EDGE_PX;
    const floor = Math.min(tools.height > 0 ? tools.top : box.bottom, sheet ? card.top : Number.POSITIVE_INFINITY) - EDGE_PX;
    placed.length = 0;
    this.labels.forEach((label, k) => {
      ask.k = k;
      const words = say(ask);
      const { el } = label;
      if (words === null) {
        if (!el.hidden) el.hidden = true;
        return;
      }
      const at = ask.at.project(camera);
      // Behind the camera the picture turns over.
      const flip = at.z > 1 ? -1 : 1;
      const x = canvas.left + ((flip * at.x + 1) / 2) * canvas.width;
      const y = canvas.top + ((1 - flip * at.y) / 2) * canvas.height;
      let bottom = Math.min(floor, Math.max(box.top + LABEL_PX, y));
      const from = card && !sheet && bottom > card.top && bottom - LABEL_PX < card.bottom ? card.right : box.left;
      const text = `${words}${x > box.right ? ' →' : x < from ? ' ←' : ''}`;
      if (text !== label.text) {
        el.textContent = label.text = text;
        // A hidden one has no width, and with its last one it would come out over the title: it is shown to be measured.
        if (el.hidden) el.hidden = false;
        label.halfPx = el.offsetWidth / 2;
      }
      const left = Math.min(box.right - EDGE_PX - label.halfPx, Math.max(from + EDGE_PX + label.halfPx, x));
      for (let i = 0; i < placed.length; i += 3) if (left - label.halfPx < placed[i + 1]! && left + label.halfPx > placed[i]! && Math.abs(bottom - placed[i + 2]!) < LABEL_PX) bottom = placed[i + 2]! - LABEL_PX;
      // Not over the page's title, the line under it and its buttons: there it would be read as part of them.
      const seen = !this.titleBoxes.some((r) => r.width > 0 && bottom > r.top && bottom - LABEL_PX < r.bottom && left - label.halfPx < r.right && left + label.halfPx > r.left);
      if (el.hidden === seen) el.hidden = !seen;
      if (!seen) return;
      placed.push(left - label.halfPx, left + label.halfPx, bottom);
      el.style.transform = `translate(${(left - box.left).toFixed(1)}px, ${(bottom - box.top).toFixed(1)}px) translate(-50%, -100%)`;
    });
  }
}
