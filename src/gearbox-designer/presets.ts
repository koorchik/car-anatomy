// Starting points of the gearbox designer: a copy of every catalogue gearbox that sits in a car of the site, boxes
// with a real box's published ratios whose teeth the designer picks (Porsche's PDK, stage K10b), and a few
// deliberately odd boxes from the plan (a straight-cut racing box, ten speeds, a single cone on first) with a
// front-drive dual-clutch box and a racing dog box of the designer's own.
//
// A copy keeps the record's teeth as pairs set by hand, so it is the catalogue box tooth for tooth, and the record's
// car as its car: the same engine, mass, tyre and road load (drivetrain-vehicle 7 drives both). Its ladder is fitted
// to its ratios, so taking a pair back to the picker changes little. What the records do not say (synchronisers,
// damper, the Civic's clutch, the differentials' missing values) is the core's estimate, as the whole model takes it.

import { carById } from '../data/cars.ts';
import { driveCarById } from '../data/drive-cars.ts';
import { engineById } from '../data/engines.ts';
import { ALL_GEARBOXES } from '../data/gearboxes.ts';
import { catalogueTorqueMap } from '../designer/torque-map.ts';
import type { GearboxRecord } from '../drivetrain/catalogue.ts';
import type { DriveCar } from '../drivetrain/drive-car.ts';
import type { Driveline } from '../drivetrain/driveline-record.ts';
import { dryClutch } from '../drivetrain/elements.ts';
import { helixForCentre } from '../drivetrain/gear-geometry.ts';
import { peakTorque } from '../engine/torque-map.ts';
import { knowNameAround, knowNames } from '../i18n/site-names.ts';
import { t } from '../i18n/t.ts';
import { G, Millimetres } from '../shared/units.ts';
import { drivingMassKg } from '../vehicle/car.ts';
import { AIR_DENSITY } from '../vehicle/constants.ts';
import { roadLoadCoeffs } from '../vehicle/road-load.ts';
import { DCT_CARS } from '../data/gearboxes/dct.ts';
import { drivenSize, resolveGearboxDesign, typeStart } from './constraints.ts';
import { hasDesignCopy } from './copyable.ts';
import { mainAxle, ownLine } from './line-car.ts';
import { designDiff } from './vehicle.ts';
import { axleOutside, DEFAULT_GEARBOX_DESIGN, GEAR_COUNTS, ladder, type GearboxDesign, type GearboxType, type PairSetting } from './design.ts';
import { clampToHold, clutchHoldNm } from './vehicle.ts';
import { isCarId, type BodyCarId } from '../data/ids.ts';

/**
 * Porsche's US specifications give the 911 Carrera T's manual a 9.0 in (229 mm) clutch; the others take the core's 228 mm.
 * @source gearboxes/published-clutch
 */
const PUBLISHED_CLUTCH_MM: Readonly<Partial<Record<BodyCarId, number>>> = { 'porsche-911-carrera-t-992': 229 };
/** @source gearboxes/dry-clutch */
const DEFAULT_CLUTCH_MM = 228;

/** Progression that brings the ladder nearest these ratios, in the logarithm, to a hundredth. */
function fitProgression(d: GearboxDesign, ratios: number[]): number {
  let best = { p: 0, err: Infinity };
  for (let i = 0; i <= 100; i++) {
    const p = i / 100;
    const l = ladder({ ...d, progression: p });
    const err = l.reduce((s, v, k) => s + (Math.log(v) - Math.log(ratios[k]!)) ** 2, 0);
    if (err < best.err) best = { p, err };
  }
  return best.p;
}

const mostCommon = (values: number[]): number => {
  const counts = new Map<number, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]![0];
};

/** The same parts of a car whose engine turns both axles (line.ts): the axle a design's own fields set, and the clutch. */
function awdParts(carId: BodyCarId): Pick<DriveCar, 'finalDrive' | 'differential'> & { dynamics: { clutch: Driveline['clutch'] } } | null {
  const line = isCarId(carId) ? ownLine(carId) : null;
  if (!line) return null;
  const { finalDrive, device } = line[mainAxle(line)]!;
  return { finalDrive, differential: device.kind === 'twin-clutch' || device.kind === 'superposition' ? { kind: 'open' } : device, dynamics: { clutch: line.clutch } };
}

const copyName = (record: GearboxRecord, carId: BodyCarId): string => `${record.name} · ${carById(carId)!.name}`;

const catalogueNames = new Set(
  ALL_GEARBOXES.flatMap((g) => {
    const car = g.car ?? DCT_CARS[g.id]?.car;
    return car ? [copyName(g, car)] : [];
  }),
);

knowNames([...catalogueNames, t('Випадкова коробка'), t('Прямозуба гоночна'), t('Десять передач'), t('Два зчеплення, передній привід'), t('Кулачкова гоночна'), t('Один конус на першій')]);
knowNameAround((t) => t('Моя {name}, змінена'), catalogueNames);

/** A changed gearbox is no longer the car's own, so a name out of the catalogue says so; the visitor's own name stays. */
export const changedName = (name: string): string => (catalogueNames.has(name) ? t('Моя {name}, змінена', { name }) : name);

/** A catalogue gearbox in its car as a design; throws for a record hasDesignCopy (copyable.ts) refuses. */
export function designFromRecord(record: GearboxRecord): GearboxDesign {
  if (!record.car) throw new Error(`${record.id} sits in no car`);
  const car = carById(record.car)!;
  const drive = driveCarById(record.car) ?? awdParts(record.car);
  if (!drive) throw new Error(`no DriveCar for ${record.car}`);
  const layout = record.layout;
  if (layout.kind === 'planetary') throw new Error(`${record.id}: the designer has no planetary type`);
  if (layout.kind === 'power-split') throw new Error(`${record.id}: the designer has no power-split type`);
  if (layout.kind === 'cvt') throw new Error(`${record.id}: the designer has no CVT type`);
  // The dog box is a motorcycle's; a dual-clutch box in a car of the site comes in through its published ratios.
  if (layout.kind === 'sequential') throw new Error(`${record.id}: a motorcycle's dog box sits in no car`);
  if (layout.kind === 'dct') return dctDesignFromRecord(record);
  const alpha = layout.desc.pressureAngle;
  const a = layout.desc.centreMm;
  const pair = (p: { teeth: [number, number]; module: number; faceWidth: number; shift?: [number, number] }): PairSetting => ({
    teeth: [p.teeth[0], p.teeth[1]], module: p.module, faceWidth: p.faceWidth, shift: p.shift ? [p.shift[0], p.shift[1]] : [0, 0],
  });
  const speeds = layout.kind === 'layshaft' ? layout.desc.speeds : layout.desc.speeds;
  const pairs = speeds.map((s) => (s === 'direct' ? null : pair(s)));
  const directGear = layout.kind === 'layshaft' ? layout.desc.speeds.indexOf('direct') + 1 : 0;
  const main = layout.kind === 'layshaft' ? pair(layout.desc.main) : null;
  const mainRatio = main ? main.teeth[1] / main.teeth[0] : 1;
  const ratios = pairs.map((p) => (p ? (p.teeth[1] / p.teeth[0]) * mainRatio : 1));
  const helices = pairs.flatMap((p) => (p ? [helixForCentre(a, Millimetres(p.module), p.teeth[0], p.teeth[1], alpha, p.shift[0] + p.shift[1])] : []));
  const modules = pairs.slice(1).flatMap((p) => (p ? [p.module] : []));
  const module = mostCommon(modules);
  const faceAtModule = pairs.find((p, i) => i > 0 && p && p.module === module)!.faceWidth;
  const r = layout.desc.reverse!;
  const rl = roadLoadCoeffs(car);
  const m = drivingMassKg(car);
  const engine = engineById(car.engine)!;
  const clutchMm = PUBLISHED_CLUTCH_MM[car.id] ?? drive.dynamics?.clutch?.outerMm ?? DEFAULT_CLUTCH_MM;
  const clampN = drive.dynamics?.clutch?.clampN ?? dryClutch(peakTorque(catalogueTorqueMap(engine)).nm, clutchMm, (2 * clutchMm) / 3).clampN;
  const diff = drive.differential;
  const final = layout.kind === 'transaxle' ? layout.desc.final : null;
  const d: GearboxDesign = {
    ...DEFAULT_GEARBOX_DESIGN,
    name: copyName(record, car.id),
    type: layout.kind as GearboxType,
    gears: pairs.length,
    firstRatio: ratios[0]!,
    topRatio: ratios[ratios.length - 1]!,
    directGear,
    ratios: pairs.map(() => null),
    pairs,
    mainPair: main,
    reverseRatio: record.published.reverse ?? DEFAULT_GEARBOX_DESIGN.reverseRatio,
    reverse: { teeth: [...r.teeth], module: r.module, helix: r.helix, faceWidth: r.faceWidth, ...('shift' in r && r.shift ? { shift: [...r.shift] } : {}) },
    finalDrive: layout.kind === 'layshaft' ? drive.finalDrive.ratio : (record.published.finalDrive ?? final!.teeth[1] / final!.teeth[0]),
    finalPair: !final
      ? null
      : final.kind === 'helical'
        ? { teeth: [final.teeth[0], final.teeth[1]], module: final.module, faceWidth: final.faceWidth, helix: helixForCentre(final.centreMm, final.module, final.teeth[0], final.teeth[1], alpha), shift: 0 }
        : { teeth: [final.teeth[0], final.teeth[1]], module: final.module, faceWidth: final.faceWidth, helix: 0, shift: final.shift },
    module,
    lowModule: pairs[0]!.module,
    mainModule: main ? main.module : final!.module,
    pressureAngle: alpha,
    helix: Math.round(helices.reduce((s, h) => s + h, 0) / helices.length),
    faceWidth: faceAtModule,
    centreMm: a,
    cones: pairs.map(() => 1),
    clutchMm,
    clampN,
    ...designDiff(diff),
    car: car.id,
    engine: car.engine,
    massKg: m,
    drive: car.drive === 'fwd' ? 'fwd' : 'rwd',
    frontShare: car.body.frontShare,
    tyreSize: drivenSize(car.id, car.drive === 'fwd' ? 'fwd' : 'rwd'),
    tyre: car.tyre.id,
    cdA: (2 * rl.c) / AIR_DENSITY,
    crr: rl.a / (m * G),
    factory: { gearbox: record.id },
  };
  d.progression = fitProgression(d, ratios);
  return resolveGearboxDesign(d);
}

/**
 * A dual-clutch gearbox in its car as a design (the 718 Cayman GT4's PDK). The designer lays both output shafts at one
 * centre distance (dct-layout.ts), so a copy cannot be the record tooth for tooth, as publishedRatioPresets' PDK of the
 * 911 is not: the published ratios are typed in, first to fourth keep the record's reconstructed teeth at its first
 * output shaft's centre distance, and the designer picks the rest, reverse and the final drive's pairs for the
 * published figures. The clutch is K1's diameter and clamp; the car, its differential and its mass are the record's
 * car's, as for every copy. It keeps the record as its factory: the figures the page compares with are the record's.
 */
function dctDesignFromRecord(record: GearboxRecord): GearboxDesign {
  const car = carById(record.car!)!;
  const drive = driveCarById(record.car!)!;
  if (record.layout.kind !== 'dct') throw new Error(`${record.id} is no dual-clutch box`);
  const desc = record.layout.desc;
  const ratios = record.published.ratios;
  if (ratios.length !== desc.speeds.length || record.published.reverse === null || !record.published.finalDrive) {
    throw new Error(`${record.id}: a dual-clutch copy needs every published ratio, reverse and the final drive`);
  }
  const rl = roadLoadCoeffs(car);
  const m = drivingMassKg(car);
  const diff = drive.differential;
  const upper = desc.speeds.slice(1);
  const module = mostCommon(upper.map((p) => p.module));
  const drv = car.drive === 'fwd' ? 'fwd' : 'rwd';
  const d: GearboxDesign = {
    ...DEFAULT_GEARBOX_DESIGN,
    name: copyName(record, car.id),
    type: 'dct',
    gears: ratios.length,
    firstRatio: ratios[0]!,
    topRatio: ratios[ratios.length - 1]!,
    directGear: 0,
    ratios: [...ratios],
    pairs: desc.speeds.map((p) => (p.output === 0 && p.shares === undefined ? { teeth: [p.teeth[0], p.teeth[1]], module: p.module, faceWidth: p.faceWidth, shift: p.shift ? [p.shift[0], p.shift[1]] : [0, 0] } : null)),
    mainPair: null,
    reverseRatio: record.published.reverse,
    reverse: null,
    finalDrive: record.published.finalDrive,
    finalPair: null,
    module,
    lowModule: desc.speeds[0]!.module,
    mainModule: desc.final.module,
    faceWidth: upper.find((p) => p.module === module)!.faceWidth,
    centreMm: desc.outputs[0]!.centreMm,
    cones: desc.speeds.map((p) => p.cones ?? 1),
    clutch: 'wet',
    clutchMm: 2 * desc.clutches.odd.rOut,
    clampN: desc.clutches.odd.clampN,
    damper: 'dmf',
    ...designDiff(diff),
    car: car.id,
    engine: car.engine,
    massKg: m,
    drive: drv,
    frontShare: car.body.frontShare,
    tyreSize: drivenSize(car.id, drv),
    tyre: car.tyre.id,
    cdA: (2 * rl.c) / AIR_DENSITY,
    crr: rl.a / (m * G),
    factory: { gearbox: record.id },
  };
  d.progression = fitProgression(d, ratios);
  return resolveGearboxDesign(d);
}

export interface GearboxPreset {
  id: string;
  name: string;
  design: GearboxDesign;
  /** The catalogue record whose published figures the preset follows, when it is not a copy (scripts/gearbox-table.ts). */
  record?: string;
  /** What in it is published and what is not, shown under the presets while the design is the preset's. */
  note?: string;
}

/** Copies of the catalogue: every gearbox record that sits in a car of the site. */
export const catalogueGearboxPresets = (): GearboxPreset[] =>
  ALL_GEARBOXES.filter(hasDesignCopy).map((g) => {
    const design = designFromRecord(g);
    return { id: g.id, name: design.name, design };
  });

/**
 * Moves a design to another type with what that type usually has: a layshaft box drives the rear wheels through a
 * propshaft and may have a direct gear; a transaxle has neither, and its final drive's module is a crown wheel's on a
 * rear-wheel-drive car; a dual-clutch box has six to eight speeds and two wet clutches; a dog box four to six speeds, a
 * propshaft to the rear axle and spur pairs. Hand-set teeth belong to the old shafts and go back to the picker.
 * @source gearboxes/designer-starts
 */
export function withGearboxType(d: GearboxDesign, type: GearboxType): GearboxDesign {
  const drive = axleOutside(type) ? 'rwd' : d.drive;
  const counts = GEAR_COUNTS[type];
  const n = Math.min(counts.max, Math.max(counts.min, d.gears));
  const start = typeStart(type, drive);
  const mainModule: Record<GearboxType, number> = { layshaft: 2, transaxle: drive === 'rwd' ? 6.5 : 2.5, dct: drive === 'rwd' ? 3.5 : 2.5, dog: d.mainModule };
  const moved = resolveGearboxDesign({
    ...d,
    // A catalogue copy's name ("box · car") names the box of the old type.
    name: d.factory || d.name.includes(' · ') ? '' : d.name,
    type,
    drive,
    gears: n,
    ratios: Array(n).fill(null),
    directGear: type === 'layshaft' ? (d.topRatio >= 0.999 ? n : 0) : 0,
    pairs: Array(n).fill(null),
    cones: Array.from({ length: n }, (_, i) => d.cones[i] ?? 1),
    mainPair: null,
    reverse: null,
    finalPair: null,
    mainModule: mainModule[type],
    // Out of a dual-clutch box comes the starting design's dry clutch; into one, its wet packs.
    clutch: type === 'dct' ? 'wet' : d.type === 'dct' ? DEFAULT_GEARBOX_DESIGN.clutch : d.clutch,
    // A dog box comes with straight-cut teeth; out of one, the helix of its type's start.
    helix: d.type === 'dog' && type !== 'dog' ? start.helix : d.helix,
    tyreSize: drivenSize(d.car, drive),
    factory: null,
  });
  // The clamp of a wet pack's eight faces would let a dry disc's two slip: the new clutch is sized for the same torque.
  if ((type === 'dct') === (d.type === 'dct')) return moved;
  return resolveGearboxDesign({ ...moved, clampN: Math.round(clampToHold(moved, clutchHoldNm(d)) / 100) * 100 });
}

/**
 * Boxes with a real box's published ratios in the car it sits in. Porsche's eight-speed PDK of the 911 Carrera T
 * (992): its ratios, reverse, final drive and K1's 8.7 in (221 mm) clutch are Porsche's (src/data/gearboxes/dct.ts,
 * primary). First to fourth keep the record's reconstructed teeth at its first output shaft's 82 mm; the designer
 * picks the rest at the same centre (the record has 78 mm for the second shaft, which the designer does not have), and
 * lays the box out by its own rules (dct-layout.ts). The car is the site's 911 Carrera T record, whose mass is the
 * manual car's: the PDK car's extra weight is not in it. Not a copy of the record, so no factory figures.
 * @source gearboxes/designer-starts
 */
export function publishedRatioPresets(): GearboxPreset[] {
  const pdk = ALL_GEARBOXES.find((g) => g.id === 'dct')!;
  const car = DCT_CARS['dct']!;
  const manual = ALL_GEARBOXES.find((g) => g.car === car.car && g.layout.kind === 'transaxle')!;
  const body = designFromRecord(manual);
  const ratios = pdk.published.ratios;
  const desc = pdk.layout.kind === 'dct' ? pdk.layout.desc : null;
  if (!desc) throw new Error('the dct record is a dual-clutch box');
  const name = copyName(pdk, car.car!);
  const d: GearboxDesign = {
    ...withGearboxType(body, 'dct'),
    name,
    gears: ratios.length,
    firstRatio: ratios[0]!,
    topRatio: ratios[ratios.length - 1]!,
    ratios: [...ratios],
    pairs: desc.speeds.map((p, i) => (i < 4 ? { teeth: [p.teeth[0], p.teeth[1]], module: p.module, faceWidth: p.faceWidth, shift: p.shift ? [p.shift[0], p.shift[1]] : [0, 0] } : null)),
    cones: desc.speeds.map((p) => p.cones ?? 1),
    reverseRatio: pdk.published.reverse!,
    finalDrive: pdk.published.finalDrive!,
    engine: car.engine,
    // The upper speeds' module and width as the record's 2-2.25 mm pairs; the crown wheel's module as the record's.
    module: 2.25,
    lowModule: desc.speeds[0]!.module,
    mainModule: desc.final.module,
    faceWidth: 18,
    centreMm: desc.outputs[0]!.centreMm,
    clutchMm: car.clutchMm![0],
    // The record's reconstructed clamp of K1 (src/data/gearboxes/dct.ts).
    clampN: 7100,
    factory: null,
  };
  d.progression = fitProgression(d, ratios);
  const note = t('Числа передач, заднього ходу й головної передачі та діаметр зовнішнього зчеплення опублікувала Porsche. Зубці 1–4-ї передач реконструйовано, решту підібрав конструктор, а маса авто взята з версії з механічною коробкою.');
  return [{ id: 'pdk-992', name, design: resolveGearboxDesign(d), record: pdk.id, note }];
}

/** The odd boxes of the plan. Their numbers are the designer's own, not a real car's. @source gearboxes/designer-starts */
export function oddGearboxPresets(): GearboxPreset[] {
  const D = DEFAULT_GEARBOX_DESIGN;
  const civic = ALL_GEARBOXES.find((g) => g.car === 'civic-type-r-fk8')!;
  const civicCar = designFromRecord(civic);
  const generic = (over: Partial<GearboxDesign>, n: number): GearboxDesign =>
    resolveGearboxDesign({ ...D, ...over, gears: n, ratios: Array(n).fill(null), pairs: Array(n).fill(null), cones: over.cones ?? Array(n).fill(1) });
  return [
    {
      // Straight-cut teeth: no axial force and a little more efficiency, a coarse module for strength, close ratios,
      // and the whine. The ratios sit on the coarser grid spur pairs allow.
      id: 'spur-race',
      name: t('Прямозуба гоночна'),
      design: generic({ name: t('Прямозуба гоночна'), helix: 0, module: 2.25, lowModule: 2.5, mainModule: 2.5, faceWidth: 22, centreMm: 80, firstRatio: 2.5, topRatio: 1, directGear: 5, progression: 0.6 }, 5),
    },
    {
      id: 'ten-speed',
      name: t('Десять передач'),
      design: generic({ name: t('Десять передач'), firstRatio: 5, topRatio: 0.75, directGear: 0, progression: 0.3, centreMm: 84 }, 10),
    },
    {
      // A dual-clutch box beside a transverse engine: seven speeds on two output shafts, a pinion on each driving one
      // ring gear, as VW's boxes do; the numbers are the designer's.
      id: 'dct-fwd',
      name: t('Два зчеплення, передній привід'),
      design: resolveGearboxDesign({
        ...withGearboxType(civicCar, 'dct'), name: t('Два зчеплення, передній привід'), gears: 7, ratios: Array(7).fill(null), pairs: Array(7).fill(null),
        firstRatio: 3.6, topRatio: 0.75, progression: 0.45, finalDrive: 4.1, module: 2.5, lowModule: 3, mainModule: 2.5, faceWidth: 20, centreMm: 84,
        clutchMm: 210, clampN: 6500, cones: [3, 3, 2, 2, 1, 1, 1],
      }),
    },
    {
      // A racing dog box: few big dogs with a wide free angle, straight-cut teeth on a coarse module, close ratios, flat
      // shifts with the ignition cut (research §5); the numbers are the designer's.
      id: 'dog-race',
      name: t('Кулачкова гоночна'),
      design: resolveGearboxDesign({
        ...withGearboxType(D, 'dog'), name: t('Кулачкова гоночна'), gears: 6, ratios: Array(6).fill(null), pairs: Array(6).fill(null), cones: Array(6).fill(1),
        firstRatio: 2.6, topRatio: 1, progression: 0.5, finalDrive: 4.1, module: 2.75, faceWidth: 22, centreMm: 86, dogs: 5, dogBacklashDeg: 30,
      }),
    },
    {
      // Triple cones where the speed gaps are widest, as on the DQ250's 1–3 (research §4.1), but a single one on first:
      // the downshift into first is the slow one.
      id: 'single-cone-first',
      name: t('Один конус на першій'),
      design: resolveGearboxDesign({
        ...civicCar, name: t('Один конус на першій'), pairs: civicCar.pairs.map(() => null), reverse: null, finalPair: null, factory: null,
        cones: [1, 3, 3, 2, 1, 1],
      }),
    },
  ];
}
