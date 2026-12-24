// The engines the page «Inside the cylinder» (#/cylinder) walks with ← →: a short list, each next one a different
// cylinder rather than another car. Any piston engine of the site opens there by its address, from its article or from
// the engine designer; these are the ones worth comparing first. Ids of the catalogue, page or page/variant.

import type { CatalogueEngineId } from './ids.ts';

export const CYLINDER_ENGINES: readonly CatalogueEngineId[] = [
  // The page opens with it: a big bore, four valves, a plug in the middle and no turbo to explain first.
  'i4/bmw-m3-e30-s14',
  // The same size of cylinder under more than a bar of boost: twice the push, and knock holds the spark back past TDC.
  'i4/civic-type-r-k20c1',
  // The longest stroke for its bore among the diesels, with pump-injectors: no spark, the fuel lights by itself.
  'i4d',
  // The widest bore of a motorcycle twin over a stroke half as long: the flame has the farthest to go.
  'v2/ducati-1299-panigale',
  // A big V8 of three quarters of a litre a cylinder, with two valves and the plug aside.
  'v8-cross',
];
