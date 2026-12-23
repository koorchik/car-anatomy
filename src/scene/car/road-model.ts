// The drive's straight under the car (stage C6a): a two-lane road with its edge lines and a broken centre line between
// verges of grass mown in squares (road-look.ts). The car stays where the camera frames it and the road moves instead:
// the broken line, the asphalt's grain and the grass all repeat every ROAD_PERIOD_M, so the road moves back by the
// distance driven modulo that period and looks endless. One mesh, built once: the drive shares the overview's draw
// budget (tests/car-detail).

import * as THREE from 'three';
import type { ViewMode } from '../model-types.ts';
import { GRAIN_TILE_M, GRASS_CELL_M, RibbonBuilder, ROAD_COLOURS, ROAD_UNIT, RoadLook } from './road-look.ts';

/**
 * The road as drawn, m [illustration: a two-lane road of 3.5 m lanes; the broken line is the 1.5 type of the Ukrainian
 * road rules, 3 m strokes with 9 m gaps, and the edge lines are solid].
 */
export const ROAD = { laneM: 3.5, aheadM: 140, behindM: 50, strokeM: 3, gapM: 9, lineM: 0.12, edgeInM: 0.3, vergeM: 80 } as const;

/** Everything on the road repeats every so many metres: the broken line's period, two squares of grass, four grains. */
export const ROAD_PERIOD_M = ROAD.strokeM + ROAD.gapM;
if (ROAD_PERIOD_M % (2 * GRASS_CELL_M) !== 0 || ROAD_PERIOD_M % GRAIN_TILE_M !== 0) throw new Error('The road does not repeat with its broken line');

export class RoadModel {
  readonly group = new THREE.Group();
  readonly look = new RoadLook();
  private readonly owned: THREE.BufferGeometry[] = [];

  constructor(colours: { asphalt: string; grass: string; paint: string } = ROAD_COLOURS) {
    const half = ROAD.laneM;
    // The plan here: x along the road (the car's forward), y across it (the car's left); one period more behind, so
    // moving the road back by up to a period never uncovers its end.
    const x0 = -ROAD.behindM - ROAD_PERIOD_M;
    const x1 = ROAD.aheadM;
    const rect = (b: RibbonBuilder, left: number, right: number, from: number = x0, to: number = x1): void => {
      const a0 = b.vertex(from, left);
      const r0 = b.vertex(from, right);
      const a1 = b.vertex(to, left);
      const r1 = b.vertex(to, right);
      b.quad(a0, r0, a1, r1);
    };
    const b = new RibbonBuilder().set('grass', colours.grass);
    rect(b, ROAD.vergeM, -ROAD.vergeM);
    b.set('asphalt', colours.asphalt);
    rect(b, half, -half);
    b.set('paint', colours.paint);
    const edge = half - ROAD.edgeInM;
    rect(b, edge, edge - ROAD.lineM);
    rect(b, -edge + ROAD.lineM, -edge);
    for (let x = x0; x < x1; x += ROAD_PERIOD_M) rect(b, ROAD.lineM / 2, -ROAD.lineM / 2, x, x + ROAD.strokeM);
    this.group.add(this.look.mesh(this.own(b.build())));
    // The car drives in the right-hand lane, as on a Ukrainian road.
    this.group.position.x = (ROAD.laneM / 2) * ROAD_UNIT;
  }

  /** Meshes drawn: for the budget. */
  get meshCount(): number {
    return this.group.children.length;
  }

  setView(mode: ViewMode): void {
    this.look.setView(mode);
  }

  /** Moves the road under a car that has driven `distanceM` along it and stands `offsetM` left of its lane's middle. */
  setDistance(distanceM: number, offsetM: number): void {
    this.group.position.z = -(((distanceM % ROAD_PERIOD_M) + ROAD_PERIOD_M) % ROAD_PERIOD_M) * ROAD_UNIT;
    this.group.position.x = (ROAD.laneM / 2 - offsetM) * ROAD_UNIT;
  }

  private own(g: THREE.BufferGeometry): THREE.BufferGeometry {
    this.owned.push(g);
    return g;
  }

  dispose(): void {
    for (const g of this.owned) g.dispose();
    this.owned.length = 0;
    this.look.dispose();
  }
}
