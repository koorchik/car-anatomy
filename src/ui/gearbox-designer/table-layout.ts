// A design on the gearbox section's table (stage K10b): the layshaft box and the transaxle go through the catalogue's
// table layouts, a dual-clutch box and a dog box through the layouts here, with the 3D models of their own pages
// (dct-model.ts, sequential-model.ts) fitted to the table's frame. The table drive turns them as it turns the others
// (src/drivetrain/table-drive.ts): a gear button closes the gear's clutch at once and moves its sleeve or dog ring.
// They have no settings panel: the designer's controls stand in for it.

import type * as THREE from 'three';
import type { GearboxRecord } from '../../drivetrain/catalogue.ts';
import { dctFinalRatio, dctRatios, dctReverseRatio, dctSpec, dctSpeedRatio, K1, K2, sideOf, type DctDesc } from '../../drivetrain/layouts/dct.ts';
import { drumPoses, sequentialSpec, type SequentialDesc } from '../../drivetrain/layouts/sequential.ts';
import { buildGearbox, type Gearbox, type StateInfo } from '../../drivetrain/topology.ts';
import type { GearboxDesign } from '../../gearbox-designer/design.ts';
import { t } from '../../i18n/t.ts';
import { DCT_PARTS } from '../../scene/gearbox/dct-parts.ts';
import { DctModel, type DctFrame } from '../../scene/gearbox/dct-model.ts';
import type { MeshQuality } from '../../scene/gearbox/gear-mesh.ts';
import type { GearboxFrame } from '../../scene/gearbox/gearbox-model.ts';
import { SEQUENTIAL_PARTS } from '../../scene/gearbox/sequential-parts.ts';
import { SequentialModel, type SequentialFrame } from '../../scene/gearbox/sequential-model.ts';
import type { ViewMode } from '../../scene/model-types.ts';
import { registerParts } from '../../scene/parts-registry.ts';
import { tableLayout, type TableLayout, type TableModel } from '../gearboxes/table-layouts.ts';

registerParts(DCT_PARTS);
registerParts(SEQUENTIAL_PARTS);

/** The table's layout of a design; `record` is the design as a record (from-table.ts designTableRecord). */
export function designTableLayout(d: GearboxDesign, record: GearboxRecord): TableLayout {
  const layout = record.layout;
  if (layout.kind === 'dct') return dctTableLayout(layout.desc);
  if (layout.kind === 'sequential') return dogTableLayout(layout.desc, d.finalDrive);
  return tableLayout(record, d.type === 'layshaft' ? d.finalDrive : null);
}

/** What every wrapped model hands on to the model inside. */
abstract class Wrapped implements TableModel {
  readonly group: THREE.Group;
  protected readonly inner: DctModel | SequentialModel;

  constructor(inner: DctModel | SequentialModel) {
    this.inner = inner;
    this.group = inner.group;
  }

  abstract update(frame: GearboxFrame): void;

  setView(view: ViewMode): void {
    this.inner.setView(view);
  }

  setExplode(amount: number): void {
    this.inner.setExplode(amount);
  }

  setFailure(part: string | null): void {
    this.inner.setFailure(part);
  }

  dispose(): void {
    this.inner.dispose();
  }

  anchors(): Record<string, THREE.Vector3> {
    return this.inner.anchors();
  }

  setHighlight(on: boolean): void {
    this.inner.setHighlight(on);
  }

  gearMesh(id: string): THREE.Mesh | undefined {
    return this.inner instanceof DctModel ? this.inner.gearMesh(id) : undefined;
  }
}

/** Which sleeve and side engage each gear state, and the clutch it closes (0: K1, 1: K2). */
function dctGears(box: Gearbox): Array<{ sleeve: string; side: number; clutch: 0 | 1 }> {
  const out: Array<{ sleeve: string; side: number; clutch: 0 | 1 }> = [];
  for (const s of box.states) {
    if (s.kind !== 'gear') continue;
    const clutch = s.closed.includes(K1) ? 0 : s.closed.includes(K2) ? 1 : null;
    for (const place of box.spec.sleeves ?? []) {
      const side = s.closed.includes(place.front ?? '') ? -1 : s.closed.includes(place.back ?? '') ? 1 : 0;
      if (side && clutch !== null) out.push({ sleeve: place.id, side, clutch });
    }
  }
  return out;
}

class DctTableModel extends Wrapped {
  private readonly frame: DctFrame;
  private readonly gears: Array<{ sleeve: string; side: number; clutch: 0 | 1 }>;
  private readonly clutch: [number, number] = [0, 0];

  constructor(box: Gearbox, desc: DctDesc, quality: MeshQuality) {
    super(new DctModel(box, desc, { quality }));
    this.gears = dctGears(box);
    this.frame = { angles: [], sleeves: {}, meshPower: [], clutch: this.clutch };
  }

  update(frame: GearboxFrame): void {
    // The clutch of the gear whose sleeve is in glows with it.
    this.clutch[0] = 0;
    this.clutch[1] = 0;
    for (const g of this.gears) this.clutch[g.clutch] = Math.max(this.clutch[g.clutch], Math.max(0, (frame.sleeves[g.sleeve] ?? 0) * g.side));
    const f = this.frame;
    f.angles = frame.angles;
    f.sleeves = frame.sleeves;
    f.meshPower = frame.meshPower;
    (this.inner as DctModel).update(f);
  }
}

class DogTableModel extends Wrapped {
  private readonly frame: SequentialFrame;
  /** Per ring, the drum stop of its front and back gear; the drum stop of neutral. */
  private readonly rings: Array<{ id: string; front: number; back: number }>;
  private readonly neutral: number;
  /** Per mesh, the gear it belongs to. */
  private readonly meshGear: string[];

  constructor(box: Gearbox, desc: SequentialDesc, quality: MeshQuality) {
    super(new SequentialModel(box, desc, { quality, bikeParts: false }));
    this.neutral = desc.drum.indexOf('N');
    const poses = drumPoses(desc);
    this.rings = desc.rings.map((r) => ({
      id: r.id,
      front: poses.findIndex((p) => p[r.id] === -1),
      back: poses.findIndex((p) => p[r.id] === 1),
    }));
    this.meshGear = box.meshes.map((m) => m.a.slice(m.a.indexOf('-') + 1));
    this.frame = { angles: [], crank: 0, drum: this.neutral, glow: 0, path: null };
  }

  update(frame: GearboxFrame): void {
    const f = this.frame;
    f.angles = frame.angles;
    // The drum stands between neutral and the gear of the ring that is furthest in.
    let drum = this.neutral;
    let reach = 0;
    for (const r of this.rings) {
      const p = frame.sleeves[r.id] ?? 0;
      const stop = p < 0 ? r.front : r.back;
      if (Math.abs(p) > reach && stop >= 0) {
        reach = Math.abs(p);
        drum = this.neutral + (stop - this.neutral) * reach;
      }
    }
    f.drum = drum;
    let glow = 0;
    let path: string | null = null;
    for (let j = 0; j < frame.meshPower.length; j++) {
      const p = frame.meshPower[j] ?? 0;
      if (p > glow) {
        glow = p;
        path = this.meshGear[j] ?? null;
      }
    }
    f.glow = glow;
    f.path = path;
    (this.inner as SequentialModel).update(f);
  }
}

function dctTableLayout(desc: DctDesc): TableLayout {
  const speedOf = (s: StateInfo): number | 'R' => (s.name === 'R' ? 'R' : Number(s.name));
  return {
    kind: 'dct',
    title: t('Коробка з двома зчепленнями'),
    factory: desc,
    finalDrive: dctFinalRatio(desc, 0),
    demo: false,
    finalInside: true,
    build: (x) => buildGearbox(dctSpec(x as DctDesc)),
    model: (box, quality) => new DctTableModel(box, desc, quality),
    ratios: (x) => dctRatios(x as DctDesc),
    reverse: (x) => dctReverseRatio(x as DctDesc),
    shafts: (box, state) => {
      if (state?.kind !== 'gear' || state.ratio === null) return { output: null, diff: null };
      const own = dctSpeedRatio(box, desc, state, speedOf(state));
      return { output: own === null ? null : Math.sign(state.ratio) * Math.abs(own), diff: state.ratio };
    },
    note: (_box, state) => {
      if (state?.kind !== 'gear' || state.ratio === null) return t('Обидва зчеплення розімкнені: вторинні вали й диференціал стоять');
      const speed = speedOf(state);
      if (speed === 'R') return t('Стиснуте K1: задній хід через вал заднього ходу, колеса крутяться назад');
      return sideOf(speed) === 0 ? t('Стиснуте K1: внутрішній вал і непарна передача') : t('Стиснуте K2: порожнистий вал і парна передача');
    },
  };
}

function dogTableLayout(desc: SequentialDesc, finalDrive: number): TableLayout {
  return {
    kind: 'sequential',
    title: t('Кулачкова послідовна коробка'),
    factory: desc,
    finalDrive,
    demo: false,
    finalInside: false,
    build: (x) => buildGearbox(sequentialSpec(x as SequentialDesc)),
    model: (box, quality) => new DogTableModel(box, desc, quality),
    ratios: (x) => (x as SequentialDesc).speeds.map((p) => p.teeth[1] / p.teeth[0]),
    reverse: () => null,
    // The countershaft turns against the mainshaft (one mesh); the axle behind it turns the wheels forward.
    shafts: (_box, state) => ({ output: state?.kind === 'gear' && state.ratio !== null ? Math.abs(state.ratio) : null, diff: null }),
    note: (_box, state) => {
      if (state?.kind !== 'gear') return t('Кулачкові кільця посередині: шестерні вторинного вала крутяться вільно');
      return t('Кулачки кільця тримають шестерню {gear}-ї передачі на вторинному валу: одне зачеплення', { gear: state.name });
    },
  };
}
