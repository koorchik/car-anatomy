// What a scene has the camera frame around the page's car: an unseen box beside the model, so that every resize frames it
// too. The launch frames its lanes by it, the gas in a turn the way the car takes.

import * as THREE from 'three';
import type { Stage } from '../../../scene/stage.ts';

export class StageRoom {
  private mesh: THREE.Mesh | null = null;

  /** Frames this much, from the scene's home direction; null: the car alone, as the page does. */
  frame(stage: Stage, box: THREE.Box3 | null): void {
    if (this.mesh) {
      this.mesh.removeFromParent();
      this.mesh.geometry.dispose();
      (this.mesh.material as THREE.Material).dispose();
      this.mesh = null;
      if (!box) stage.fit(true);
    }
    if (!box) return;
    const size = box.getSize(new THREE.Vector3());
    this.mesh = new THREE.Mesh(new THREE.BoxGeometry(size.x, size.y, size.z), new THREE.MeshBasicMaterial({ visible: false }));
    this.mesh.raycast = () => {};
    box.getCenter(this.mesh.position);
    stage.extras.add(this.mesh);
    stage.fit(true);
  }
}
