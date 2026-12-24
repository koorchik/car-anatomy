// The names of the modulator's parts beside them in the scene 'ABS': HTML over the canvas, moved to where the camera sees
// each part. A valve's label says what the valve does now.

import * as THREE from 'three';
import { t } from '../../i18n/t.ts';

export type LabelSpot = 'inlet' | 'outlet' | 'pump' | 'foot';
const SPOTS: readonly LabelSpot[] = ['inlet', 'outlet', 'pump', 'foot'];
/** Which way of its part a label stands, in percent of its own size, and how far, px: the valves' to the wheel's side, where the picture is empty; the pump's under the block. */
const HANG: Readonly<Record<LabelSpot, { lean: readonly [x: number, y: number]; off: readonly [x: number, y: number] }>> = {
  inlet: { lean: [0, -50], off: [14, -8] },
  outlet: { lean: [0, -50], off: [14, 10] },
  pump: { lean: [-60, 0], off: [0, 6] },
  foot: { lean: [-50, -100], off: [0, -4] },
};

/** Out of sight until the first frame has placed them. */
export const labelsHtml = (): string => `<div class="brk-a-labels off" id="brk-a-labels" aria-hidden="true">${SPOTS.map((s) => `<span data-spot="${s}"></span>`).join('')}</div>`;

export class AbsLabels {
  private readonly root: HTMLElement;
  private readonly els = new Map<LabelSpot, { el: HTMLElement; place: string }>();
  private readonly at = new THREE.Vector3();
  private edge = 0;
  private box = { left: 0, top: 0, width: 1, height: 1 };

  constructor(root: HTMLElement) {
    this.root = root;
    for (const spot of SPOTS) this.els.set(spot, { el: root.querySelector<HTMLElement>(`[data-spot="${spot}"]`)!, place: '' });
    this.els.get('foot')!.el.textContent = t('від педалі');
  }

  /** What the two valves and the pump do now. */
  write(inletOpen: boolean, outletOpen: boolean, pumping: boolean): void {
    this.put('inlet', inletOpen ? t('впускний: відкрито') : t('впускний: закрито'), !inletOpen);
    this.put('outlet', outletOpen ? t('випускний: відкрито') : t('випускний: закрито'), outletOpen);
    this.put('pump', pumping ? t('насос качає') : t('насос стоїть'), pumping);
  }

  private put(spot: LabelSpot, text: string, on: boolean): void {
    const { el } = this.els.get(spot)!;
    if (el.textContent !== text) el.textContent = text;
    el.classList.toggle('on', on);
  }

  /** Where the canvas stands over the labels' own box, and the left panel's edge no label goes under: after a new layout. */
  measure(canvas: HTMLElement, panelRight: number): void {
    const own = this.root.getBoundingClientRect();
    const c = canvas.getBoundingClientRect();
    this.edge = panelRight - own.left;
    this.box = { left: c.left - own.left, top: c.top - own.top, width: c.width, height: c.height };
  }

  /** `spots` are in the frame of `group`. Reads nothing of the page. */
  place(group: THREE.Object3D, spots: Readonly<Record<string, THREE.Vector3>>, camera: THREE.Camera, shown: boolean): void {
    if (this.root.classList.contains('off') === shown) this.root.classList.toggle('off', !shown);
    if (!shown) return;
    for (const [spot, label] of this.els) {
      const p = group.localToWorld(this.at.copy(spots[spot]!)).project(camera);
      const { lean, off } = HANG[spot];
      const { left, top, width, height } = this.box;
      const x = Math.round(left + ((p.x + 1) / 2) * width + off[0]);
      const y = Math.round(top + ((1 - p.y) / 2) * height + off[1]);
      const place = `translate(${x}px,${y}px) translate(max(${lean[0]}%, ${Math.min(0, this.edge - x)}px),${lean[1]}%)`;
      if (place === label.place) continue;
      label.place = place;
      label.el.style.transform = place;
    }
  }
}
