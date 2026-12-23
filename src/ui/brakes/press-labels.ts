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
/** Between two labels that would lie over each other. */
const GAP_PX = 4;
const SPOTS = Object.keys(HANGS) as PressSpot[];

interface Tag {
  spot: PressSpot;
  el: HTMLElement;
  /** The label's words without its values, and the values, each in its own element. */
  words: string;
  values: Array<{ el: HTMLElement; text: string }>;
  /** Whether it is shown, and where it stands and last stood, px of the labels' own box. */
  on: boolean;
  x: number;
  y: number;
  atX: number;
  atY: number;
  /** As the browser last laid it out: read by an observer, for asking in the frame would make it lay the page out there. */
  width: number;
  height: number;
}

export class PressLabels {
  private readonly root: HTMLElement;
  private readonly tags: readonly Tag[];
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
        const tag = this.tags.find((one) => one.el === target)!;
        tag.width = borderBoxSize[0]!.inlineSize;
        tag.height = borderBoxSize[0]!.blockSize;
      }
    });
    this.tags = SPOTS.map((spot) => {
      const el = document.createElement('div');
      el.className = 'brk-p-label';
      el.dataset.spot = spot;
      el.hidden = true;
      root.append(el);
      sizes.observe(el);
      return { spot, el, words: '', values: [], on: false, x: 0, y: 0, atX: NaN, atY: NaN, width: 0, height: 0 };
    });
  }

  /** Writes the texts that changed: under a moving foot the values alone. A spot without a label goes. */
  write(labels: readonly ChainLabel[]): void {
    for (const tag of this.tags) {
      const label = labels.find((l) => l.spot === tag.spot);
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
    const { box, card, from, to, floor } = this;
    for (const tag of this.tags) {
      const spot = model.spots[tag.spot];
      tag.on = shown && tag.words !== '' && spot !== undefined;
      if (!tag.on) continue;
      const p = model.group.localToWorld(this.at.copy(spot!)).project(camera);
      const x = box.left + ((p.x + 1) / 2) * box.width;
      const y = box.top + ((1 - p.y) / 2) * box.height;
      // A close look leaves the other parts outside: their labels go with them.
      tag.on = x > from && x < to && y > box.top && y < floor;
      if (!tag.on) continue;
      const { lean, off } = HANGS[tag.spot];
      tag.x = Math.max(from, Math.min(to - tag.width, x + lean[0] * tag.width + off[0]));
      tag.y = Math.min(floor - tag.height, y + lean[1] * tag.height + off[1]);
      if (tag.y < card.bottom && tag.x < card.right && tag.x + tag.width > card.left) tag.y = card.bottom + EDGE_PX / 2;
    }
    this.spread();
    for (const tag of this.tags) {
      if (tag.el.hidden === tag.on) tag.el.hidden = !tag.on;
      if (!tag.on) continue;
      const x = Math.round(tag.x);
      const y = Math.round(tag.y);
      if (x === tag.atX && y === tag.atY) continue;
      tag.atX = x;
      tag.atY = y;
      tag.el.style.transform = `translate(${x}px,${y}px)`;
    }
  }

  /** Moves labels off each other the shorter way: the two apart sideways, or the later one of them up or down. */
  private spread(): void {
    const { tags, from, to, floor } = this;
    for (let j = 1; j < tags.length; j++) {
      const b = tags[j]!;
      for (let i = 0; i < j && b.on; i++) {
        const a = tags[i]!;
        if (!a.on) continue;
        const wide = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) + GAP_PX;
        const high = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) + GAP_PX;
        if (wide <= 0 || high <= 0) continue;
        const above = b.y < a.y;
        const below = a.y + a.height + GAP_PX;
        // Two that stand on the tools have no room under them.
        if (wide > high && (above || below + b.height <= floor)) {
          b.y = above ? a.y - b.height - GAP_PX : below;
          continue;
        }
        const left = a.x < b.x ? a : b;
        const right = left === a ? b : a;
        left.x = Math.max(from, left.x - wide / 2);
        right.x = Math.min(to - right.width, left.x + left.width + GAP_PX);
      }
    }
  }

  /** The figures of a wheel stand in a row, for a stage with little height. */
  oneLine(on: boolean): void {
    this.root.classList.toggle('low', on);
  }

  /** A status card stands beside the model: the labels on its side keep to their values. */
  besideCard(on: boolean): void {
    this.root.classList.toggle('beside', on);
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
