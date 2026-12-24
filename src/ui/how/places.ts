// What of the car fills the picture on a step of «How a car works»: a system is often wider than the one part the step
// speaks of (one cylinder of the engine, one wheel of four), so a step may name a place (steps.ts), and the place is
// found here as the bounds of the drawn parts with these keys, on one side or nearest one end. And what a phone leaves
// out of the ghosts, so that every step keeps the overview's budget. No DOM: tests/how-scene.test.ts checks both.

import * as THREE from 'three';
import type { CarAssembly } from '../../scene/car/assembly.ts';
import { drawCalls, LEFT_OUT_LAYER } from '../../scene/car/detail.ts';
import { drawnTriangles, PHONE_TRIANGLES } from '../../scene/car/phone-room.ts';
import { PHONE_DRAWS } from '../../scene/car/road-look.ts';
import { HighlightOverlay } from '../../scene/car/highlight-overlay.ts';
import type { ViewMode } from '../../scene/model-types.ts';
import { POWER } from '../../scene/palette.ts';
import { isRoadStep } from './road-steps.ts';
import type { CarSystem } from '../../vehicle/car-systems.ts';
import type { HowPlace, HowStep, HowStepId } from './steps.ts';

export interface PlaceParts {
  keys: readonly string[];
  /** Which of several alike: the one furthest ahead (a cylinder), or those on the car's left. */
  pick?: 'front' | 'left';
}

const PLACES: Record<HowPlace, PlaceParts> = {
  cylinder: { keys: ['liner', 'gas', 'piston'], pick: 'front' },
  piston: { keys: ['liner', 'piston', 'rod'], pick: 'front' },
  clutch: { keys: ['flywheel', 'gbx-bellhousing', 'gbx-input'] },
  axle: { keys: ['gbx-axle-housing', 'gbx-axle-pinion', 'susp.rear.halfshaft', 'susp.rear.wheel'] },
  'rear-wheel': { keys: ['susp.rear.tyre'], pick: 'left' },
  'front-spring': { keys: ['susp.front.spring', 'susp.front.strut', 'susp.front.knuckle', 'susp.front.brake-disc'], pick: 'left' },
  // With its tyre: whether the wheel turns or slides is seen where it meets the road.
  'front-brake': { keys: ['susp.front.brake-disc', 'susp.front.caliper', 'susp.front.tyre'], pick: 'left' },
};

/**
 * What the card speaks of, lit in the colour of the power's way: a system is wider than that (the front suspension has
 * the subframe in it), and on some steps the part belongs to a model that has faded with the rest (the flywheel). A step
 * without parts here speaks of all that is not a ghost.
 */
const LIT: Partial<Record<HowStepId, PlaceParts>> = {
  piston: { keys: ['piston'], pick: 'front' },
  crank: { keys: ['crank', 'rod'] },
  clutch: { keys: ['flywheel', 'gbx-input'] },
  differential: { keys: ['gbx-axle-crown', 'gbx-axle-pinion', 'gbx-axle-spider', 'gbx-axle-side-gear', 'susp.rear.halfshaft', 'susp.rear.wheel'] },
  tyre: { keys: ['susp.rear.tyre'], pick: 'left' },
  // The damper beside it is lit in a colour of its own, or taken away (road.ts).
  spring: { keys: ['susp.front.spring'], pick: 'left' },
  // The disc is left as it is: it glows by the heat a stop puts into it (road.ts).
  brakes: { keys: ['susp.front.caliper'], pick: 'left' },
  // Where the way of the force begins; past it the gears and the shafts light themselves (CarAssembly.glowPower).
  whole: { keys: ['crank', 'flywheel', 'gbx-input', 'gbx-ta-input'] },
};

/** What the card speaks of and a tint would spoil, as the gas shows by its colour what happens to it: it answers a tap as lit parts do. */
const SPOKEN: Partial<Record<HowStepId, PlaceParts>> = { fuel: { keys: ['gas'] }, piston: { keys: ['gas'] } };

/**
 * What the route has not spoken of. On the last step, the whole car, a phone leaves it out, one after another, until the
 * way of the force fits its calls and triangles: a flat six with two turbochargers (the 911) nearly fills them alone.
 */
const UNTOLD: { systems: readonly CarSystem[]; parts: readonly string[] } = { systems: ['fuel', 'cooling', 'air', 'exhaust'], parts: ['header', 'chain', 'cam', 'gbx-reverse-idler', 'gbx-ta-reverse-idler'] };

/**
 * What the ghosts of the engine and the gearbox go without from the sixth step on, where the route has moved on to the
 * wheels: their insides, each a draw a frame, are a grey tangle behind the part told of, and the housings alone say what
 * stands there. Only in the X-ray: the mechanism has no housings.
 */
const PASSED: { steps: ReadonlySet<HowStepId>; engine: readonly string[]; gearbox: readonly string[] } = {
  steps: new Set(['differential', 'tyre', 'spring', 'brakes']),
  engine: ['piston', 'rod', 'liner', 'gas', 'cam', 'chain', 'valveIn', 'valveEx', 'alternator', 'belt', 'header'],
  gearbox: ['gbx-input', 'gbx-gear-fixed', 'gbx-gear-loose', 'gbx-countershaft', 'gbx-reverse-idler'],
};

/** What a phone leaves free on the steps of the road for what stands there beside the car (road.ts): draws and triangles. */
export const ROAD_ROOM = { draws: 10, triangles: 12_000 } as const;
/** The same on the last step, for the lift (its draws are counted) and the gas that burns in the cylinders. */
const WHOLE_ROOM = { draws: 0, triangles: 4_000 } as const;
/** Lines and coolers a phone gives for the light on the crankshaft, where they are enough; a car without its exhaust would lose more by it. */
const FOR_THE_CRANK: readonly CarSystem[] = ['fuel', 'cooling', 'air'];

/** The draws the computed fire of the first two steps takes at most, beside the engine's own (fire.ts). */
export const FIRE_ROOM = 6;

/** How close two parts of one cylinder stand along the crank, scene units (its bore is just under one). */
const SAME_CYLINDER = 0.55;

/** The meshes of a choice of parts, each with its bounds in the scene. */
export function partsOf(model: CarAssembly, { keys, pick }: PlaceParts): Array<{ mesh: THREE.Mesh; box: THREE.Box3 }> {
  model.group.updateMatrixWorld(true);
  const found: Array<{ mesh: THREE.Mesh; box: THREE.Box3; at: THREE.Vector3 }> = [];
  model.group.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !keys.includes(o.userData.part as string)) return;
    mesh.geometry.boundingBox ?? mesh.geometry.computeBoundingBox();
    const box = mesh.geometry.boundingBox!.clone().applyMatrix4(mesh.matrixWorld);
    found.push({ mesh, box, at: box.getCenter(new THREE.Vector3()) });
  });
  const ahead = Math.max(...found.map((f) => f.at.z));
  return found.filter(({ at }) => (pick === 'left' ? at.x > 0 : pick === 'front' ? ahead - at.z < SAME_CYLINDER : true));
}

/** The keys of all that is lit on the car now. */
export function litKeys(model: CarAssembly): Set<string> {
  const keys = new Set<string>();
  model.group.traverse((o) => {
    if (typeof o.userData.part === 'string' && model.standing(o)?.lit) keys.add(o.userData.part);
  });
  return keys;
}

/** The bounds of a place of the car, in the scene. */
export function placeBox(model: CarAssembly, place: HowPlace): THREE.Box3 {
  return partsOf(model, PLACES[place]).reduce((box, f) => box.union(f.box), new THREE.Box3());
}

/** The end of a shaft of the gearbox on its axis, the front one (1) or the rear (−1), in the car's own frame. */
export function shaftEnd(model: CarAssembly, key: string, end: 1 | -1): THREE.Vector3 {
  const box = partsOf(model, { keys: [key] }).reduce((all, f) => all.union(f.box), new THREE.Box3());
  const at = box.getCenter(new THREE.Vector3());
  at.z = end > 0 ? box.max.z : box.min.z;
  return at.sub(model.group.position);
}

/** What the camera brings into the picture on a step: its place, else its system; null for the whole car. */
export function stepBox(model: CarAssembly, step: HowStep): THREE.Box3 | null {
  if (step.place) return placeBox(model, step.place);
  return step.system ? model.systemBox(step.system) : null;
}

/**
 * Puts a step's system in focus: the rest fades to a ghost, and what the card speaks of is lit. Gives back the light,
 * which the caller takes off before the next step. On a phone the focus brings a model
 * back whole beside every ghost, and on some steps that is more than the overview's calls or triangles: the ghosts of the inner
 * models then go, those the step does not speak of first, and the body and the wheels stay to say which car it is.
 * `beside`: the draws of what stands on the stage outside the car, the lift.
 */
export function showStep(model: CarAssembly, step: HowStep, phone: boolean, beside = 0, view: ViewMode = 'xray'): HighlightOverlay | null {
  const ghosts = [
    { root: model.engineModel.group, systems: ['engine', 'gearbox'] },
    { root: model.gearboxModel.group, systems: ['gearbox', 'final-drive', 'engine'] },
    ...(model.axleModel ? [{ root: model.axleModel.group, systems: ['final-drive'] }] : []),
  ];
  for (const { root } of ghosts) root.visible = true;
  bringBack(model);
  model.glowPower(false);
  model.focusSystem(step.system);
  // The line of fuel, which the engine in focus shows running, belongs to the step of the drop alone.
  model.fuelTank?.setFlow(step.id === 'fuel');
  const spoken = SPOKEN[step.id];
  if (view === 'xray' && PASSED.steps.has(step.id)) {
    leaveOut(model.engineModel.group, PASSED.engine);
    leaveOut(model.gearboxModel.group, PASSED.gearbox);
  }
  model.subject = spoken ? new Set(partsOf(model, spoken).map(({ mesh }) => mesh)) : null;
  const spare = isRoadStep(step.id) ? ROAD_ROOM : step.system ? { draws: 0, triangles: 0 } : WHOLE_ROOM;
  const room = (): number => PHONE_DRAWS.budget - PHONE_DRAWS.reserve - spare.draws - beside - drawCalls(model.group);
  const triangles = (): number => PHONE_TRIANGLES - spare.triangles - drawnTriangles(model.group);
  const lit = LIT[step.id] ? partsOf(model, LIT[step.id]!).filter(({ mesh }) => mesh.layers.isEnabled(0)) : [];
  const light = lit.length && step.system ? new HighlightOverlay(lit, POWER) : null;
  if (!step.system) return wholeWay(model, phone, room, triangles, lit);
  if (phone) {
    for (const { root, systems } of [...ghosts].reverse()) {
      if (room() >= 0 && triangles() >= 0) break;
      if (!systems.includes(step.system)) root.visible = false;
    }
  }
  // On the gearbox's step, what the lever's gear sends the force to, as much of it as a phone has calls left for.
  if (step.id === 'gears') model.glowPower(true, phone, room());
  return light;
}

/**
 * The whole way lit, from the crankshaft to the driven wheels. On a phone the glow is the lift's light one with the
 * driven wheels, which show best in a small picture, and what the route has not spoken of makes room for it. The
 * crankshaft is lit with them where the lines and coolers make room for that too: on the route's own car they do.
 */
function wholeWay(model: CarAssembly, phone: boolean, room: () => number, triangles: () => number, crank: Array<{ mesh: THREE.Mesh }>): HighlightOverlay | null {
  model.glowPower(true, phone);
  if (!phone) return new HighlightOverlay(crank, POWER);
  const { drive } = model.car;
  const wheels = partsOf(model, { keys: [...(drive === 'rwd' ? [] : ['susp.front.wheel']), ...(drive === 'fwd' ? [] : ['susp.rear.wheel'])] });
  let light = new HighlightOverlay(wheels, POWER);
  const short = (): boolean => room() < 0 || triangles() < 0;
  const drop = (systems: readonly CarSystem[]): THREE.Object3D[] =>
    systems.flatMap((system) => {
      const root = model.systems[system];
      if (!root?.visible || !short()) return [];
      root.visible = false;
      return [root];
    });
  drop(UNTOLD.systems);
  for (const key of UNTOLD.parts) {
    if (!short()) break;
    leaveOut(model.group, [key]);
  }
  if (short()) {
    // Short still: the lift's own rule, which leaves the halfshafts dark (CarAssembly.glowPower), and no wheels.
    light.dispose();
    model.glowPower(false);
    model.glowPower(true, true, triangles() < 0 ? 0 : room());
    return null;
  }
  light.dispose();
  light = new HighlightOverlay([...wheels, ...crank], POWER);
  const given = drop(FOR_THE_CRANK);
  if (!short()) return light;
  for (const root of given) root.visible = true;
  light.dispose();
  return new HighlightOverlay(wheels, POWER);
}

/** Parts not drawn until the next step (bringBack). */
function leaveOut(root: THREE.Object3D, keys: readonly string[]): void {
  root.traverse((o) => {
    if (!(o as THREE.Mesh).isMesh || !keys.includes(o.userData.part as string) || !o.layers.isEnabled(0)) return;
    o.layers.set(LEFT_OUT_LAYER);
    o.userData.untold = true;
  });
}

/** What a step left out, drawn again. */
function bringBack(model: CarAssembly): void {
  for (const system of UNTOLD.systems) if (model.systems[system]) model.systems[system].visible = true;
  model.group.traverse((o) => {
    if (!o.userData.untold) return;
    o.layers.set(0);
    delete o.userData.untold;
  });
}
