// The rest of the charge lighting by itself, seen: bright spots along the edge of the bore, the farthest from the plug. When
// they light is the computed moment and how large they are follows the computed share; where they stand is a picture, for the
// model does not know the place. One set of points, moved and dimmed in a frame without making anything.

import * as THREE from 'three';
import type { Knock } from '../../combustion/knock.ts';
import { glowTexture } from '../materials.ts';
import { KNOCK_FLASH } from '../palette.ts';
import { flashAt } from './knock-ring.ts';

const SPOTS = 26;
/** Degrees between the first spot and the last: they light in a scatter, as pockets of hot gas do. */
const SCATTER_DEG = 4;

export class KnockFlash {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  private readonly late = new Float32Array(SPOTS);
  private readonly bright = new Float32Array(SPOTS);
  private readonly bore: number;

  /** radius of the bore, scene units; the group's y is up from the deck. */
  constructor(radius: number) {
    this.bore = 2 * radius;
    const at = new Float32Array(SPOTS * 3);
    for (let i = 0; i < SPOTS; i++) {
      // Along the wall from the left edge round the back to the right one: the front of the bore is where one looks in.
      // Not evenly: a row of like dots would look like a string of lamps.
      const scatter = (i * 0.618) % 1;
      const a = Math.PI * (-0.06 + (1.12 * (i + 1.6 * (scatter - 0.5))) / (SPOTS - 1));
      const r = radius * (0.82 + 0.13 * ((i * 0.732) % 1));
      at[i * 3] = r * Math.cos(a);
      at[i * 3 + 1] = (((i * 0.382) % 1) - 0.5) * 0.02;
      at[i * 3 + 2] = -r * Math.sin(a);
      this.late[i] = SCATTER_DEG * ((i * 0.755) % 1);
      // Past 1 the middle of a spot burns out to white.
      this.bright[i] = 0.5 + 2.2 * ((i * 0.569) % 1) ** 2;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(at, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(SPOTS * 3), 3).setUsage(THREE.DynamicDrawUsage));
    this.points = new THREE.Points(
      geometry,
      new THREE.PointsMaterial({ map: glowTexture(), color: KNOCK_FLASH, vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, depthTest: false, toneMapped: false }),
    );
    this.points.renderOrder = 5;
    this.points.frustumCulled = false;
    this.points.userData.noFit = true;
    this.points.raycast = () => {};
    this.points.visible = false;
  }

  /** `middle` is halfway between the piston's crown and the roof's edge, over the deck. */
  set(knock: Knock | null, angle: number, middle: number): void {
    const { points } = this;
    points.visible = flashAt(knock, angle) > 0.01;
    if (!points.visible || !knock) return;
    points.position.y = middle;
    points.material.size = this.bore * (0.16 + 0.32 * Math.sqrt(knock.share));
    const color = points.geometry.getAttribute('color') as THREE.BufferAttribute;
    const c = color.array as Float32Array;
    for (let i = 0; i < SPOTS; i++) c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = this.bright[i]! * flashAt(knock, angle, this.late[i]!);
    color.needsUpdate = true;
  }

  dispose(): void {
    this.points.geometry.dispose();
    this.points.material.dispose();
  }
}
