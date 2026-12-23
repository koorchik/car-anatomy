// The clutch between the engine and a gearbox with a pedal: the friction disc on the gearbox's input shaft and the
// pressure plate behind it, which turns with the flywheel. The models of the engine and of the gearbox end at the
// flywheel and at the shaft, and the clutch's step of «How a car works» needs what lies between them. A picture: the
// sizes are a usual car's [estimates], and the gap the pedal opens is drawn many times wider than the real half a
// millimetre, or nobody would see it.
//
// It stands in the group that holds both models (CarAssembly), on the crank's axis, and is placed from what they draw.

import * as THREE from 'three';
import { merge } from '../geometry.ts';
import { tag } from '../model-types.ts';
import { DRIVE_OVERLAY } from '../palette.ts';
import type { CarAssembly } from './assembly.ts';

/** Scene units (100 mm). */
const DISC = { inner: 0.74, outer: 1.12, thick: 0.08, hub: 0.24, web: 0.72, springs: 4, springAt: 0.48 } as const;
const PLATE = { inner: 0.76, outer: 1.16, thick: 0.13, pads: 3, share: 0.62 } as const;
/** The gap on each side of the disc with the pedal floored, drawn wide. */
const GAP = 0.11;
/** The disc glows with the heat of its slipping: at this slip, rad/s, and full clamp it is as bright as it gets. */
const HOT_SLIP = 60;

/** A flat ring about Z, or a sector of one, from z 0 back. */
function ring(inner: number, outer: number, thick: number, from = 0, angle = Math.PI * 2): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, outer, from, from + angle, false);
  if (angle >= Math.PI * 2) shape.holes.push(new THREE.Path().absarc(0, 0, inner, 0, angle, true));
  else shape.absarc(0, 0, inner, from + angle, from, true);
  return new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false, curveSegments: 40 }).translate(0, 0, -thick);
}

export class ClutchDisc {
  readonly group = new THREE.Group();
  private readonly disc = new THREE.Group();
  private readonly plate: THREE.Mesh;
  private readonly lining = new THREE.MeshStandardMaterial({ color: '#8a6a48', metalness: 0.05, roughness: 0.85, emissive: DRIVE_OVERLAY.heat, emissiveIntensity: 0 });
  private readonly steel = new THREE.MeshStandardMaterial({ color: '#c9d0d4', metalness: 0.7, roughness: 0.35 });
  private readonly iron = new THREE.MeshStandardMaterial({ color: '#6f8792', metalness: 0.55, roughness: 0.45 });

  constructor(model: CarAssembly) {
    // The hub's steel web with a slot for each spring: what the eye follows as the disc turns.
    const web = new THREE.Shape();
    web.absarc(0, 0, DISC.web + 0.06, 0, Math.PI * 2, false);
    for (let i = 0; i < DISC.springs; i++) {
      const a = (i / DISC.springs) * Math.PI * 2;
      web.holes.push(new THREE.Path().absarc(Math.cos(a) * DISC.springAt, Math.sin(a) * DISC.springAt, 0.15, 0, Math.PI * 2, true));
    }
    const hub: THREE.BufferGeometry[] = [
      new THREE.ExtrudeGeometry(web, { depth: 0.03, bevelEnabled: false, curveSegments: 32 }).translate(0, 0, -(DISC.thick + 0.03) / 2),
      new THREE.CylinderGeometry(DISC.hub, DISC.hub, 0.26, 24).rotateX(Math.PI / 2).translate(0, 0, -DISC.thick / 2),
    ];
    for (let i = 0; i < DISC.springs; i++) {
      const a = (i / DISC.springs) * Math.PI * 2;
      hub.push(new THREE.CapsuleGeometry(0.075, 0.16, 4, 10).rotateZ(a).translate(Math.cos(a) * DISC.springAt, Math.sin(a) * DISC.springAt, -DISC.thick / 2));
    }
    const spread = (Math.PI * 2) / PLATE.pads;
    const pads = Array.from({ length: PLATE.pads }, (_, i) => ring(PLATE.inner, PLATE.outer, PLATE.thick, i * spread, spread * PLATE.share));
    const mesh = (parts: THREE.BufferGeometry[], material: THREE.Material): THREE.Mesh => {
      const out = new THREE.Mesh(merge(parts), material);
      for (const g of parts) g.dispose();
      out.renderOrder = ORDER;
      return out;
    };
    this.disc.add(tag(mesh([ring(DISC.inner, DISC.outer, DISC.thick)], this.lining), 'car.clutch-disc'), tag(mesh(hub, this.steel), 'car.clutch-disc'));
    this.plate = tag(mesh(pads, this.iron), 'car.clutch-plate');
    this.group.add(this.disc, this.plate);

    // On the crank's axis against the flywheel's back, in the frame of the group that holds both models.
    const parent = model.engineModel.group.parent!;
    parent.updateWorldMatrix(true, true);
    const home = parent.matrixWorld.clone().invert();
    let flywheel: THREE.Mesh | null = null;
    model.engineModel.group.traverse((o) => {
      if (o.userData.part === 'flywheel' && (o as THREE.Mesh).isMesh) flywheel ??= o as THREE.Mesh;
    });
    const wheel = flywheel! as THREE.Mesh;
    wheel.geometry.boundingBox ?? wheel.geometry.computeBoundingBox();
    const face = new THREE.Vector3(0, 0, wheel.geometry.boundingBox!.min.z).applyMatrix4(wheel.matrixWorld).applyMatrix4(home);
    this.group.position.copy(face);
    parent.add(this.group);
    this.update(0, 0, 1, 0);
  }

  /**
   * `crank` and `input`: the angles of the flywheel and of the gearbox's shaft as they are drawn, rad; `pedal`, 1
   * floored; `heat`, the slip, rad/s, times the share of the clamp.
   */
  update(crank: number, input: number, pedal: number, heat: number): void {
    this.disc.rotation.z = -input;
    this.plate.rotation.z = -crank;
    this.disc.position.z = -GAP * pedal;
    this.plate.position.z = -DISC.thick - 2 * GAP * pedal;
    this.lining.emissiveIntensity = Math.min(1, heat / HOT_SLIP);
  }

  dispose(): void {
    this.group.removeFromParent();
    this.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    for (const m of [this.lining, this.steel, this.iron]) m.dispose();
  }
}

/** After the ghosts of the engine and the gearbox's glass (the bands of CarAssembly). */
const ORDER = 29;
