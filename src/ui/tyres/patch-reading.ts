// What the scene «Patch» shows of one wheel (patch-scene.ts): its print and the factory tyre's under the same load, how
// much of it sticks, the forces and what is left of the friction. Pure, so the tests read it in Node; every number comes
// from the site's tyre (src/vehicle/tyre.ts) with the size, the pressure and the tread of the settings (src/tyres/).

import { type BarGauge, type Celsius, Degrees, degToRad, type FrictionCoefficient, Metres, type Millimetres, Newtons, type NewtonsPerMetre, SlipRatio } from '../../shared/units.ts';
import { evenSided, frictionAt, onTread } from '../../tyres/alone.ts';
import { treadTemperature } from '../../tyres/grip.ts';
import { printEdges, printOf, springOf, type Print, type PrintEdges } from '../../tyres/patch.ts';
import { factorsOf, nominalPressure, pressureOf, wheelLoad } from '../../tyres/shod.ts';
import { fitTyre } from '../../tyres/size.ts';
import { tyreAt, type Tyre } from '../../vehicle/tyre.ts';
import { tyrePoint } from '../../vehicle/tyre-curves.ts';
import { contactPatch, type ContactPatch } from '../../vehicle/tyre-patch.ts';
import type { TyreDims } from '../../vehicle/tyre-rating.ts';
import { outerDiameterM } from '../../vehicle/tyre-size.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';
import { carOn } from './lanes.ts';
import { allowed, DEFAULT_STATE, stateOf, type CompareState } from './state.ts';
import { DEFAULT_SETTINGS, LOAD } from './state-code.ts';
import type { QueryText } from '../../shell/routes.ts';

/** The set of the curves loses its physical shape past this camber (docs/suspension-model.md), so the forces stay at it while the picture leans on. */
export const FORCE_CAMBER_MAX = Degrees(3.5);
export const forceCamber = (camber: Degrees): Degrees => Math.min(camber, FORCE_CAMBER_MAX) as Degrees;

/** The wheel of an address: one type of tyre on a dry road, whatever the road the link was made on. */
export const patchStateOf = (type: TyreId, query: QueryText): CompareState =>
  allowed({ ...stateOf(query), types: [type], surface: 'dry', differ: DEFAULT_STATE.differ });

export interface Reading {
  readonly type: TyreId;
  readonly tyre: Tyre;
  readonly size: TyreDims;
  readonly factory: TyreDims;
  readonly pressure: BarGauge;
  readonly depth: Millimetres;
  /** Of the tread. */
  readonly temperature: Celsius;
  readonly spring: NewtonsPerMetre;
  readonly load: Newtons;
  readonly print: Print;
  readonly edges: PrintEdges;
  /** Where the tread sticks and where it slides: the brush model's picture on this print. */
  readonly contact: ContactPatch;
  /** Along (positive drives) and across (positive to the wheel's right), and the moment that turns the wheel straight again. */
  readonly along: Newtons;
  readonly across: Newtons;
  readonly moment: number;
  /** The most it holds to its side under this load, and that over the load. */
  readonly holds: Newtons;
  readonly friction: FrictionCoefficient;
}

/** The tyre of the settings, without what presses it. */
function tyreOf(state: CompareState) {
  const [type] = state.types;
  const { axle } = state;
  const car = carOn(state, type!);
  const temperature = treadTemperature('dry', state.temperature);
  const tyre = onTread(fitTyre(evenSided(tyreAt(type!, wheelLoad(car, axle))), factorsOf(car, axle)), { temperature, depth: car.set.tread });
  return { type: type!, car, tyre, temperature, size: car.set.sizes[axle], factory: car.factory[axle], pressure: pressureOf(car.set, axle) };
}

export function readPatch(state: CompareState, load: Newtons = state.load): Reading {
  const { type, car, tyre, temperature, size, factory, pressure } = tyreOf(state);
  const print = printOf({ type, size, factory, pressure, load });
  const radius = Metres(outerDiameterM({ ...size, speed: '' }) / 2);
  const [alpha, camber] = [degToRad(state.slip), degToRad(forceCamber(state.camber))];
  const kappa = state.along / 100;
  const spring = springOf(type, size, pressure);
  const drawn = contactPatch({ set: tyre.set, fz: load, alpha, kappa: SlipRatio(kappa), camber, freeRadiusM: radius, ktNm: spring, widthM: Metres(print.width / 1000) });
  const { fx, fy, mz } = tyrePoint(tyre.set, load, alpha, SlipRatio(kappa), camber);
  const friction = frictionAt(tyre, load, camber);
  return {
    type, tyre, size, factory, pressure, temperature, spring, load, print,
    depth: car.set.tread,
    edges: printEdges(print, radius, degToRad(state.camber)),
    contact: { ...drawn, lengthM: Metres(print.length / 1000), deflectionM: Metres(print.sag / 1000) },
    along: fx, across: fy, moment: mz,
    holds: Newtons(friction * load), friction,
  };
}

/** What the car puts on this wheel standing still: the load the comparison's patches and frictions stand under. */
export const standingLoad = (state: CompareState): Newtons => wheelLoad(carOn(state, state.types[0]!), state.axle);

/** The parts of the patch that stick and that slide, %, rounded so that the two make a hundred. */
export function patchShares({ contact }: Pick<Reading, 'contact'>): { stick: number; slide: number } {
  const stick = Math.round(100 * contact.adhesion);
  return { stick, slide: 100 - stick };
}

/** The factory tyre as the car left with it, upright under the same load: the ghost under the live patch. */
export function factoryPrint(state: CompareState, load: Newtons = state.load): Print {
  const { types: [type], axle } = state;
  const { factory } = carOn(state, type!);
  return printOf({ type: type!, size: factory[axle], factory: factory[axle], pressure: nominalPressure(type!), load });
}

/** The same wheel as it was made, under the same load and at the same slips: what the figures are compared with. */
export const asMade = (state: CompareState): CompareState => {
  const { front, rear, profile, pressure, tread, temperature, camber } = DEFAULT_SETTINGS;
  return { ...state, front, rear, profile, pressure, tread, temperature, camber };
};

const STEPS = 25;
export const SWEPT_LOADS: readonly Newtons[] = Array.from({ length: STEPS }, (_, i) => Newtons(LOAD.min + ((LOAD.max - LOAD.min) * i) / (STEPS - 1)));

export interface LoadCurves {
  /** The most the tyre holds to its side, N, and that over the load, at each of SWEPT_LOADS. */
  readonly holds: readonly number[];
  readonly friction: readonly number[];
}

/** The load the set's range ends at, which moves with the car's weight and the tyre's width as the set does. Past it the model holds the friction where it was (loadChange of src/vehicle/tyre.ts), so the page says so and dots the curve. */
export const measuredTo = ({ tyre: { set } }: Pick<Reading, 'tyre'>): Newtons => Newtons(set.FZMAX);

/** What the curves over the load follow: the tyre alone, so the sliders of the load and of the slips leave them as they are. */
export const loadCurvesKey = ({ types: [type], car, axle, front, rear, profile, pressure, tread, temperature, camber }: CompareState): string =>
  [type, car, axle, front, rear, profile, pressure, tread, temperature, camber].join();

/** How the tyre answers a growing load: the force grows, the share of the load it is falls. */
export function loadCurves(state: CompareState): LoadCurves {
  const { tyre } = tyreOf(state);
  const camber = degToRad(forceCamber(state.camber));
  const friction = SWEPT_LOADS.map((load) => frictionAt(tyre, load, camber));
  return { friction, holds: friction.map((mu, i) => mu * SWEPT_LOADS[i]!) };
}
