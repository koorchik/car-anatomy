// The light on the wheels a car's stability or traction control brakes in the drive (brakes plan, stage BE4), in the
// colour the brakes' scene lights such a wheel with. It is laid over the wheel's own rim and tyre and goes round with
// them. A phone lights the rim alone, and only while the car leaves it the draw (RoadRoom.spare).

import * as THREE from 'three';
import { WHEELS } from '../../vehicle/wheel-bus.ts';
import { ESP_COLOUR } from '../palette.ts';
import type { ChassisModel } from '../suspension/chassis-model.ts';
import { HighlightOverlay } from './highlight-overlay.ts';

const RIM = 'susp.wheel';
const TYRE = 'susp.tyre';

export class WheelLights {
  /** The rim, and the rim and the tyre, of each wheel in the order FL, FR, RL, RR. */
  private readonly meshes: ReadonlyArray<Readonly<Record<'rim' | 'whole', readonly THREE.Mesh[]>>>;
  private readonly lights = new Map<string, HighlightOverlay>();
  private readonly lit = new Array<string>(WHEELS).fill('');

  constructor({ front, rear }: Pick<ChassisModel, 'front' | 'rear'>) {
    this.meshes = [front, rear].flatMap((axle) => {
      axle.group.updateWorldMatrix(true, true);
      const found: Array<{ mesh: THREE.Mesh; part: string; left: boolean }> = [];
      const [centre, at] = [axle.group.getWorldPosition(new THREE.Vector3()), new THREE.Vector3()];
      axle.group.traverse((o) => {
        const part = String(o.userData.part ?? '').replace(/^susp\.(front|rear)\./, 'susp.');
        // The car's left is +X (car-frame.ts).
        if ((o as THREE.Mesh).isMesh && (part === RIM || part === TYRE)) found.push({ mesh: o as THREE.Mesh, part, left: middle(o as THREE.Mesh, at).x > centre.x });
      });
      return [true, false].map((left) => {
        const own = found.filter((f) => f.left === left);
        // The nuts carry the wheel's name too: the rim is the biggest of them.
        const rims = own.filter((f) => f.part === RIM).sort((a, b) => triangles(b.mesh) - triangles(a.mesh)).slice(0, 1);
        return { rim: rims.map((f) => f.mesh), whole: [...rims, ...own.filter((f) => f.part === TYRE)].map((f) => f.mesh) };
      });
    });
  }

  /** Lights the wheels asked for, with `spare` more draws at the most. */
  show(on: ArrayLike<boolean>, spare = Infinity): void {
    let left = spare;
    for (let w = 0; w < WHEELS; w++) {
      const kind = !on[w] ? '' : spare === Infinity ? 'whole' : left >= 1 ? 'rim' : '';
      if (kind) left -= 1;
      if (kind === this.lit[w]) continue;
      if (this.lit[w]) this.lights.get(`${w}${this.lit[w]}`)!.setStrength(0);
      this.lit[w] = kind;
      if (!kind) continue;
      const key = `${w}${kind}`;
      let light = this.lights.get(key);
      if (!light) this.lights.set(key, (light = new HighlightOverlay(this.meshes[w]![kind].map((mesh) => ({ mesh })), ESP_COLOUR.wheel)));
      light.setStrength(1);
    }
  }

  /** The wheels lit now. */
  get shown(): boolean[] {
    return this.lit.map((kind) => kind !== '');
  }

  dispose(): void {
    for (const light of this.lights.values()) light.dispose();
    this.lights.clear();
    this.lit.fill('');
  }
}

const triangles = ({ geometry }: THREE.Mesh): number => (geometry.index ?? geometry.attributes.position!).count;

function middle(mesh: THREE.Mesh, out: THREE.Vector3): THREE.Vector3 {
  if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
  return mesh.geometry.boundingBox!.getCenter(out).applyMatrix4(mesh.matrixWorld);
}
