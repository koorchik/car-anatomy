// A tint laid over some parts of a model without touching the model's materials: for the systems of a car that are a
// part of one section's model (the wheels and the brakes of the chassis, the final drive in the gearbox's case). Each
// tinted mesh gets a child that shares its geometry and draws it once more in the system's colour, added to what is
// there; the child moves with its mesh and hides with it. An instanced mesh's child shares its instance matrices and
// gives the instances of other systems black, which adds nothing, so one draw tints exactly the instances asked for.
// The children take no part in picking.

import * as THREE from 'three';

/** Over every band of the car's glass (the body shell draws at 90), so the tint shows through it. */
const OVERLAY_ORDER = 95;
const OPACITY = 0.55;

/** The tints on each mesh now. */
const tints = new WeakMap<THREE.Object3D, Set<HighlightOverlay>>();

/** Whether a mesh, or the instance of it, is tinted now by any tint but `except`. */
export function isTinted(mesh: THREE.Object3D, instance?: number, except?: HighlightOverlay | null): boolean {
  for (const tint of tints.get(mesh) ?? []) if (tint !== except && tint.covers(mesh, instance)) return true;
  return false;
}

export class HighlightOverlay {
  private readonly children: THREE.Mesh[] = [];
  /** The meshes tinted, each with its instances where only some of them are. */
  private readonly on = new Map<THREE.Object3D, ReadonlySet<number> | null>();
  private readonly material: THREE.MeshBasicMaterial;
  /** Drawn at all: a tint at no strength (a brake disc still cold) lights nothing. */
  private shown = true;

  /** `parts` is the mesh to tint and, for an instanced mesh, which of its instances. */
  constructor(parts: ReadonlyArray<{ mesh: THREE.Mesh; instances?: readonly number[] }>, color: THREE.ColorRepresentation) {
    this.material = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: OPACITY,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      // Drawn on the very surface it tints: pulled a little toward the camera so the depth test lets it through.
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -4,
    });
    for (const { mesh, instances } of parts) {
      this.on.set(mesh, instances ? new Set(instances) : null);
      const others = tints.get(mesh) ?? new Set();
      tints.set(mesh, others.add(this));
      let child: THREE.Mesh;
      if ((mesh as THREE.InstancedMesh).isInstancedMesh) {
        const source = mesh as THREE.InstancedMesh;
        const instanced = new THREE.InstancedMesh(source.geometry, this.material, source.count);
        instanced.instanceMatrix = source.instanceMatrix;
        const on = new Set(instances ?? []);
        const colors = new Float32Array(source.count * 3);
        for (let i = 0; i < source.count; i++) if (on.has(i)) colors.set([1, 1, 1], i * 3);
        instanced.instanceColor = new THREE.InstancedBufferAttribute(colors, 3);
        instanced.frustumCulled = false;
        child = instanced;
      } else {
        child = new THREE.Mesh(mesh.geometry, this.material);
      }
      child.renderOrder = OVERLAY_ORDER;
      child.raycast = () => {};
      child.castShadow = false;
      child.receiveShadow = false;
      child.userData.noFit = true;
      mesh.add(child);
      this.children.push(child);
    }
  }

  /** Whether it tints the mesh, or the instance of it, now. */
  covers(mesh: THREE.Object3D, instance?: number): boolean {
    if (!this.shown) return false;
    const instances = this.on.get(mesh);
    return instances === null || (instances !== undefined && instance !== undefined && instances.has(instance));
  }

  /** The tint as strong as `share` of its full look; at 0 it is not drawn. */
  setStrength(share: number): void {
    this.material.opacity = OPACITY * share;
    this.shown = share > 0;
    for (const child of this.children) child.visible = this.shown;
  }

  /** Takes the tint off and frees what it made (the shared geometry stays its mesh's). */
  dispose(): void {
    for (const child of this.children) child.removeFromParent();
    this.children.length = 0;
    for (const mesh of this.on.keys()) tints.get(mesh)?.delete(this);
    this.on.clear();
    this.material.dispose();
  }
}
