// The braking and acceleration scene (stage P9): the acceptance of the suspensions plan, stage 9. Changing the anti-dive
// changes the pitch but not the transfer; under throttle the right rear wheel unloads on the Mustang's live axle and not
// on the Camaro's independent rear. Also the scene's own pieces: the side-view instant centre agrees with the corner's
// table, the anti-dive hits its target, the limits, the 3D draws the propshaft's reactions where they act, and the
// captions carry the model's numbers.

import { describe, expect, it, vi } from 'vitest';
import { LIVE_AXLE_PAGE } from '../src/data/suspensions/live-axle.ts';
import { DEG_PER_RAD, G, Metres, MetresPerS2, Milliseconds } from '../src/shared/units.ts';
import { antiGeometry } from '../src/suspension/anti.ts';
import {
  pitchLimits, rearSplitN, sideView, steadyPitch, textbookTransfer, withAntiDive, PitchSweep,
} from '../src/suspension/pitch.ts';
import { SUSPENSION_PAGES } from '../src/data/suspensions.ts';
import { hasPropshaft, ownInboardRear, pitchCamaro, withRearBrakes } from '../src/suspension-designer/pitch-cars.ts';
import { enginePosition } from '../src/suspension-designer/page-cars.ts';
import { rollBaseDesign, rollChassis, rollDesignOf, rollSpec } from '../src/suspension-designer/roll-cars.ts';
import { antiCaption, shaftCaption } from '../src/ui/suspensions/pitch-text.ts';
import { sceneOn, scenesOf } from '../src/ui/suspensions/scenes.ts';
import { sceneAxles } from '../src/ui/suspensions/scene-axles.ts';
import { isCarId } from '../src/data/ids.ts';

const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });
const { PitchModel } = await import('../src/scene/suspension/pitch-model.ts');

const mustangCar = LIVE_AXLE_PAGE.cars.find((c) => c.link.car === 'ford-mustang-gt-s197')!;
const mustang = rollChassis(rollSpec(mustangCar.design, mustangCar.link.car));
const camaro = rollChassis(rollSpec(pitchCamaro(), null));

describe('the pitch scene', () => {
  it('is on every page, the twist-beam and solid-axle ones too', () => {
    expect(scenesOf('corner')).toContain('pitch');
    expect(scenesOf('beam')).toContain('pitch');
    expect(scenesOf('solid')).toContain('pitch');
    expect(sceneOn('pitch', 'solid')).toBe('pitch');
    expect(sceneOn('pitch', 'beam')).toBe('pitch');
  });

  it.each([['Mustang', mustang], ['Camaro', camaro]] as const)('%s: anti-dive changes the pitch but not the transfer (acceptance)', (_name, car) => {
    const ax = -0.8 * G;
    const states = [0, 50, 100].map((pct) => {
      const c = withAntiDive(car, pct);
      expect(antiGeometry(c).braking[0]).toBeCloseTo(pct, 6);
      const s = steadyPitch(c, MetresPerS2(ax));
      expect(s).not.toBeNull();
      expect(s!.impossible).toBe(false);
      return s!;
    });
    // The transfer stays within 2 % of the textbook m·a·h/L on every setting (the rest is the centre of mass moving
    // over the patches as the body pitches); the pitch falls by a clear step with each half of anti.
    const textbook = textbookTransfer(car, MetresPerS2(ax));
    for (const s of states) expect(Math.abs(s.transferN - textbook) / textbook).toBeLessThan(0.05);
    expect(Math.abs(states[2]!.transferN - states[0]!.transferN) / states[0]!.transferN).toBeLessThan(0.02);
    expect(states[1]!.pitch).toBeLessThan(states[0]!.pitch - 0.2 / DEG_PER_RAD);
    expect(states[2]!.pitch).toBeLessThan(states[1]!.pitch - 0.2 / DEG_PER_RAD);
    // Braking: the nose goes down.
    for (const s of states) expect(s.pitch).toBeGreaterThan(0);
  });

  it('on the live axle the right rear unloads under throttle; on the independent rear it does not (acceptance)', () => {
    const live = steadyPitch(mustang, MetresPerS2(0.4 * G))!;
    const independent = steadyPitch(camaro, MetresPerS2(0.4 * G))!;
    expect(live.shaftOnAxle).toBe(true);
    expect(independent.shaftOnAxle).toBe(false);
    expect(live.shaftNm).toBeGreaterThan(300);
    expect(independent.shaftNm).toBeGreaterThan(300);
    // Each rear wheel changes by up to T/t_r (the shaft's torque over the rear track), less what the front's roll
    // stiffness keeps; left less right is twice that.
    expect(rearSplitN(live)).toBeGreaterThan(250);
    expect(rearSplitN(live)).toBeLessThan((2 * live.shaftNm) / mustang.tracks[1]);
    expect(live.roll).toBeGreaterThan(0);
    expect(Math.abs(rearSplitN(independent))).toBeLessThan(1);
    expect(Math.abs(independent.roll)).toBeLessThan(1e-6);
    // In braking nothing turns the shaft.
    expect(Math.abs(rearSplitN(steadyPitch(mustang, MetresPerS2(-0.5 * G))!))).toBeLessThan(1);
  });

  it('the side-view instant centre is where the corner’s kinematics put it, and the shifted anti moves it', () => {
    const v = sideView(camaro, 0, Metres(0), Metres(0));
    const corner = camaro.axles[0].corner!;
    // The view goes by the slopes at two points of the knuckle; on a wheel that leans these are not one above the other,
    // so the centres agree to a couple of centimetres in some metres.
    expect(Math.abs(v.icX - corner.value('icSideX', Metres(0)))).toBeLessThan(0.02);
    expect(Math.abs(v.icZ - corner.value('icSideZ', Metres(0)))).toBeLessThan(0.02);
    const at100 = sideView(withAntiDive(camaro, 100), 0, Metres(0), Metres(0));
    expect(at100.slopeKP).toBeGreaterThan(v.slopeKP);
    expect(Math.hypot(at100.icX - v.icX, at100.icZ - v.icZ)).toBeGreaterThan(0.05);
  });

  it('finds the tyres’ limits: about 1 g braking, about half that on the rear wheels alone', () => {
    for (const car of [mustang, camaro]) {
      const { brake, drive } = pitchLimits(car);
      expect(brake / G).toBeLessThan(-0.85);
      expect(brake / G).toBeGreaterThan(-1.3);
      expect(drive / G).toBeGreaterThan(0.4);
      expect(drive / G).toBeLessThan(0.75);
      expect(steadyPitch(car, brake)!.impossible).toBe(false);
      expect(steadyPitch(car, MetresPerS2(brake - 0.03 * G))?.impossible ?? true).toBe(true);
    }
  });

  it('inboard rear brakes react through the wheel centre on the independent rear, through the patch on the live axle', () => {
    const camaroIn = rollChassis(rollSpec(withRearBrakes(pitchCamaro(), true), null));
    expect(camaroIn.spec.longitudinal.brakeInboard[1]).toBe(true);
    const out = antiGeometry(camaro);
    const inb = antiGeometry(camaroIn);
    expect(inb.braking[1]).not.toBeCloseTo(out.braking[1], 3);
    const mustangIn = rollChassis(rollSpec(withRearBrakes(mustangCar.design, true), mustangCar.link.car));
    expect(antiGeometry(mustangIn).braking[1]).toBeCloseTo(antiGeometry(mustang).braking[1], 9);
  });

  it('a car with its engine by the driven axle has no propshaft torque to show, and its rear wheels stay level', () => {
    const page = (id: string) => SUSPENSION_PAGES.find((p) => p.id === id)!;
    const car = (pageId: string, carId: string) => page(pageId).cars.find((c) => c.link.car === carId)!;
    const c8 = car('double-wishbone', 'chevrolet-corvette-z06-c8');
    expect(hasPropshaft(c8.design, c8, null)).toBe(false);
    expect(hasPropshaft(car('swing-axle', 'vw-beetle').design, car('swing-axle', 'vw-beetle'), null)).toBe(false);
    expect(hasPropshaft(car('semi-trailing', 'bmw-325i-e30').design, car('semi-trailing', 'bmw-325i-e30'), null)).toBe(true);
    expect(hasPropshaft(mustangCar.design, mustangCar, null)).toBe(true);
    expect(hasPropshaft(pitchCamaro(), null, null)).toBe(true);
    expect(hasPropshaft(rollBaseDesign(page('swing-axle')), null, 'swing-axle')).toBe(false);
    expect(hasPropshaft(car('macpherson', 'civic-type-r-fk8').design, car('macpherson', 'civic-type-r-fk8'), null)).toBe(false);
    const chassis = rollChassis(rollSpec(c8.design, c8.link.car));
    const s = steadyPitch(chassis, MetresPerS2(0.4 * G), undefined, undefined, false)!;
    expect(s.shaftNm).toBe(0);
    expect(Math.abs(rearSplitN(s))).toBeLessThan(1);
    expect(shaftCaption(s, true)).toContain('0');
  });

  it('knows of every rear-driven car of the pages where its engine is: its record says, or its page does', () => {
    const rearDriven = SUSPENSION_PAGES.flatMap((p) => p.cars).filter((c) => c.design.drive === 'rwd');
    expect(rearDriven.length).toBeGreaterThan(10);
    for (const c of rearDriven) {
      const id = c.link.car;
      expect(enginePosition(c), `${id}: give it a record in src/data/cars, or engineAt on its page`).not.toBeNull();
      if (isCarId(id)) expect(c.engineAt, `${id}: its record already says where the engine is`).toBeUndefined();
    }
    const shaft = (on: boolean) => new Set(rearDriven.filter((c) => hasPropshaft(c.design, c, null) === on).map((c) => c.link.car));
    // The 718 Cayman was the one answered wrong while the list was kept by hand.
    expect(shaft(false)).toEqual(new Set([
      'porsche-718-cayman-gt4', 'porsche-911-gt3-992', 'chevrolet-corvette-z06-c8', 'chevrolet-corvair', 'vw-beetle', 'smart-fortwo-451', 'formula-1-2022',
    ]));
    // A gearbox by the rear axle does not take the shaft away: the 944's and the 75's engines are in front.
    for (const id of ['porsche-944', 'alfa-romeo-75', 'tatra-11', 'jeep-wrangler-yj', 'toyota-gr-supra-a90']) expect(shaft(true), id).toContain(id);
  });

  it('starts every car with its own rear brakes: the Alfa Romeo 75 has them by the differential', () => {
    const page = SUSPENSION_PAGES.find((p) => p.id === 'de-dion')!;
    expect(ownInboardRear(page.cars.find((c) => c.link.car === 'alfa-romeo-75')!.design)).toBe(true);
    expect(ownInboardRear(mustangCar.design)).toBe(false);
    expect(ownInboardRear(pitchCamaro())).toBe(false);
  });

  it('a page with a typical car of its own drives that car, not the generic rear-driven one', () => {
    for (const page of SUSPENSION_PAGES) {
      if (!page.base.design) continue;
      expect(rollBaseDesign(page)).toEqual(page.base.design());
    }
  });

  it('a sweep runs from the braking limit to the drive limit, the pitch falling as the car accelerates', () => {
    const sweep = new PitchSweep(camaro, pitchLimits(camaro));
    while (!sweep.advance(Milliseconds(50)));
    expect(sweep.ax.length).toBeGreaterThan(30);
    expect(sweep.pitch[0]!).toBeGreaterThan(0);
    expect(sweep.pitch.at(-1)!).toBeLessThan(0);
  });

  it('the captions carry the model’s numbers', () => {
    const live = steadyPitch(mustang, MetresPerS2(0.4 * G))!;
    expect(shaftCaption(live)).toContain(String(Math.round(rearSplitN(live))));
    expect(shaftCaption(steadyPitch(camaro, MetresPerS2(0.4 * G))!)).not.toBe('');
    expect(shaftCaption(steadyPitch(camaro, MetresPerS2(-0.4 * G))!)).toBe('');
    expect(antiCaption({ pct: 50, pitch: 0.02, pitchNone: 0.03, transferN: 3000, transferNoneN: 3010 })).toContain('50');
  });

  it('draws the whole car of every pivot page and of the twist-beam page, whose beam it draws whole', () => {
    // The subframe used to take its rail from the links below the wheel centre, found none on a pivot corner, and
    // filled its geometry with NaN, which left the stage empty.
    for (const page of SUSPENSION_PAGES.filter((p) => ['trailing-arm', 'semi-trailing', 'swing-axle', 'twist-beam'].includes(p.id))) {
      for (const car of [null, ...page.cars]) {
        const design = rollDesignOf(page, car);
        const chassis = rollChassis(rollSpec(design, car?.link.car ?? null));
        const model = new PitchModel({ chassis, axles: sceneAxles(design) });
        const state = steadyPitch(chassis, MetresPerS2(-0.5 * G));
        expect(state, `${page.id} ${car?.link.car ?? 'typical'}`).not.toBeNull();
        model.update(state!);
        let bad = 0;
        model.group.traverse((o) => {
          const pos = (o as { geometry?: { attributes?: { position?: { array: ArrayLike<number> } } } }).geometry?.attributes?.position;
          if (pos && Array.from(pos.array).some((v) => Number.isNaN(v))) bad++;
        });
        expect(bad, `${page.id} ${car?.link.car ?? 'typical'}`).toBe(0);
        model.dispose();
      }
    }
  }, 60000);

  it('draws the propshaft’s reaction on the beam of a live axle and on the body beside an independent rear', () => {
    const arcsOf = (model: InstanceType<typeof PitchModel>): number => {
      let n = 0;
      model.group.traverse((o) => {
        if (o.type === 'Group' && o.visible && o.children.length === 1 && o.children[0]!.children.length === 2 && o.parent?.visible) n++;
      });
      return n;
    };
    const live = new PitchModel({ chassis: mustang, axles: sceneAxles(mustangCar.design) });
    const ind = new PitchModel({ chassis: camaro, axles: sceneAxles(pitchCamaro()) });
    live.update(steadyPitch(mustang, MetresPerS2(0.4 * G))!);
    ind.update(steadyPitch(camaro, MetresPerS2(0.4 * G))!);
    expect(arcsOf(live)).toBeGreaterThanOrEqual(2);
    expect(arcsOf(ind)).toBeGreaterThanOrEqual(2);
    // The side views at the state drawn: the live axle's lines are parallel (its typical links do not pitch it in
    // heave), the strut's meet behind the front wheel.
    expect(ind.sides[0].icX).toBeLessThan(0);
    live.dispose();
    ind.dispose();
  });
});
