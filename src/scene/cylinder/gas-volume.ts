// The gas between the piston and the roof, as a body one sees into: each pixel's opacity comes from how far the line of
// sight runs through it. The space is convex (a bore, a flat crown and the roof's two planes), so that length has a closed
// form and one draw call is enough. The frame's axes: y up from the deck, z along the crank, the bore's axis at x = z = 0.

import * as THREE from 'three';

const VERTEX = /* glsl */ `
  varying vec3 vAt;
  void main() {
    vAt = position * vec3(1.0, scaleY, 1.0) + vec3(0.0, bottomY, 0.0);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FRAGMENT = /* glsl */ `
  uniform vec3 eye;
  uniform vec3 tint;
  uniform float density;
  uniform float radius;
  uniform float bottomY;
  uniform float ridgeY;
  uniform float slope;
  varying vec3 vAt;

  // Keeps of the ray from near to far what lies under the plane n.p <= c.
  void under(vec3 n, float c, vec3 from, vec3 along, inout float near, inout float far) {
    float way = dot(n, along);
    float room = c - dot(n, from);
    if (abs(way) < 1e-6) { if (room < 0.0) far = near; return; }
    float t = room / way;
    if (way > 0.0) far = min(far, t); else near = max(near, t);
  }

  void main() {
    vec3 along = normalize(vAt - eye);
    float a = dot(along.xz, along.xz);
    float b = dot(eye.xz, along.xz);
    float c = dot(eye.xz, eye.xz) - radius * radius;
    float root = b * b - a * c;
    if (root <= 0.0) discard;
    root = sqrt(root);
    float near = max(0.0, (-b - root) / a);
    float far = (-b + root) / a;
    under(vec3(0.0, -1.0, 0.0), -bottomY, eye, along, near, far);
    under(vec3(slope, 1.0, 0.0), ridgeY, eye, along, near, far);
    under(vec3(-slope, 1.0, 0.0), ridgeY, eye, along, near, far);
    float through = far - near;
    if (through <= 0.0) discard;
    gl_FragColor = vec4(tint, 1.0 - exp(-density * through));
    #include <colorspace_fragment>
  }
`;

export interface GasSpace {
  radius: number;
  /** Of the roof's ridge over the deck, and how steeply its planes fall from it. */
  ridge: number;
  slope: number;
}

export class GasVolume {
  readonly mesh: THREE.Mesh<THREE.CylinderGeometry, THREE.ShaderMaterial>;
  /** Colour of the gas now, for the caller to write. */
  readonly tint: THREE.Color;
  private readonly space: GasSpace;

  constructor(space: GasSpace) {
    this.space = space;
    this.tint = new THREE.Color();
    const material = new THREE.ShaderMaterial({
      vertexShader: `uniform float scaleY;\nuniform float bottomY;\n${VERTEX}`,
      fragmentShader: FRAGMENT,
      uniforms: {
        eye: { value: new THREE.Vector3() },
        tint: { value: this.tint },
        density: { value: 1 },
        radius: { value: space.radius },
        bottomY: { value: 0 },
        scaleY: { value: 1 },
        ridgeY: { value: space.ridge },
        slope: { value: space.slope },
      },
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    });
    const box = new THREE.CylinderGeometry(space.radius, space.radius, 1, 48).translate(0, 0.5, 0);
    this.mesh = new THREE.Mesh(box, material);
    this.mesh.renderOrder = 3;
    this.mesh.frustumCulled = false;
    const eye = material.uniforms.eye!.value as THREE.Vector3;
    this.mesh.onBeforeRender = (_renderer, _scene, camera) => {
      // The mesh is stretched to the piston: the eye goes into its parent's frame, where the space is described.
      eye.setFromMatrixPosition(camera.matrixWorld);
      this.mesh.parent!.worldToLocal(eye);
    };
  }

  /** The piston's crown stands at `bottom`; `density` is how opaque the gas is, per scene unit. */
  set(bottom: number, density: number): void {
    const height = Math.max(1e-3, this.space.ridge - bottom);
    this.mesh.position.y = bottom;
    this.mesh.scale.y = height;
    const u = this.mesh.material.uniforms;
    u.bottomY!.value = bottom;
    u.scaleY!.value = height;
    u.density!.value = density;
  }
}

/** The flame's look: the burnt gas inside glows by its temperature, the front that still burns is the bright skin. */
const FLAME_VERTEX = /* glsl */ `
  attribute float front;
  varying float vFront;
  varying vec3 vNormalV;
  varying vec3 vToEye;
  void main() {
    vFront = front;
    vNormalV = normalMatrix * normal;
    vec4 at = modelViewMatrix * vec4(position, 1.0);
    vToEye = -at.xyz;
    gl_Position = projectionMatrix * at;
  }
`;
const FLAME_FRAGMENT = /* glsl */ `
  uniform vec3 body;
  uniform vec3 skin;
  uniform float burning;
  uniform float opacity;
  varying float vFront;
  varying vec3 vNormalV;
  varying vec3 vToEye;
  void main() {
    float facing = abs(dot(normalize(vNormalV), normalize(vToEye)));
    float edge = pow(1.0 - facing, 1.6) * vFront * burning;
    vec3 inside = mix(body * 0.78, mix(body, vec3(1.0), 0.18), facing * facing * 0.8);
    gl_FragColor = vec4(mix(inside, skin, edge), opacity * mix(0.72 + 0.23 * facing, 1.0, edge));
    #include <colorspace_fragment>
  }
`;

export const flameMaterial = (body: THREE.Color, skin: THREE.Color): THREE.ShaderMaterial =>
  new THREE.ShaderMaterial({
    vertexShader: FLAME_VERTEX,
    fragmentShader: FLAME_FRAGMENT,
    uniforms: { body: { value: body }, skin: { value: skin }, burning: { value: 1 }, opacity: { value: 1 } },
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });

