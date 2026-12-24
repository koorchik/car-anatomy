// The code of the suspension pages' scenes, each fetched with its English the first time a visitor opens it. The obstacle,
// which a page with a corner opens on, comes with the section; a page of a twist beam or of a solid axle opens on a scene of
// its own, and a link may name any, so the scene of the first address is fetched alongside the section (prepareScene).
// What a chunk brings to the page is in scene-parts.ts. Here are only the addresses of the chunks: the page's early text
// (first-text.ts) carries this file, so load.ts can ask for the scene beside the section.

import { withDictionaries } from '../../i18n/dictionaries.ts';
import type { Route } from '../../shell/routes.ts';
import { choiceOf } from './pages.ts';
import { pageScenesOf, sceneOf, sceneOn, type SceneId } from './scenes.ts';

const CHUNKS = {
  travel: () => withDictionaries(['suspension', 'suspension-common', 'suspension-macpherson', 'suspension-double-wishbone', 'suspension-multilink', 'suspension-trailing-arm', 'suspension-semi-trailing', 'suspension-swing-axle', 'suspension-twist-beam', 'suspension-live-axle', 'suspension-de-dion', 'suspension-pushrod', 'car-common', 'lubrication-common', 'driving', 'suspension-travel'], () => import('./travel-scene.ts')),
  ride: () => withDictionaries(['suspension', 'suspension-common', 'suspension-macpherson', 'suspension-double-wishbone', 'suspension-multilink', 'suspension-trailing-arm', 'suspension-semi-trailing', 'suspension-swing-axle', 'suspension-twist-beam', 'suspension-live-axle', 'suspension-de-dion', 'suspension-pushrod', 'car-common', 'lubrication-common', 'driving', 'suspension-ride'], () => import('./ride-scenes.ts')),
  stands: () => withDictionaries(['suspension', 'suspension-common', 'suspension-macpherson', 'suspension-double-wishbone', 'suspension-multilink', 'suspension-trailing-arm', 'suspension-semi-trailing', 'suspension-swing-axle', 'suspension-twist-beam', 'suspension-live-axle', 'suspension-de-dion', 'suspension-pushrod', 'car-common', 'lubrication-common', 'driving', 'suspension-stands'], () => import('./stand-scenes.ts')),
  beam: () => withDictionaries(['suspension', 'suspension-common', 'suspension-macpherson', 'suspension-double-wishbone', 'suspension-multilink', 'suspension-trailing-arm', 'suspension-semi-trailing', 'suspension-swing-axle', 'suspension-twist-beam', 'suspension-live-axle', 'suspension-de-dion', 'suspension-pushrod', 'car-common', 'lubrication-common', 'driving', 'suspension-beam'], () => import('./beam-scene.ts')),
  roll: () => withDictionaries(['suspension', 'suspension-common', 'suspension-macpherson', 'suspension-double-wishbone', 'suspension-multilink', 'suspension-trailing-arm', 'suspension-semi-trailing', 'suspension-swing-axle', 'suspension-twist-beam', 'suspension-live-axle', 'suspension-de-dion', 'suspension-pushrod', 'car-common', 'lubrication-common', 'driving', 'suspension-roll'], () => import('./roll-scene.ts')),
  pitch: () => withDictionaries(['suspension', 'suspension-common', 'suspension-macpherson', 'suspension-double-wishbone', 'suspension-multilink', 'suspension-trailing-arm', 'suspension-semi-trailing', 'suspension-swing-axle', 'suspension-twist-beam', 'suspension-live-axle', 'suspension-de-dion', 'suspension-pushrod', 'car-common', 'lubrication-common', 'driving', 'suspension-pitch'], () => import('./pitch-scene.ts')),
  lap: () => withDictionaries(['suspension', 'suspension-common', 'suspension-macpherson', 'suspension-double-wishbone', 'suspension-multilink', 'suspension-trailing-arm', 'suspension-semi-trailing', 'suspension-swing-axle', 'suspension-twist-beam', 'suspension-live-axle', 'suspension-de-dion', 'suspension-pushrod', 'car-common', 'lubrication-common', 'driving', 'suspension-lap'], () => import('./lap-scene.ts')),
  axle: () => withDictionaries(['suspension', 'suspension-common', 'suspension-macpherson', 'suspension-double-wishbone', 'suspension-multilink', 'suspension-trailing-arm', 'suspension-semi-trailing', 'suspension-swing-axle', 'suspension-twist-beam', 'suspension-live-axle', 'suspension-de-dion', 'suspension-pushrod', 'car-common', 'lubrication-common', 'driving', 'suspension-axle'], () => import('./solid-scene.ts')),
  handling: () => withDictionaries(['suspension', 'suspension-common', 'suspension-macpherson', 'suspension-double-wishbone', 'suspension-multilink', 'suspension-trailing-arm', 'suspension-semi-trailing', 'suspension-swing-axle', 'suspension-twist-beam', 'suspension-live-axle', 'suspension-de-dion', 'suspension-pushrod', 'car-common', 'lubrication-common', 'driving', 'suspension-handling'], () => import('./handling-scene.ts')),
  steering: () => withDictionaries(['suspension', 'suspension-common', 'suspension-macpherson', 'suspension-double-wishbone', 'suspension-multilink', 'suspension-trailing-arm', 'suspension-semi-trailing', 'suspension-swing-axle', 'suspension-twist-beam', 'suspension-live-axle', 'suspension-de-dion', 'suspension-pushrod', 'car-common', 'lubrication-common', 'driving', 'suspension-steering', 'suspension-cars'], () => import('./steering-scene.ts')),
};

export type SceneChunkId = keyof typeof CHUNKS;
export const SCENE_CHUNKS = Object.keys(CHUNKS) as readonly SceneChunkId[];
export type SceneCode<Id extends SceneChunkId> = Awaited<ReturnType<(typeof CHUNKS)[Id]>>;

const CHUNK_OF: Readonly<Record<SceneId, SceneChunkId | null>> = {
  bump: null,
  road: 'ride',
  shaker: 'ride',
  travel: 'travel',
  springs: 'stands',
  active: 'stands',
  axle: 'axle',
  roll: 'roll',
  pitch: 'pitch',
  lap: 'lap',
  handling: 'handling',
  steering: 'steering',
};

/** The chunk a scene is in; null for the obstacle, which the section carries. */
export const chunkOf = (scene: SceneId, beam: boolean): SceneChunkId | null => (scene === 'travel' && beam ? 'beam' : CHUNK_OF[scene]);

const here = new Map<SceneChunkId, unknown>();
const coming = new Map<SceneChunkId, Promise<unknown>>();

/** Fetches a chunk once; one the network lost is asked for again at the next call. */
export function loadScene<Id extends SceneChunkId>(id: Id): Promise<SceneCode<Id>> {
  let code = coming.get(id);
  if (!code) {
    code = CHUNKS[id]().then((module) => {
      here.set(id, module);
      return module;
    });
    code.catch(() => coming.delete(id));
    coming.set(id, code);
  }
  return code as Promise<SceneCode<Id>>;
}

/** A chunk's code, if it is here. */
export const sceneCode = <Id extends SceneChunkId>(id: Id): SceneCode<Id> | null => (here.get(id) as SceneCode<Id> | undefined) ?? null;

/** Fetches the scene an address opens. A page whose car has no steering scene opens its own instead, once the section says so. */
export async function prepareScene(route: Route): Promise<void> {
  const { page } = choiceOf(route.path, route.query);
  const chunk = chunkOf(sceneOn(sceneOf(route.query), pageScenesOf(page)), !!page.beam);
  // The section asks for a chunk that did not come again, and the shell says so (ctx.loading).
  if (chunk) await loadScene(chunk).catch(() => undefined);
}
