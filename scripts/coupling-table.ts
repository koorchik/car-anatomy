// What the pages of the four-wheel drives show, for the tables of docs/drivetrain-layout-model.md: the runs of «Хто перший»,
// the forces of the LuAZ-969M's creeper and where the ramp lets each car. Run it after a change of a coupling, a car's
// record or TORSEN_TBR.
// node scripts/coupling-table.ts [timeline|low|ramp...]

import { awdCarById } from '../src/data/awd-cars.ts';
import { carById } from '../src/data/cars.ts';
import { cgHeightOf } from '../src/data/drive-layouts.ts';
import { drivelineRecords } from '../src/data/driveline-drive.ts';
import { k2RunOf } from '../src/data/k2-car.ts';
import { fourStockOf } from '../src/drive-layout/awd-flow.ts';
import { GR_FOUR_MODES, modeCapNm, recordTimeline, TIMELINE_STEPS, timelineFacts, type TimelineStep } from '../src/drive-layout/coupling-timeline.ts';
import type { FourWheelSetup } from '../src/drive-layout/edit-awd.ts';
import { editDriveline } from '../src/drive-layout/edit-driveline.ts';
import { k2Duration, newK2Moment, sampleK2 } from '../src/drive-layout/k2-record.ts';
import { RAMP_FOOT_M, RAMP_STEPS, rampSetting } from '../src/drive-layout/ramp.ts';
import { awdWheelForceN } from '../src/drivetrain/awd-figures.ts';
import { AWD_RIG_RPM } from '../src/drivetrain/awd-rig.ts';
import { overallRatio, primaryRadius, type AwdDrive } from '../src/drivetrain/awd.ts';
import { twoAxleDrive } from '../src/drivetrain/driveline.ts';
import { Metres, MetresPerS } from '../src/shared/units.ts';
import { longitudinalSpec } from '../src/vehicle/longitudinal.ts';

const wanted = process.argv.slice(2);
const on = (name: string): boolean => !wanted.length || wanted.includes(name);
const n = (v: number, digits = 0): string => v.toFixed(digits);

/** The choices of a step, as the page offers them (choicesOf, which a script cannot load: it draws). */
const CHOICES: Record<TimelineStep, (ad: AwdDrive) => Array<[string, Partial<FourWheelSetup>]>> = {
  launch: () => [['waits for slip', { centre: 'coupling', control: 'slip' }], ['from the pedal', { centre: 'coupling', control: 'predictive' }]],
  modes: (ad) => GR_FOUR_MODES.map(({ rear }) => [`${n(100 - 100 * rear)}:${n(100 * rear)}`, { centre: 'coupling', control: 'predictive', couplingNm: modeCapNm(ad, rear) }]),
  viscous: () => [['viscous', { centre: 'viscous' }], ['controlled', { centre: 'coupling' }]],
  brake: () => [['lets go', { centre: 'coupling', openOnBrake: true }], ['stays shut', { centre: 'coupling', openOnBrake: false }]],
};

if (on('timeline')) {
  for (const [hung, car] of [['rear', 'toyota-gr-yaris'], ['front', 'porsche-911-carrera-4-992']] as const) {
    const records = drivelineRecords(car);
    const cgHeightM = cgHeightOf(records.car).m;
    const stock = fourStockOf(records, Metres(cgHeightM), null);
    for (const script of TIMELINE_STEPS[hung]) {
      console.log(`\n${car}, ${script.step}: at the moment | at the end; what the plates hold, the second shaft, N·m, and its share`);
      for (const [label, four] of CHOICES[script.step](twoAxleDrive(records))) {
        const setup = editDriveline(stock, { four }, stock);
        const f = timelineFacts(recordTimeline({ records, cgHeightM: Metres(cgHeightM), levels: null, setup }, script, hung));
        const hump = f.hump ? `, the hump at ${n(f.hump.t, 1)} s, ${n(f.hump.mostNm)} N·m` : '';
        console.log(
          `  ${label.padEnd(15)} ${n(f.holdNm)} ${n(f.hungNm)} ${n(100 * f.hungShare)} % | ${n(f.lateHoldNm)} ${n(f.lateHungNm)} ${n(100 * f.lateHungShare)} %; ` +
            `spin ${n(f.spinV, 1)} m/s, ${n(3.6 * f.endV, 1)} km/h, rims ${f.endRims.map((r) => n(r, 2)).join(' and ')}${hump}`,
        );
      }
    }
  }
}

if (on('low')) {
  const ad = twoAxleDrive(drivelineRecords('luaz-969m'));
  const forceKn = [ad.gears[0]!, ad.crawler!].map((g) => awdWheelForceN(ad, g, MetresPerS(((AWD_RIG_RPM * Math.PI) / 30 / overallRatio(ad, g.name)) * primaryRadius(ad)))! / 1000);
  const { massKg, a } = longitudinalSpec(ad.car).roadLoad;
  const limit = Math.tan(Math.asin((1000 * forceKn[0]! - a) / (massKg * 9.81)));
  console.log(`\nLuAZ-969M at ${AWD_RIG_RPM} rpm: first ${n(forceKn[0]!, 2)} kN, the creeper ${n(forceKn[1]!, 2)} kN; first holds up to ${n(100 * limit)} %`);
}

if (on('ramp')) {
  console.log('\nThe ramp: how far past its foot the front axle gets, m, and the handbrake it left on, N·m a wheel');
  for (const car of ['toyota-land-cruiser-100', 'subaru-wrx-sti-va', 'toyota-gr-yaris'] as const) {
    const figures = { cgHeightM: cgHeightOf(carById(car)!).m };
    const said = RAMP_STEPS.map((step) => {
      const { run, ...setting } = rampSetting(awdCarById(car)!.centre, step);
      const r = k2RunOf({ car, lane: 'own', figures, surfaceMu: [1, 1, 1, 1], ...setting, run }).finish();
      const m = sampleK2(r, k2Duration(r), newK2Moment());
      return `${step} ${n(m.x - RAMP_FOOT_M, 2)}${m.v > 0.1 ? ' goes' : ' stands'}${step === 'brake' ? ` (${n(m.brakeNm[2]!)})` : ''}`;
    });
    console.log(`  ${car.padEnd(24)} ${said.join(', ')}`);
  }
}
