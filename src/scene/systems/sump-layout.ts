// Where the oil is drawn from in the 3D engine: the pickups and a dry sump's tank as points of the scene. The shape of
// the pan and the size of the tank are the core's (src/systems/sump.ts), which the oil physics and its workers read
// without Three.js.

import * as THREE from 'three';
import type { Engine } from '../../engine/kinematics.ts';
import type { SumpKind, SystemsSpec } from '../../engine/systems-spec.ts';
import { SCENE_PER_MM } from '../../shared/units.ts';
import { panShape, SCAVENGE_BELL, tankSize, type PanDims, type PanOptions, type PanShape } from '../../systems/sump.ts';

export interface SumpLayout {
  kind: SumpKind;
  pan: PanDims;
  shape: PanShape;
  /** Where the pressure pump draws from: the pickup on a wet sump, the tank outlet on a dry one. */
  pressureInlet: THREE.Vector3;
  /** Pickups of the scavenge stages, one per stage. Empty on a wet sump. */
  scavengePickups: THREE.Vector3[];
  /** External tank, engine frame. Null on a wet sump and on an integrated dry sump. */
  tank: { position: THREE.Vector3; radius: number; height: number } | null;
  /** Oil level at rest, engine-frame y: full on a wet pan, a film on a dry one, whose oil is in the tank. */
  levelY: number;
}

export function sumpLayout(engine: Engine, systems: SystemsSpec, o: PanOptions = {}): SumpLayout {
  const shape = panShape(engine, systems, o);
  const pan: PanDims = { halfW: shape.halfW, top: shape.top, lip: shape.lip, bottom: shape.bottom, depth: shape.depth, zMin: shape.zMin, zMax: shape.zMax, round: shape.round, flat: shape.flat };
  if (shape.kind === 'dry' && !engine.isRotary) {
    const t = tankSize(engine, o.oilL ?? systems.oilL);
    // Beside the engine, clear of its heads, standing level with the pan's floor.
    const bore = engine.spec.bore * SCENE_PER_MM;
    const reach = Math.max(shape.halfW, ...engine.banks.map((k) => Math.abs(Math.sin((k.alpha * Math.PI) / 180)) * (engine.deck * SCENE_PER_MM + bore) + 0.6 * bore));
    const position = new THREE.Vector3(reach + t.radius + 0.3, shape.yFloor + t.height / 2, (shape.zMin + shape.zMax) / 2);
    return {
      kind: shape.kind,
      pan,
      shape,
      pressureInlet: position.clone().add(new THREE.Vector3(0, -t.height / 2, 0)),
      scavengePickups: shape.scavenge.map((p) => new THREE.Vector3(p.x, shape.yFloor + SCAVENGE_BELL, p.z)),
      tank: { position, radius: t.radius, height: t.height },
      levelY: shape.yFloor + 0.08,
    };
  }
  const pick = shape.pickup!;
  return {
    kind: shape.kind,
    pan,
    shape,
    pressureInlet: new THREE.Vector3(pick.x, pick.y + pick.bell / 2, pick.z),
    scavengePickups: [],
    tank: null,
    levelY: shape.yFull,
  };
}
