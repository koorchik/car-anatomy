// The shadow floor is the whole site's (Stage.setGround): the drivetrain pages lower it under their pads, and have to
// give it back as they go, or every engine and car after them stands above its own shadow.

import * as THREE from 'three';
import { expect, it, vi } from 'vitest';
import { factoryDesign } from '../src/drive-layout/designer/constraints.ts';
import { evaluateDriveline } from '../src/drive-layout/designer/evaluate.ts';
import type { Stage } from '../src/scene/stage.ts';
import { Seconds } from '../src/shared/units.ts';

const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
const element = () => ({ width: 0, height: 0, dataset: {}, getContext: () => context, remove: () => {}, replaceChildren: () => {}, append: () => {} });
vi.stubGlobal('document', { createElement: element });
// The stages ask how wide the window is, to frame the car.
vi.stubGlobal('window', { innerWidth: 1440, innerHeight: 900 });

const { layoutRecords } = await import('../src/data/electric-records.ts');
const { DesignStage } = await import('../src/ui/drivetrains/designer/stage.ts');
const { LayoutStage } = await import('../src/ui/drivetrains/layout/stage.ts');

const CAR = 'civic-type-r-fk8';
/** The site's stage, of which these pages move the floor. */
const site = () => {
  const floor = { y: 0 };
  const stage = {
    camera: new THREE.PerspectiveCamera(),
    controls: { target: new THREE.Vector3(), minDistance: 0, maxDistance: 0 },
    setModel: () => {},
    release: () => {},
    focus: () => {},
    setGround: ({ y }: { y: number }) => void (floor.y = y),
  };
  return { floor, stage: stage as unknown as Stage };
};
const labels = element() as unknown as HTMLElement;

it.each([
  ['a layout’s page', (stage: Stage) => {
    const shown = new LayoutStage({ records: layoutRecords(CAR)!, parts: {}, phone: false, labels, fullNm: { half: 1000, prop: 1000 }, stiffness: { half: 1e4, prop: 1e4 } } as unknown as ConstructorParameters<typeof LayoutStage>[0]);
    shown.show(stage);
    return shown;
  }],
  ['the designer', (stage: Stage) => {
    const shown = new DesignStage(labels, false);
    shown.show(stage, evaluateDriveline(factoryDesign(CAR), { siteTo100S: Seconds(6) }), true);
    return shown;
  }],
] as const)('%s gives the floor back', (_, open) => {
  const { floor, stage } = site();
  const shown = open(stage);
  expect(floor.y).toBeLessThan(0);
  shown.hide(stage);
  expect(floor.y).toBe(0);
});
