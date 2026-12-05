// The drive's straight under the car (stage C6a): a strip of asphalt with its edge lines and a broken centre line that
// runs past the car as it drives, so the car stays where the camera frames it and the road moves instead. Three
// meshes, merged once: the drive shares the overview's draw budget (tests/car-detail).

import * as THREE from 'three';
import { merge } from '../geometry.ts';

/**
 * The road as drawn, m [illustration: a two-lane road of 3.5 m lanes; the broken line is the 1.5 type of the Ukrainian
 * road rules, 3 m strokes with 9 m gaps, and the edge lines are solid].
 */
export const ROAD = { laneM: 3.5, lengthM: 120, behindM: 40, strokeM: 3, gapM: 9, lineM: 0.12 } as const;

const UNIT = 10;

export class RoadModel {
  readonly group = new THREE.Group();
  /** The broken line, moved along by the distance driven. */
  private readonly dashes: THREE.Mesh;
  private readonly owned: Array<THREE.BufferGeometry | THREE.Material> = [];

  constructor() {
    const asphalt = this.own(new THREE.MeshStandardMaterial({ color: '#30363a', roughness: 0.95, metalness: 0 }));
    const paint = this.own(new THREE.MeshStandardMaterial({ color: '#e8e6dc', roughness: 0.7, metalness: 0 }));
    const width = 2 * ROAD.laneM;
    const length = ROAD.lengthM;
    // Scene: x across (the car's left), z along (the car's forward), y up; the strip reaches ROAD.behindM behind.
    const along = (length / 2 - ROAD.behindM) * UNIT;
    const road = new THREE.PlaneGeometry(width * UNIT, length * UNIT);
    road.rotateX(-Math.PI / 2);
    road.translate(0, -0.03, along);
    this.group.add(new THREE.Mesh(this.own(road), asphalt));
    const edges: THREE.BufferGeometry[] = [];
    for (const side of [1, -1]) {
      const line = new THREE.PlaneGeometry(ROAD.lineM * UNIT, length * UNIT);
      line.rotateX(-Math.PI / 2);
      line.translate(side * (width / 2 - 0.3) * UNIT, -0.02, along);
      edges.push(line);
    }
    this.group.add(new THREE.Mesh(this.own(merge(edges)), paint));
    const period = ROAD.strokeM + ROAD.gapM;
    const strokes: THREE.BufferGeometry[] = [];
    // One period more than the strip, so moving the line by up to a period never leaves a gap at either end.
    for (let z = -ROAD.behindM - period; z < length - ROAD.behindM; z += period) {
      const stroke = new THREE.PlaneGeometry(ROAD.lineM * UNIT, ROAD.strokeM * UNIT);
      stroke.rotateX(-Math.PI / 2);
      stroke.translate(0, -0.02, (z + ROAD.strokeM / 2) * UNIT);
      strokes.push(stroke);
    }
    this.dashes = new THREE.Mesh(this.own(merge(strokes)), paint);
    this.group.add(this.dashes);
    // The car drives in the right-hand lane, as on a Ukrainian road.
    this.group.position.x = (ROAD.laneM / 2) * UNIT;
    for (const mesh of this.group.children as THREE.Mesh[]) mesh.receiveShadow = true;
  }

  /** Meshes drawn: for the budget. */
  get meshCount(): number {
    return this.group.children.length;
  }

  /** Moves the road under a car that has driven `distanceM` along it and stands `offsetM` left of its lane's middle. */
  setDistance(distanceM: number, offsetM: number): void {
    const period = ROAD.strokeM + ROAD.gapM;
    this.dashes.position.z = -(((distanceM % period) + period) % period) * UNIT;
    this.group.position.x = (ROAD.laneM / 2 - offsetM) * UNIT;
  }

  private own<T extends THREE.BufferGeometry | THREE.Material>(o: T): T {
    this.owned.push(o);
    return o;
  }

  dispose(): void {
    for (const o of this.owned) o.dispose();
    this.owned.length = 0;
  }
}
