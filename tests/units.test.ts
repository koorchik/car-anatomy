import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { finiteNumber, oneOf, quantityIn, quantityInText } from '../src/shared/parse.ts';
import { resolveDesign } from '../src/designer/constraints.ts';
import { DEFAULT_DESIGN, type Design, type DesignPatch } from '../src/designer/design.ts';
import type { Engine } from '../src/engine/kinematics.ts';
import type { CrankInput, CrankLoad } from '../src/engine/load.ts';
import { fullLoadNm, type EngineTorqueMap } from '../src/engine/torque-map.ts';
import type { EngineSpec } from '../src/engine/spec.ts';
import { sampleK2, type K2Moment, type K2Record } from '../src/drive-layout/k2-record.ts';
import { rollingSpeeds, type CarDrive } from '../src/drivetrain/car-model.ts';
import type { GearboxRecord } from '../src/drivetrain/catalogue.ts';
import { stallTorque } from '../src/drivetrain/converter.ts';
import { defineDriveCar } from '../src/drivetrain/define-record.ts';
import type { DriveCar } from '../src/drivetrain/drive-car.ts';
import { transverse } from '../src/drivetrain/gear-geometry.ts';
import { roadSpeedKmh } from '../src/drivetrain/table-figures.ts';
import { morphPivot } from '../src/suspension-designer/pivot-morph.ts';
import type { AxleParams } from '../src/suspension-designer/design.ts';
import { wheelCentreZM } from '../src/suspension-designer/geometry.ts';
import { carPointToAxle } from '../src/suspension/car-chassis.ts';
import { coilForce, dampingFromZeta } from '../src/suspension/forces.ts';
import type { Axle, CornerSample } from '../src/suspension/kinematics.ts';
import type { AxlePoint, BumpStopSpec, Rod } from '../src/suspension/spec.ts';
import { carFrameToCg, cgToCarFrame, type CarPoint, type CarRecord, type CgPoint } from '../src/vehicle/car.ts';
import { containsBox, containsPoint, engineBoxInCar, engineCoreBox, engineToCar, wheelCentre } from '../src/vehicle/packaging.ts';
import { sideForceMoment } from '../src/suspension/steering-forces.ts';
import { roadLoadCoeffs, roadLoadN } from '../src/vehicle/road-load.ts';
import { outerDiameterM } from '../src/vehicle/tyre-size.ts';
import { lateralPeakN, longitudinalPeakN, mfForces, newMfForces, newTyreForces, stepTyre, type LongitudinalTyre, type Tyre, type TyreLongState, type TyreState } from '../src/vehicle/tyre.ts';
import type { VehicleCommand } from '../src/vehicle/vehicle-command.ts';
import type { VehicleFrame } from '../src/vehicle/vehicle-frame.ts';
import type { VehicleReadings } from '../src/vehicle/vehicle-load.ts';
import {
  absoluteToGauge, type Along, type Bar, BarAbsolute, type BarDifference, BarGauge, barToKpa, barToPa, CamDegrees, camToCrankDeg, Celsius,
  celsiusToKelvin, CrankDegrees, type CrankNm, CrankRadPerS, CrankRpm, crankToCamDeg, DEG_PER_RAD, Degrees, degToRad, type FrictionCoefficient, G,
  gaugeToAbsolute, Gravities, gravitiesToMps2, type Hertz, HP_PER_KW, hpToKw, type Inches, type Joules, KelvinAbsolute, type KelvinDifference,
  kelvinToCelsius, KG_PER_LB, KGF_N, type Kilograms, Kilopascals, Kilowatts, KMH_PER_MPH, KMH_PER_MPS, kmhToMps, KmPerH, kpaToBar, KW_PER_HP, kwToHp,
  kwToW, Litres, LitresPerMin, M_PER_FT, M_PER_IN, M_PER_SCENE, Metres, MetresPerS, type MetresPerS2, MetricHp, Millimetres, Milliseconds, mm2ToM2,
  mmToM, mmToScene, mps2ToGravities, MPS_PER_MPH, mpsToKmh, msToS, mToMm, N_PER_LBF, type NewtonMetres, type Newtons, NewtonsPerMetre, NewtonsPerMm,
  nPerMmToNPerM, nPerMToNPerMm, type Of, PA_PER_ATM, Pascals, paToBar, perMinToPerS, perSToPerMin, type Plain, type Quantity, RAD_PER_DEG,
  RAD_S_PER_RPM, Radians, RadPerS, radSToRpm, radToDeg, Rpm, RPM_PER_RAD_S, rpmToRadS, SCENE_PER_M, SCENE_PER_MM, sceneToM, sceneToMm, SceneUnits,
  Seconds, SlipRatio, SquareMillimetres, sToMs, Watts, type WheelNm, type WheelRadPerS, wToKw,
} from '../src/shared/units.ts';

/**
 * What the compiler has to refuse: `npx tsc --noEmit` fails on a @ts-expect-error with no error under it, so a unit
 * that stops being checked breaks the build. Never called.
 */
export function refused(m: Metres, mm: Millimetres, rpm: Rpm, engine: CrankRpm, w: RadPerS, gauge: BarGauge, absolute: BarAbsolute): void {
  const takesMetres = (_: Metres): void => {};
  const takesCrank = (_: CrankRpm): void => {};
  const takesBar = (_: Bar): void => {};
  const takesGauge = (_: BarGauge): void => {};
  const takesNumber = (_: number): void => {};
  // Goes: the unit itself, a kind where its unit is asked for, a quantity where a number is.
  takesMetres(m);
  takesBar(gauge);
  takesBar(absolute);
  takesNumber(mm);
  takesMetres(Metres(m * 2 + mm / 1000));
  // @ts-expect-error a bare number has no unit
  takesMetres(3);
  // @ts-expect-error arithmetic gives a bare number
  takesMetres(m + m);
  // @ts-expect-error another unit
  takesMetres(mm);
  // @ts-expect-error naming a quantity's unit again does not convert it
  takesMetres(Metres(mm));
  // An assertion names the unit of a bare number too, and leaves nothing at run time; it does not convert either.
  takesMetres((m + m) as Metres);
  // @ts-expect-error millimetres as metres
  takesMetres(mm as Metres);
  // @ts-expect-error absolute pressure as gauge
  takesGauge(absolute as BarGauge);
  // @ts-expect-error rad/s for rpm
  takesCrank(w);
  // @ts-expect-error some speed for the crank's
  takesCrank(rpm);
  takesCrank(CrankRpm(rpm));
  // @ts-expect-error the crank's speed is no radians per second
  radSToRpm(engine);
  // @ts-expect-error absolute pressure for gauge
  takesGauge(absolute);

  const felt: { x: Metres } & Along<'body'> = { x: m };
  const inCar = (_: { x: Metres } & Along<'car'>): void => {};
  inCar({ x: m });
  // @ts-expect-error components along the body's axes for the car's
  inCar(felt);

  interface Car { massKg: Kilograms; tyre: { radiusM: Metres }; name: string }
  const written: Plain<Car> = { massKg: 1410, tyre: { radiusM: 0.31 }, name: 'x' };
  // @ts-expect-error the written record is not the typed one until a parser makes it so
  const typed: Car = written;
  void typed;
}

/** The kinds, the frames under `as` and the units themselves: refused as above. Never called. */
export function refusedKinds(
  gauge: BarGauge, absolute: BarAbsolute, crankDeg: CrankDegrees, camDeg: CamDegrees, crank: CrankRpm, crankW: CrankRadPerS, wheelW: WheelRadPerS,
  hot: KelvinAbsolute, rise: KelvinDifference, celsius: Celsius, slip: SlipRatio, mu: FrictionCoefficient, torque: NewtonMetres, force: Newtons,
  soft: NewtonsPerMetre, hp: MetricHp, kpa: Kilopascals, mps: MetresPerS, a: MetresPerS2, m: Metres, mm: Millimetres,
): void {
  const takes = <Q extends number>(_: NoInfer<Q>): void => {};
  // @ts-expect-error a maker does not turn one kind into another: that is a conversion
  BarGauge(absolute);
  // @ts-expect-error the same for the shafts
  CrankRadPerS(wheelW);
  // @ts-expect-error and for an assertion
  void (wheelW as CrankRadPerS);
  // @ts-expect-error a wheel's speed for the crank's
  takes<CrankRadPerS>(wheelW);
  // @ts-expect-error cam degrees for the crank's
  takes<CrankDegrees>(camDeg);
  // @ts-expect-error the crank's degrees are halved for the cam, not renamed
  crankToCamDeg(camDeg);
  // @ts-expect-error a rise in temperature for a temperature
  kelvinToCelsius(rise);
  // @ts-expect-error degrees Celsius for kelvins
  takes<KelvinAbsolute>(celsius);
  // @ts-expect-error kelvins from absolute zero where the difference drives the heat
  takes<KelvinDifference>(hot);
  // @ts-expect-error slip for grip
  takes<FrictionCoefficient>(slip);
  // @ts-expect-error grip for slip, by assertion
  void (mu as SlipRatio);
  // @ts-expect-error a torque is no energy
  takes<Joules>(torque);
  // @ts-expect-error a torque is no force
  takes<Newtons>(torque);
  // @ts-expect-error N/m for N/mm: a spring a thousand times too soft
  takes<NewtonsPerMm>(soft);
  // @ts-expect-error horsepower for kilowatts
  kwToW(hp);
  // @ts-expect-error kilowatts for watts
  takes<Watts>(Kilowatts(1));
  // @ts-expect-error kilopascals for bar
  takes<Bar>(kpa);
  // @ts-expect-error metres per second for km/h
  kmhToMps(mps);
  // @ts-expect-error m/s² for gravities
  gravitiesToMps2(a);
  // @ts-expect-error adding to a quantity gives a bare number
  m += 1;
  // @ts-expect-error one of two units
  takes<Metres>(force > 0 ? m : mm);
  // @ts-expect-error comparing two units for equality
  void (m === mm);
  // @ts-expect-error a record with a field in another unit, by assertion
  void ({ x: mm } as { x: Metres });
  // @ts-expect-error a function that takes millimetres where one of metres is called
  const f: (x: Metres) => void = (x: Millimetres): void => void x;
  void f;

  // The kind goes along through a change of unit, either way.
  takes<CrankRadPerS>(rpmToRadS(crank));
  takes<CrankRpm>(radSToRpm(crankW));
  takes<BarAbsolute>(paToBar(barToPa(absolute)));
  // @ts-expect-error so a gauge pressure is one in pascals too
  takes<BarAbsolute>(paToBar(barToPa(gauge)));
  // @ts-expect-error and the crank's radians are not the cam's
  takes<Of<Radians, 'cam'>>(degToRad(crankDeg));

  // @ts-expect-error a misspelt unit is no new unit
  takes<Quantity<'m/s2'>>(0 as never);
  // @ts-expect-error nor is a misspelt kind a new kind
  takes<Of<Rpm, 'crnak'>>(0 as never);
}

/** The two frames of a car's points, the engine's own axes, and the records of the cars: refused as above. Never called. */
export function refusedFrames(car: CarRecord, inCar: CarPoint, inCg: CgPoint, engine: Engine, rim: Inches, mm: Millimetres): void {
  const toCg = carFrameToCg(car);
  const toCar = cgToCarFrame(car);
  // Goes: there, and back.
  toCar(toCg(inCar));
  containsPoint(engineBoxInCar(car, engine), wheelCentre(car, 'front', 'left'));
  // @ts-expect-error a point measured from the centre of mass, moved to it once more
  toCg(inCg);
  // @ts-expect-error the same the other way: the point was never moved
  toCar(inCar);
  // @ts-expect-error a point from the centre of mass in a box from the front axle
  containsPoint(car.packaging!.bay, inCg);
  // @ts-expect-error the engine's box in its own axes for the one in the car
  containsBox(car.packaging!.bay, engineCoreBox(engine));
  // @ts-expect-error a vector along the engine's axes is what engineToCar takes, not a point of the car
  engineToCar(car.mount, inCar);
  // @ts-expect-error along the car's axes, but still from the engine's front: no point of the car yet
  toCg(engineToCar(car.mount, engineCoreBox(engine).min));
  // @ts-expect-error a rim's inches for millimetres
  mmToM(rim);
  // @ts-expect-error and a tyre of a rim in millimetres
  outerDiameterM({ widthMm: mm, aspect: 40, rimIn: mm, speed: '' });
  // @ts-expect-error a car's file gives its record only through defineCar, which checks it
  const typed: CarRecord = {} as Plain<CarRecord>;
  void typed;
}

/** What a tyre and a wheel take, refused as above. Never called. */
export function refusedTyre(
  tyre: Tyre, along: LongitudinalTyre, state: TyreState, long: TyreLongState, engine: CrankRadPerS, wheel: WheelRadPerS, slip: SlipRatio, mu: FrictionCoefficient,
  turned: Degrees, angle: Radians, m: Metres, v: MetresPerS, kmh: KmPerH, force: Newtons, moment: NewtonMetres, dt: Seconds,
): void {
  const out = newTyreForces();
  // Goes: everything in its place.
  stepTyre(tyre, 'left', state, wheel, m, v, v, force, angle, 1, dt, out);
  // @ts-expect-error the crank's speed at a wheel
  stepTyre(tyre, 'left', state, engine, m, v, v, force, angle, 1, dt, out);
  // @ts-expect-error the same along the road alone, as the drivetrain sees a tyre
  along.step(long, engine, m, v, force, 1, dt, out);
  // @ts-expect-error camber in degrees
  stepTyre(tyre, 'left', state, wheel, m, v, v, force, turned, 1, dt, out);
  // Goes: an inclination in radians, and the 0 of an upright wheel.
  lateralPeakN(tyre.set, force, angle);
  longitudinalPeakN(tyre.set, force, 0);
  // @ts-expect-error the tyre's peak across on a wheel leaning by degrees
  lateralPeakN(tyre.set, force, turned);
  // @ts-expect-error and along, by a number that says no unit
  longitudinalPeakN(tyre.set, force, 1.5);
  // @ts-expect-error the peak friction for the slip it stands at
  mfForces(tyre.set, 'left', mu, angle, angle, force, 1, newMfForces());
  // @ts-expect-error the aligning moment for the load
  mfForces(tyre.set, 'left', slip, angle, angle, moment, 1, newMfForces());
  // @ts-expect-error a car's speed in km/h against the air
  roadLoadN(roadLoadCoeffs({} as CarRecord), kmh, angle);
  // @ts-expect-error newtons per radian of slip angle for newtons per metre of a spring
  nPerMToNPerMm(newMfForces().ky);
}

/** What an engine, its valve gear and a load on its crank take, refused as above. Never called. */
export function refusedEngine(
  design: Design, plain: DesignPatch, spec: EngineSpec, map: EngineTorqueMap, load: CrankLoad, input: CrankInput,
  crank: CrankRpm, crankW: CrankRadPerS, wheelW: WheelRadPerS, crankNm: CrankNm, wheelNm: WheelNm, cam: CamDegrees, gauge: BarGauge, bmep: BarDifference, dt: Seconds,
): void {
  // Goes: everything in its place, and a design written in plain numbers through the one door.
  fullLoadNm(map, crank);
  load.step({ ...input, omega: crankW, engineNm: crankNm }, dt);
  design = resolveDesign({ ...DEFAULT_DESIGN, ...plain });
  // @ts-expect-error a design written in plain numbers is none until resolveDesign has checked it
  design = { ...DEFAULT_DESIGN, ...plain };
  // @ts-expect-error a catalogue engine's bore in plain numbers, past the same door
  spec = { ...spec, bore: 84 };
  // @ts-expect-error radians per second for rpm
  fullLoadNm(map, crankW);
  // @ts-expect-error a wheel's speed at the crank
  input = { ...input, omega: wheelW };
  // @ts-expect-error a torque past the gears at the crank
  input = { ...input, engineNm: wheelNm };
  // @ts-expect-error the angle between the lobes is on the camshaft, the travel of a phaser on the crank
  design = { ...design, intakePhaseRange: cam };
  // @ts-expect-error the mean pressure on the pistons for the boost
  design = { ...design, boostBar: bmep };
  design = { ...design, boostBar: gauge };
}

/** What passes between a load and its driver, refused as above. Never called. */
export function refusedLoads(
  readings: VehicleReadings, frame: VehicleFrame, send: (c: VehicleCommand) => void,
  crank: CrankRpm, mps: MetresPerS, kmh: KmPerH, angle: Radians, sweep: Degrees, crankNm: CrankNm, wheelNm: WheelNm, slip: RadPerS,
): void {
  // Goes: the figures of a car at the hubs and at the plates, and a slope in radians.
  readings = { ...readings, wheelNm, clutchSlip: slip };
  frame = { ...frame, speed: mps, driveNm: wheelNm };
  send({ kind: 'vehicle', action: 'road', gradeRad: angle, surfaceMu: [1, 1, 1, 1] });
  // @ts-expect-error the engine's torque for the wheels': the gears lie between them
  readings = { ...readings, wheelNm: crankNm };
  // @ts-expect-error engine speed for the clutch's slip, which is in rad/s
  readings = { ...readings, clutchSlip: crank };
  // @ts-expect-error the speedometer's km/h for the car's speed
  frame = { ...frame, speed: kmh };
  // @ts-expect-error a slope in degrees
  send({ kind: 'vehicle', action: 'road', gradeRad: sweep, surfaceMu: [1, 1, 1, 1] });
}

/** What the drivetrain takes, refused as above. Never called. */
export function refusedDrivetrain(
  car: DriveCar, box: GearboxRecord, run: K2Record, moment: K2Moment, module: Millimetres, helix: Degrees, alphaT: Radians, m: Metres,
  crank: CrankRpm, turbine: Rpm, crankW: CrankRadPerS, wheelW: WheelRadPerS, crankNm: CrankNm, wheelNm: WheelNm, held: NewtonMetres, dt: Seconds,
): void {
  // Goes: everything in its place, and a record written in plain numbers through its door.
  transverse(module, helix, helix);
  stallTorque(crank, 200);
  roadSpeedKmh(crank, 1.2, 3.2, m);
  sampleK2(run, dt, moment);
  car = defineDriveCar({} as Plain<DriveCar>);
  // @ts-expect-error a car's file gives its record only through defineDriveCar, which checks it
  car = {} as Plain<DriveCar>;
  // @ts-expect-error nor does a gearbox's past defineGearbox
  box = {} as Plain<GearboxRecord>;
  // @ts-expect-error an angle in radians for the helix
  transverse(module, alphaT, helix);
  // @ts-expect-error a module in metres
  transverse(m, helix, helix);
  // @ts-expect-error the turbine's speed for the engine's: the converter slips between them
  stallTorque(turbine, 200);
  // @ts-expect-error the engine's radians per second for its rpm
  roadSpeedKmh(crankW, 1.2, 3.2, m);
  // @ts-expect-error a wheel's radius in millimetres
  roadSpeedKmh(crank, 1.2, 3.2, module);
  // @ts-expect-error the crank's speed for the driven wheels'
  rollingSpeeds({} as CarDrive, [], crankW);
  rollingSpeeds({} as CarDrive, [], wheelW);
  // @ts-expect-error the engine's torque at the hub it reaches through the gears
  wheelNm = crankNm;
  // @ts-expect-error the torque in the prop shaft for the crank's
  moment.crankNm = moment.shaftRearNm;
  // @ts-expect-error a row of the record is plain: whoever reads it names the unit
  held = run.data[0]!;
  void [car, box, wheelNm, held];
}

/** What a suspension takes, refused as above. Never called. */
export function refusedSuspension(
  axle: Axle, out: CornerSample, design: AxleParams, stop: BumpStopSpec, inAxle: AxlePoint, inCar: CarPoint, inCg: CgPoint,
  m: Metres, mm: Millimetres, angle: Radians, sweep: Degrees, soft: NewtonsPerMm, hz: Hertz, w: WheelRadPerS, kg: Kilograms, force: Newtons, moment: NewtonMetres,
): void {
  const rod = (_: Pick<Rod, 'body'>): void => {};
  // Goes: a hardpoint, a point of the car taken to its axle, travel in metres, a rate converted.
  rod({ body: inAxle });
  rod({ body: carPointToAxle(inCar, m) });
  axle.sample('left', m, m, out);
  coilForce(nPerMmToNPerM(design.thirdSpringNmm), m, m);
  // @ts-expect-error a point of the car measured from its front axle, not from this one
  rod({ body: inCar });
  // @ts-expect-error nor is one from the centre of mass
  rod({ body: inCg });
  // @ts-expect-error a hardpoint of an axle is no point of the car
  carPointToAxle(inAxle, m);
  // @ts-expect-error travel in millimetres
  axle.sample('left', mm, m, out);
  // @ts-expect-error a rate in N/mm where the force law takes N/m
  coilForce(soft, m, m);
  // @ts-expect-error the gain of camber per metre of travel for the camber
  angle = out.camberGain;
  // @ts-expect-error a design's millimetres for the axle's metres
  stop = { ...stop, gapM: design.trackMm };
  // @ts-expect-error a design's camber is in degrees, a sample's in radians
  out.camber = design.camberDeg;
  // @ts-expect-error and its arms do not take metres
  design = { ...design, lowerArmMm: m };
  // @ts-expect-error a tyre is not drawn from a rim in millimetres
  wheelCentreZM({ ...design, rimIn: mm });
  // @ts-expect-error a sweep in radians
  morphPivot(angle);
  morphPivot(sweep);
  // @ts-expect-error the caster and the kingpin's inclination in degrees
  sideForceMoment(force, moment, m, sweep, sweep);
  // @ts-expect-error the aligning moment and the side force the wrong way round
  sideForceMoment(moment, force, m, angle, angle);
  // @ts-expect-error a wheel's turning for the body's frequency
  dampingFromZeta(0.3, w, kg, 1);
  dampingFromZeta(0.3, hz, kg, 1);
}

/**
 * What the compiler lets through, written down so that nobody counts on it (docs/units.md). A line that stops
 * compiling here is good news: move it above. Never called.
 */
// The any is one of the ways round shown here.
// oxlint-disable-next-line typescript/no-explicit-any
export function unseen(m: Metres, mm: Millimetres, celsius: Celsius, ax: MetresPerS2, ay: MetresPerS2, absolute: BarAbsolute, n: number, anything: any): void {
  const takesMetres = (_: Metres): void => {};
  // Two units in one sum, one comparison, one Math.max.
  takesMetres(Metres(m + mm));
  void (m < mm);
  takesMetres(Math.max(m, mm) as Metres);
  // The formula itself: metres times metres named metres.
  takesMetres(Metres(m * m));
  // Two values of one unit swapped.
  const felt = (_ax: MetresPerS2, _ay: MetresPerS2): void => {};
  felt(ay, ax);
  // any, a way round by number (said aloud, or by a choice between a quantity and a number), and a mixed array under
  // an assertion.
  // oxlint-disable-next-line typescript/no-unsafe-argument
  takesMetres(anything);
  takesMetres(mm as number as Metres);
  takesMetres(Metres(n > 0 ? mm : n));
  void ([m, mm] as Metres[]);
  // A kind lost on the way through its plain unit: the absolute pressure is named a gauge one.
  const some: Bar = absolute;
  void BarGauge(some);
  // Frames: an assertion between two marked records, components taken out one by one, and a record without a mark.
  const inBody: { x: Metres } & Along<'body'> = { x: m };
  const inCar = (_: { x: Metres } & Along<'car'>): void => {};
  inCar(inBody as { x: Metres } & Along<'car'>);
  inCar({ x: inBody.x });
  const unmarked: { x: Metres } = inBody;
  inCar(unmarked);
  // The sign, the range and the reference: NaN metres, 900 °C of oil, slip in per cent.
  void [Metres(Number.NaN), celsius, SlipRatio(12)];
}

describe('units', () => {
  it('are plain numbers at run time', () => {
    expect(Metres(1.5)).toBe(1.5);
    expect(typeof CrankRpm(Rpm(3000))).toBe('number');
    expect(JSON.stringify({ oil: Litres(5) })).toBe('{"oil":5}');
    // One maker serves them all, so a unit adds nothing to the bundle but its name.
    expect(Metres as unknown).toBe(BarGauge);
  });

  it('convert by the figures of the units themselves', () => {
    expect(degToRad(Degrees(180))).toBe(Math.PI);
    expect(radToDeg(Radians(Math.PI / 2))).toBe(90);
    expect(rpmToRadS(Rpm(60))).toBeCloseTo(2 * Math.PI, 12);
    expect(radSToRpm(RadPerS(2 * Math.PI))).toBeCloseTo(60, 12);
    expect(kmhToMps(KmPerH(36))).toBe(10);
    expect(mpsToKmh(MetresPerS(10))).toBe(36);
    expect(mmToM(Millimetres(250))).toBe(0.25);
    expect(mmToScene(Millimetres(100))).toBe(1);
    expect(sceneToM(SceneUnits(10))).toBe(1);
    expect(sceneToMm(SceneUnits(1))).toBe(100);
    expect(paToBar(Pascals(100_000))).toBe(1);
    expect(perMinToPerS(LitresPerMin(30))).toBe(0.5);
    expect(perSToPerMin(perMinToPerS(LitresPerMin(30)))).toBe(30);
    expect(mToMm(Metres(0.25))).toBe(250);
    expect(mm2ToM2(SquareMillimetres(2_500))).toBe(0.0025);
    expect(msToS(Milliseconds(250))).toBe(0.25);
    expect(sToMs(Seconds(0.25))).toBe(250);
    // A spring of 30 N/mm holds 30 kN over a metre.
    expect(nPerMmToNPerM(NewtonsPerMm(30))).toBe(30_000);
    expect(nPerMToNPerMm(NewtonsPerMetre(30_000))).toBe(30);
    expect(wToKw(Watts(1500))).toBe(1.5);
    expect(kwToW(Kilowatts(1.5))).toBe(1500);
    expect(gravitiesToMps2(Gravities(2))).toBe(19.62);
    expect(mps2ToGravities(G)).toBe(1);
  });

  it('take a metric horsepower, 75 kgf·m/s', () => {
    // The site's rounding of the figure is good to two parts in a million.
    const kw = (75 * KGF_N) / 1000;
    expect(Math.abs(kwToHp(Kilowatts(kw)) - 1)).toBeLessThan(2e-6);
    expect(hpToKw(MetricHp(100))).toBeCloseTo(73.55, 3);
    // Not the imperial one, 745.7 W.
    expect(kwToHp(Kilowatts(0.7457))).toBeCloseTo(1.0139, 3);
  });

  it('keep bar, kilopascals and pascals, gauge and absolute apart', () => {
    expect(barToPa(BarGauge(2.5))).toBe(250_000);
    expect(barToKpa(BarGauge(2.5))).toBe(250);
    expect(kpaToBar(Kilopascals(350))).toBe(3.5);
    const atmosphere = BarAbsolute(1.013);
    expect(gaugeToAbsolute(BarGauge(0), atmosphere)).toBe(1.013);
    expect(absoluteToGauge(BarAbsolute(0), atmosphere)).toBe(-1.013);
  });

  it('count the crank twice for the cam, and kelvins from absolute zero', () => {
    expect(camToCrankDeg(CamDegrees(360))).toBe(720);
    expect(crankToCamDeg(CrankDegrees(720))).toBe(360);
    expect(celsiusToKelvin(Celsius(-273.15))).toBe(0);
    expect(kelvinToCelsius(KelvinAbsolute(373.15))).toBeCloseTo(100, 10);
  });

  it('name each factor by what it gives per what it takes', () => {
    expect(180 * RAD_PER_DEG).toBe(Math.PI);
    expect(Math.PI * DEG_PER_RAD).toBe(180);
    expect(60 * RAD_S_PER_RPM).toBeCloseTo(2 * Math.PI, 12);
    expect(2 * Math.PI * RPM_PER_RAD_S).toBeCloseTo(60, 12);
    expect(100 * KMH_PER_MPS).toBe(360);
    expect(60 * KMH_PER_MPH).toBeCloseTo(96.56, 2);
    expect(MPS_PER_MPH * KMH_PER_MPS).toBeCloseTo(KMH_PER_MPH, 12);
    expect(KG_PER_LB * KGF_N).toBeCloseTo(N_PER_LBF, 6);
    expect((75 * KGF_N) / 1000).toBeCloseTo(KW_PER_HP, 12);
    expect(Math.abs(KW_PER_HP * HP_PER_KW - 1)).toBeLessThan(2e-6);
    // A foot is 12 inches and a mile 5280 feet.
    expect(12 * M_PER_IN).toBeCloseTo(M_PER_FT, 12);
    expect((5280 * M_PER_FT) / 1000).toBeCloseTo(KMH_PER_MPH, 12);
    expect(SCENE_PER_M * M_PER_SCENE).toBe(1);
    expect(1000 * SCENE_PER_MM).toBe(SCENE_PER_M);
    // Torricelli: 760 mm of mercury, 13 595.1 kg/m³.
    expect(13595.1 * KGF_N * 0.76).toBeCloseTo(PA_PER_ATM, -1);
  });

  it('have one type for each unit of the list, and one maker under the name of its type', () => {
    const text = readFileSync(new URL('../src/shared/units.ts', import.meta.url), 'utf8');
    const listed = /^type Unit =([^;]*);/m.exec(text)![1]!.match(/'[^']+'/g)!;
    const base = [...text.matchAll(/^export type (\w+) = Quantity<('[^']+')>;$/gm)].map((m) => [m[1]!, m[2]!] as const);
    // '1' stands only under its kinds, slip and friction.
    expect(base.map(([, u]) => u).sort()).toEqual(listed.filter((u) => u !== "'1'").sort());
    const made = [...text.matchAll(/^export const (\w+) = same as (Kind)?Maker<([^;]+)>;$/gm)];
    const kinds = new Map([...text.matchAll(/^export type (\w+) = Of<(.+)>;$/gm)].map((m) => [m[1]!, m[2]!]));
    for (const [, name, kind, of] of made) expect(kind ? kinds.get(name!) : name, name).toBe(of);
    // Bar and Kelvins have no maker, so that whoever writes one says which kind it is.
    const names = [...base.map(([n]) => n), ...kinds.keys()];
    expect(names.filter((n) => !made.some((m) => m[1] === n))).toEqual(['Bar', 'Kelvins']);
  });
});

describe('parsers', () => {
  it('take a member of the list and nothing else', () => {
    const sumps = ['wet', 'dry'] as const;
    expect(oneOf(sumps, 'dry')).toBe('dry');
    for (const text of ['', 'DRY', 'toString', 0, ['dry'], null, undefined]) expect(oneOf(sumps, text)).toBeNull();
  });

  it('take a finite number and nothing else', () => {
    expect(finiteNumber('-1.5')).toBe(-1.5);
    for (const text of ['', ' ', 'x', 'Infinity', 'NaN', null, undefined]) expect(finiteNumber(text)).toBeNull();
  });

  it('take a quantity in its range and say why they refuse another', () => {
    const base = (raw: unknown) => quantityIn(Metres, raw, Metres(1.8), Metres(4));
    for (const x of [1.8, 2.6, 4]) expect(base(x)).toEqual({ ok: true, value: x });
    const refused = [
      [undefined, 'missing'], [null, 'missing'], ['2.6', 'not-a-number'], [[2.6], 'not-a-number'], [true, 'not-a-number'], [Number.NaN, 'not-a-number'],
      [Infinity, 'not-finite'], [-Infinity, 'not-finite'], [1.79, 'below'], [-2.6, 'below'], [4.01, 'above'],
    ] as const;
    for (const [raw, why] of refused) expect(base(raw), String(raw)).toEqual({ ok: false, why });
    // What JSON makes of a number too big for it.
    expect(base(JSON.parse('1e999'))).toEqual({ ok: false, why: 'not-finite' });
    // A range that came out as no number lets nothing through.
    expect(quantityIn(Metres, 2, Metres(Number.NaN), Metres(4)).ok).toBe(false);
    // @ts-expect-error the range is in the unit asked for
    quantityIn(Metres, 2600, Millimetres(1800), Millimetres(4000));
    // A kind has its range in its kind.
    expect(quantityIn(BarGauge, 2.3, BarGauge(1), BarGauge(4))).toEqual({ ok: true, value: 2.3 });
  });

  it('read the same quantity from a text', () => {
    const at = (text: string | null | undefined) => quantityInText(Metres, text, Metres(0), Metres(3000));
    expect(at('1250')).toEqual({ ok: true, value: 1250 });
    const refused = [[undefined, 'missing'], ['', 'missing'], [' ', 'missing'], ['12 m', 'not-a-number'], ['NaN', 'not-a-number'], ['Infinity', 'not-finite'], ['-1', 'below'], ['3001', 'above']] as const;
    for (const [text, why] of refused) expect(at(text), String(text)).toEqual({ ok: false, why });
  });
});
