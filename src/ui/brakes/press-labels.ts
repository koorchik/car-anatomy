// The labels of the scene 'Pedal' beside the parts of its model: HTML over the canvas, moved to where the camera sees
// each spot. The texts are press-chain.ts; here they are only placed, so a moving camera rewrites no text.

import * as THREE from 'three';
import type { PressModel, PressSpot } from '../../scene/brakes/press-model.ts';
import type { ChainLabel } from './press-chain.ts';

/** From a spot to its label: which point of the label stands where, as a share of its size, and how far off, px. */
interface Hang {
  lean: readonly [x: number, y: number];
  off: readonly [x: number, y: number];
}
const HANGS: Readonly<Record<PressSpot, Hang>> = {
  foot: { lean: [-1, 0], off: [-6, 14] },
  rod: { lean: [-1, -0.5], off: [-10, 0] },
  booster: { lean: [-0.5, 0], off: [0, 8] },
  master: { lean: [0, -0.5], off: [10, 0] },
  lineBooster: { lean: [0, -0.5], off: [40, 0] },
  pump: { lean: [0, -0.5], off: [40, -6] },
  front: { lean: [-0.4, 0], off: [0, 8] },
  rear: { lean: [-0.6, 0], off: [0, 8] },
};
const EDGE_PX = 8;
const SPOTS = Object.keys(HANGS) as PressSpot[];

interface Tag {
  el: HTMLElement;
  /** The label's words without its values, and the values, each in its own element. */
  words: string;
  values: Array<{ el: HTMLElement; text: string }>;
  place: string;
  /** As the browser last laid it out: read by an observer, for asking in the frame would make it lay the page out there. */
  width: number;
  height: number;
}

export class PressLabels {
  private readonly root: HTMLElement;
  private readonly tags = new Map<PressSpot, Tag>();
  private readonly at = new THREE.Vector3();
  private box = { left: 0, top: 0, width: 1, height: 1 };
  /** The stage's free part, px of the labels' own box. */
  private from = 0;
  private to = 1;
  private floor = 1;
  /** The status cards over the stage, in the same px; empty on a phone. */
  private card = { left: 0, right: 0, bottom: 0 };

  constructor(root: HTMLElement) {
    this.root = root;
    const sizes = new ResizeObserver((entries) => {
      for (const { target, borderBoxSize } of entries) {
        const tag = this.tags.get((target as HTMLElement).dataset.spot as PressSpot)!;
        tag.width = borderBoxSize[0]!.inlineSize;
        tag.height = borderBoxSize[0]!.blockSize;
      }
    });
    for (const spot of SPOTS) {
      const el = document.createElement('div');
      el.className = 'brk-p-label';
      el.dataset.spot = spot;
      el.hidden = true;
      root.append(el);
      sizes.observe(el);
      this.tags.set(spot, { el, words: '', values: [], place: '', width: 0, height: 0 });
    }
  }

  /** Writes the texts that changed: under a moving foot the values alone. A spot without a label goes. */
  write(labels: readonly ChainLabel[]): void {
    for (const [spot, tag] of this.tags) {
      const label = labels.find((l) => l.spot === spot);
      const words = label ? labelHtml(label) : '';
      if (words !== tag.words) {
        tag.words = words;
        tag.el.innerHTML = words;
        tag.values = [...tag.el.querySelectorAll('b')].map((el) => ({ el, text: '' }));
      }
      tag.values.forEach((value, i) => {
        const { value: text } = label!.lines[i]!;
        if (text === value.text) return;
        value.text = text;
        value.el.textContent = text;
      });
    }
  }

  /** Puts them where the camera sees their spots, between the side panels and over the tools. Reads nothing of the page. */
  place(model: PressModel, camera: THREE.Camera, shown: boolean): void {
    for (const [spot, tag] of this.tags) {
      const from = model.spots[spot];
      let on = shown && tag.words !== '' && from !== undefined;
      let atX = 0;
      let atY = 0;
      if (on) {
        const p = model.group.localToWorld(this.at.copy(from!)).project(camera);
        atX = this.box.left + ((p.x + 1) / 2) * this.box.width;
        atY = this.box.top + ((1 - p.y) / 2) * this.box.height;
        // A close look leaves the other parts outside: their labels go with them.
        on = atX > this.from && atX < this.to && atY > this.box.top && atY < this.floor;
      }
      if (tag.el.hidden === on) tag.el.hidden = !on;
      if (!on) continue;
      const { lean, off } = HANGS[spot];
      const x = Math.max(this.from, Math.min(this.to - tag.width, atX + lean[0] * tag.width + off[0]));
      let y = Math.min(this.floor - tag.height, atY + lean[1] * tag.height + off[1]);
      const { card } = this;
      if (y < card.bottom && x < card.right && x + tag.width > card.left) y = card.bottom + EDGE_PX / 2;
      const place = `translate(${Math.round(x)}px,${Math.round(y)}px)`;
      if (place === tag.place) continue;
      tag.place = place;
      tag.el.style.transform = place;
    }
  }

  /** Where the canvas is over the labels' own box, and what the open panels leave of it down to `below`, px of the window, and where the status cards stand: after a new layout. */
  measure(canvas: HTMLElement, below: number, cards: DOMRect | null): void {
    const own = this.root.getBoundingClientRect();
    const c = canvas.getBoundingClientRect();
    this.box = { left: c.left - own.left, top: c.top - own.top, width: c.width, height: c.height };
    const css = document.documentElement.style;
    const panel = (side: 'left' | 'right'): number => Number.parseFloat(css.getPropertyValue(`--stage-${side}`)) || 0;
    this.from = this.box.left + panel('left') + EDGE_PX;
    this.to = this.box.left + c.width - panel('right') - EDGE_PX;
    this.floor = below - own.top - EDGE_PX / 2;
    this.card = cards ? { left: cards.left - own.left, right: cards.right - own.left, bottom: cards.bottom - own.top } : { left: 0, right: 0, bottom: 0 };
  }
}

/** The label's words; `write` puts the values into their elements. */
function labelHtml({ name, lines, scale }: ChainLabel): string {
  const head = name ? `<span class="brk-p-line"><strong>${name}</strong> <small>${scale ?? ''}</small></span>` : '';
  const rows = lines.map(({ how }) => `<span class="brk-p-line"><b></b> <i>${how}</i></span>`).join('');
  return head + rows;
}
