// The look the drive's straight (road-model.ts) and the circuit (track-model.ts) share: asphalt with a grain and soft
// patches, grass mown in squares, painted lines and red-and-white kerbs, all in one mesh on one material, so a road is
// one draw, and all fading into the stage's background with distance. The patches, the squares and the broken lines
// are what shows the speed: they pass under the car as it goes.
//
// One mesh holds surfaces that lie on each other (paint on asphalt on grass), so each vertex carries its layer and the
// vertex shader pushes the lower layers a little deeper (a constant step in clip space, as polygonOffset does per
// draw): the layers never fight, even at a grazing angle far off. The whole road lies a few millimetres under the
// stage's shadow floor and deeper still by the push, so the floor's shadow falls on it.
//
// The fade is the scene's linear fog, but on this material alone (USE_FOG in its defines and the fog's uniforms
// through onBeforeCompile): a fog on the scene would recompile every material of the car on the way in. It starts a
// few metres beyond the car, so the car itself never fades, and ends at the camera's far plane, where the road would
// be cut off. No DOM: the grain is a DataTexture, so the tests build the road in Node.

import * as THREE from 'three';
import { SCENE_PER_M } from '../../shared/units.ts';
import type { ViewMode } from '../model-types.ts';
import type { RoadSurfaceId } from '../../vehicle/surface.ts';
import { ROAD_FILM } from '../palette.ts';
import { drawCalls } from './detail.ts';

/** Scene units per metre (1 unit = 100 mm). */
export const ROAD_UNIT = SCENE_PER_M;
/** Height of the road's surface, scene units: under the stage's shadow floor (-0.02). */
export const ROAD_Y = -0.04;
/** The side of a square of the mown grass, m, and the period of the asphalt's grain and patches, m [illustration]. */
export const GRASS_CELL_M = 6;
export const GRAIN_TILE_M = 12;

/** The road's colours (sRGB) [illustration]. */
export const ROAD_COLOURS = {
  asphalt: '#454b4f',
  grass: '#4d7040',
  paint: '#ecebe4',
  kerbRed: '#c8392c',
  kerbWhite: '#ecebe4',
  chequerDark: '#202326',
} as const;

/** The same road under trodden snow, its paint covered [illustration]. */
export const SNOW_COLOURS = { asphalt: '#8d9ea9', grass: '#b0bec7', paint: '#8d9ea9' } as const;

/** The colours a road is laid in where they depend on what covers it. */
export type RoadColours = Readonly<Record<'asphalt' | 'grass' | 'paint', string>>;

/** A road and its verges under snow in the dusk of the stage: light enough to read as snow, dark enough for the page's pale title over it. */
const UNDER_SNOW = { grass: '#72848f', asphalt: '#596973', paint: '#dfe7ea' } as const;
/** What a wet, a snowed and an icy road differ from the dry one by [illustration]. */
export const ROAD_COVERS: Readonly<Record<'snow' | 'ice' | 'wet', Partial<RoadColours>>> = { snow: UNDER_SNOW, ice: { ...UNDER_SNOW, asphalt: '#5f8696' }, wet: { asphalt: ROAD_FILM.wet } };
/** The colours of a road by what is on it. */
export const roadColours = (surface: RoadSurfaceId): RoadColours => (surface === 'dry' ? ROAD_COLOURS : { ...ROAD_COLOURS, ...ROAD_COVERS[surface] });

/** What a vertex of the road is: its depth layer and how its surface is drawn. */
export const ROAD_LAYER = { paint: 0, asphalt: 1, grass: 2 } as const;
export type RoadLayer = keyof typeof ROAD_LAYER;

/** In the X-ray and the mechanism the road fades this far toward the background, so the car's systems stay in front. */
const DIM = { solid: 0, xray: 0.5, mechanism: 0.4 } as const;
/** The fade starts this far beyond the camera's distance to the car, scene units (the car's half length and some). */
const FADE_FROM = 45;
/**
 * The push of one layer deeper, in clip space: a few hundred steps of a 24-bit depth buffer. The grass is a quad a
 * hundred metres across, and close to the camera its interpolated depth is off by dozens of them.
 */
const LAYER_DEPTH = 3e-5;

/**
 * The phone's draws (the plan's 250) and what its check keeps in hand beside the car's own (tests/car-detail: the floor
 * and the renderer's slack).
 */
export const PHONE_DRAWS = { budget: 250, reserve: 7 } as const;
/** Whether a road (one draw) fits a phone's draws beside a car whose frame takes `carCalls` (drawCalls, detail.ts). */
export const roadFitsPhone = (carCalls: number): boolean => carCalls + PHONE_DRAWS.reserve + 1 <= PHONE_DRAWS.budget;

/**
 * Whether the road is drawn beside a car: always where the floor's shadow is drawn (a desktop, with its 600 draws), and
 * on a phone (no shadow) only where the car leaves the road its draw (roadFitsPhone). Counted again only when the car,
 * the view or the shadow changes, not every frame.
 */
export class RoadRoom {
  private model: THREE.Object3D | null = null;
  private view: ViewMode | null = null;
  private shadows = false;
  private fits = true;
  /** Draws left beside the car and its road, for what lights up on it: no end of them on a desktop. */
  spare = Infinity;

  check(model: THREE.Object3D, view: ViewMode, shadows: boolean): boolean {
    if (model !== this.model || view !== this.view || shadows !== this.shadows) {
      this.model = model;
      this.view = view;
      this.shadows = shadows;
      const calls = shadows ? 0 : drawCalls(model);
      this.fits = shadows || roadFitsPhone(calls);
      this.spare = shadows ? Infinity : Math.max(0, PHONE_DRAWS.budget - PHONE_DRAWS.reserve - 1 - calls);
    }
    return this.fits;
  }
}

/** A repeatable hash noise, 0…1, so the texture comes out the same on every load. */
function hash(x: number, y: number, seed: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
  return s - Math.floor(s);
}

/** Smooth noise with `cells` cells across a texture `size` wide: tiles seamlessly. */
function smoothNoise(size: number, cells: number, seed: number): (x: number, y: number) => number {
  const c = size / cells;
  const at = Float64Array.from({ length: cells * cells }, (_, i) => hash(i % cells, Math.floor(i / cells), seed));
  return (x, y) => {
    const gx = x / c;
    const gy = y / c;
    const x0 = Math.floor(gx);
    const y0 = Math.floor(gy);
    const fx = gx - x0;
    const fy = gy - y0;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const x1 = (x0 + 1) % cells;
    const row = y0 * cells;
    const next = ((y0 + 1) % cells) * cells;
    const a = at[row + x0]! + (at[row + x1]! - at[row + x0]!) * sx;
    const b = at[next + x0]! + (at[next + x1]! - at[next + x0]!) * sx;
    return a + (b - a) * sy;
  };
}

/**
 * The grain, a multiplier about 1 (linear, not a colour): a fine grit over patches a few metres across, darker and
 * lighter, which the eye follows at speed. GRAIN_TILE_M a side, repeated and mipmapped.
 */
function grainTexture(): THREE.DataTexture {
  const size = 256;
  const data = new Uint8Array(size * size * 4);
  const large = smoothNoise(size, 4, 3);
  const small = smoothNoise(size, 8, 5);
  const grit = smoothNoise(size, 64, 6);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const patches = large(x, y) * 0.6 + small(x, y) * 0.4;
      const v = 0.78 + 0.32 * patches + 0.12 * (hash(x, y, 4) - 0.5) + 0.06 * (grit(x, y) - 0.5);
      const o = (y * size + x) * 4;
      data[o] = data[o + 1] = data[o + 2] = Math.round(200 * Math.min(1.25, Math.max(0, v)));
      data[o + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  // The geometry's uv is in metres of the plan: one repeat of the texture is GRAIN_TILE_M of them.
  tex.repeat.set(1 / GRAIN_TILE_M, 1 / GRAIN_TILE_M);
  tex.needsUpdate = true;
  return tex;
}

const VERTEX_HEAD = /* glsl */ `
attribute float roadLayer;
varying float vRoadLayer;
varying vec2 vRoadUv;
`;

const FRAGMENT_HEAD = /* glsl */ `
varying float vRoadLayer;
varying vec2 vRoadUv;
uniform float roadCell;
`;

// The grain: strongest on asphalt, softer on grass, faint on paint (0.784 = 200/255, the texture's 1). The grass's
// squares: a checker filtered over the pixel's footprint, so it greys out evenly far off instead of shimmering.
const FRAGMENT_MAP = /* glsl */ `
#ifdef USE_MAP
  float roadGrain = texture2D( map, vMapUv ).r / 0.784;
  float roadStrength = vRoadLayer > 1.5 ? 0.6 : ( vRoadLayer > 0.5 ? 1.0 : 0.3 );
  diffuseColor.rgb *= mix( 1.0, roadGrain, roadStrength );
#endif
  if ( vRoadLayer > 1.5 ) {
    vec2 c = vRoadUv / roadCell;
    vec2 w = fwidth( c ) + 1e-4;
    vec2 i = 2.0 * ( abs( fract( ( c - 0.5 * w ) * 0.5 ) - 0.5 ) - abs( fract( ( c + 0.5 * w ) * 0.5 ) - 0.5 ) ) / w;
    diffuseColor.rgb *= mix( 1.0, 0.8, 0.5 - 0.5 * i.x * i.y );
  }
`;

export class RoadLook {
  /** The road's one material: colours in the vertices, the grain in the map. */
  readonly material: THREE.MeshStandardMaterial;
  private readonly grain: THREE.DataTexture;
  private readonly fade = { fogColor: new THREE.Uniform(new THREE.Color('#10262e')), fogNear: new THREE.Uniform(150), fogFar: new THREE.Uniform(300), roadCell: new THREE.Uniform(GRASS_CELL_M) };
  private readonly fogRgb = { r: 0, g: 0, b: 0 };
  private dim = 0;
  /** How far the road has come out of the background, 0…1 (setShown). */
  private shown = 1;
  private readonly background = new THREE.Color('#10262e');
  /** For onBeforeRender, bound once: no closure per frame. */
  private readonly onRender = (_r: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera): void => this.fadeFor(scene, camera);

  constructor() {
    this.grain = grainTexture();
    const m = (this.material = new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, map: this.grain, roughness: 0.92, metalness: 0 }));
    // The scene's linear fog on this material alone (see the top of the file).
    m.defines = { ...m.defines, USE_FOG: '' };
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.fade);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${VERTEX_HEAD}`)
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vRoadLayer = roadLayer;\n  vRoadUv = uv;')
        .replace('#include <project_vertex>', `#include <project_vertex>\n  gl_Position.z += ( roadLayer + 1.0 ) * ${LAYER_DEPTH.toExponential()} * gl_Position.w;`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${FRAGMENT_HEAD}`)
        .replace('#include <map_fragment>', FRAGMENT_MAP);
    };
    m.customProgramCacheKey = () => 'road';
  }

  /** The road's mesh: one draw; it casts no shadow and takes the floor's, and fades with distance. */
  mesh(geometry: THREE.BufferGeometry): THREE.Mesh {
    const mesh = new THREE.Mesh(geometry, this.material);
    mesh.onBeforeRender = this.onRender;
    // The road is always under the car: the frustum test would only cost a bounding sphere the size of the circuit.
    mesh.frustumCulled = false;
    mesh.name = 'road';
    return mesh;
  }

  /** The fade's distances for this camera: from just beyond the car to the far plane. */
  private fadeFor(scene: THREE.Scene, camera: THREE.Camera): void {
    const bg = scene.background as THREE.Color | null;
    if (bg?.isColor && !bg.equals(this.background)) {
      this.background.copy(bg);
      this.applyDim();
    }
    // The shader mixes the fog in after the colour space (fog_fragment), so it takes the background as it is shown:
    // in linear values the horizon came out nearly black.
    this.background.getRGB(this.fogRgb, THREE.SRGBColorSpace);
    this.fade.fogColor.value.setRGB(this.fogRgb.r, this.fogRgb.g, this.fogRgb.b, THREE.LinearSRGBColorSpace);
    // The car stands at the scene's origin: the road moves under it.
    const near = camera.position.length() + FADE_FROM;
    const far = (camera as THREE.PerspectiveCamera).far ?? 300;
    this.fade.fogNear.value = near;
    this.fade.fogFar.value = Math.max(near + 40, far * 0.96);
  }

  /**
   * Makes the see-through material of something else on this road fade out with it. It loses its opacity: the fog's
   * colour on a glass leaves a dark shape against the lighter middle of the backdrop. Call before it is first drawn.
   */
  fadeToo(material: THREE.Material): void {
    material.defines = { ...material.defines, USE_FOG: '' };
    const own = material.onBeforeCompile.bind(material);
    const key = material.customProgramCacheKey();
    material.onBeforeCompile = (shader, renderer) => {
      own(shader, renderer);
      Object.assign(shader.uniforms, this.fade);
      shader.fragmentShader = shader.fragmentShader.replace('#include <fog_fragment>', 'gl_FragColor.a *= 1.0 - smoothstep( fogNear, fogFar, vFogDepth );');
    };
    material.customProgramCacheKey = () => `${key}-on-road`;
  }

  /** Dimmer in the X-ray and the mechanism: toward the background, so the car's systems stay in front. */
  setView(mode: ViewMode): void {
    this.dim = DIM[mode];
    this.applyDim();
  }

  /** The road comes out of the background, 0, to its own look, 1: for a road that appears under a car already shown. */
  setShown(share: number): void {
    if (share === this.shown) return;
    this.shown = share;
    this.applyDim();
  }

  private applyDim(): void {
    const dim = 1 - (1 - this.dim) * this.shown;
    this.material.color.setScalar(1 - dim);
    this.material.emissive.copy(this.background).multiplyScalar(dim);
  }

  dispose(): void {
    this.material.dispose();
    this.grain.dispose();
  }
}

/**
 * Builds a road's geometry as quads in the plan (x east, y north, metres), written in scene coordinates (scene x =
 * plan y, scene z = plan x, ROAD_UNIT a metre) with uv in metres of the plan, a colour and a layer per vertex, facing up.
 */
export class RibbonBuilder {
  private readonly pos: number[] = [];
  private readonly uv: number[] = [];
  private readonly col: number[] = [];
  private readonly layers: number[] = [];
  private readonly index: number[] = [];
  private readonly colour = new THREE.Color();
  private layer: number = ROAD_LAYER.paint;

  /** A vertex at plan (x, y), `heightM` over the road; returns its index. */
  vertex(x: number, y: number, heightM = 0): number {
    const i = this.pos.length / 3;
    this.pos.push(y * ROAD_UNIT, ROAD_Y + heightM * ROAD_UNIT, x * ROAD_UNIT);
    this.uv.push(y, x);
    this.col.push(this.colour.r, this.colour.g, this.colour.b);
    this.layers.push(this.layer);
    return i;
  }

  /** The surface (and its colour, sRGB) of the vertices that follow. */
  set(layer: RoadLayer, colour: THREE.ColorRepresentation): this {
    this.layer = ROAD_LAYER[layer];
    this.colour.set(colour);
    return this;
  }

  /**
   * A quad from vertex pair (a0, b0) to (a1, b1): a on the left of the direction of travel, b on the right. Counter-
   * clockwise seen from above in the plan, and so in the scene: (plan x, y, up) to (scene z, x, y) is a rotation.
   */
  quad(a0: number, b0: number, a1: number, b1: number): void {
    this.index.push(a0, b0, a1, b0, b1, a1);
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    const normals = new Float32Array(this.pos.length);
    for (let i = 1; i < normals.length; i += 3) normals[i] = 1;
    g.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('roadLayer', new THREE.Float32BufferAttribute(this.layers, 1));
    g.setIndex(this.index);
    g.computeBoundingSphere();
    return g;
  }
}
