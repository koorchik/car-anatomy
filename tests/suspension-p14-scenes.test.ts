// Stage P14 (suspensions plan, stage 14 acceptance): the springs scene's chart «frequency from load» shows three
// different behaviours, and on the active-suspension scene the skyhook calms the body while the invariant point stays.

import { describe, expect, it } from 'vitest';
import { G } from '../src/suspension/forces.ts';
import { factorySetup, resolveCorner } from '../src/suspension/setup.ts';
import { jtektCorner } from '../src/suspension/templates/macpherson.ts';
import { ELEMENTS, LOAD_KG, loadCurve, loadState, standPose, standSpring } from '../src/suspension/springs-scene.ts';
import { ACTIVE_MODES, ActiveRun, activeCurves, clampActive, ACTIVE_DEFAULT, modeLinear } from '../src/suspension/active-scene.ts';
import { newQuarterGains, quarterGains } from '../src/suspension/evaluate.ts';
import { postAmplitude } from '../src/suspension/shaker-scene.ts';

const corner = jtektCorner();
const rc = resolveCorner(corner, factorySetup(corner));
const s = standSpring(rc);

describe('springs scene', () => {
  const coil = loadCurve(s, 'coil', true);
  const air = loadCurve(s, 'air', true);
  const hydro = loadCurve(s, 'hydro', true);
  const last = coil.kg.length - 1;
  const change = (c: { hz: Float64Array }): number => c.hz[last]! / c.hz[0]! - 1;

  it('every kind starts at the corner\'s own frequency with nothing on it', () => {
    for (const id of ELEMENTS) expect(loadState(s, id, true, 0).hz / rc.bodyHz).toBeCloseTo(1, 6);
  });

  it('three behaviours: steel falls, the levelled air spring nearly holds, hydropneumatics rises', () => {
    for (let i = 1; i <= last; i++) {
      expect(coil.hz[i]).toBeLessThan(coil.hz[i - 1]!);
      expect(hydro.hz[i]).toBeGreaterThan(hydro.hz[i - 1]!);
    }
    expect(change(coil)).toBeLessThan(-0.3);
    expect(Math.abs(change(air))).toBeLessThan(0.12);
    expect(Math.abs(change(air))).toBeLessThan(Math.abs(change(coil)) / 3);
    expect(change(hydro)).toBeGreaterThan(0.15);
    // Steel on its unchanged rate: f ∝ 1/√m with the tyre in series.
    const ride = (rc.wheelRate * rc.tyre.kt) / (rc.wheelRate + rc.tyre.kt);
    expect(coil.hz[last]).toBeCloseTo(Math.sqrt(ride / (rc.sprungKg + LOAD_KG[1])) / (2 * Math.PI), 9);
  });

  it('a torsion bar and a leaf follow the coil\'s law', () => {
    for (const id of ['torsion', 'leaf'] as const) {
      const c = loadCurve(s, id, true);
      expect([...c.hz]).toEqual([...coil.hz]);
    }
  });

  it('steel sinks by load over the wheel rate and finds the bump stop; levelling holds the height with air or oil', () => {
    const st = loadState(s, 'coil', true, 100);
    expect(st.sagM).toBeCloseTo((100 * G) / rc.wheelRate, 9);
    expect(coil.stopKg).toBeGreaterThan(0);
    expect(coil.stopKg).toBeLessThan(LOAD_KG[1]);
    for (const id of ['air', 'hydro'] as const) expect(loadState(s, id, true, 400).sagM).toBe(0);
    // The air spring's pressure follows the load and its volume stays; the strut takes in oil and its gas shrinks.
    const a0 = loadState(s, 'air', true, 0);
    const a1 = loadState(s, 'air', true, 400);
    expect(a1.gaugePa / a0.gaugePa).toBeCloseTo((rc.spring.staticN + (400 * G) / s.mr) / rc.spring.staticN, 9);
    expect(a1.gasShare).toBe(1);
    const h1 = loadState(s, 'hydro', true, 400);
    expect(h1.oilShare).toBeGreaterThan(0.2);
    expect(h1.gasShare + h1.oilShare).toBeCloseTo(1, 12);
  });

  it('an air spring left unlevelled sinks like steel, but stiffens as it goes', () => {
    const st = loadState(s, 'air', false, 200);
    expect(st.sagM).toBeGreaterThan(0.02);
    expect(st.hz).toBeGreaterThan(rc.bodyHz);
    expect(st.oilShare).toBe(0);
  });
});

describe('active-suspension scene', () => {
  const ac = activeCurves(rc, ACTIVE_DEFAULT.adaptive);
  const at = (hz: number): number => {
    const h = ac.curves.passive.hz;
    let i = 0;
    while (h[i + 1]! < hz) i++;
    return Math.abs(h[i]! - hz) < Math.abs(h[i + 1]! - hz) ? i : i + 1;
  };

  it('the skyhook takes the body\'s resonance down, and every mode passes the invariant point', () => {
    const body = at(ac.body.hz);
    for (const m of ['magneride', 'active'] as const) expect(ac.curves[m].bodyAcc[body]).toBeLessThan(0.75 * ac.curves.passive.bodyAcc[body]!);
    // At √(k_t/m_u) the body moves the same with any damper (tyre damping moves it by a few per cent).
    const g = newQuarterGains();
    const amp = postAmplitude(ac.invariant.hz);
    for (const m of ACTIVE_MODES) {
      const lin = modeLinear(ac.lin, m, ACTIVE_DEFAULT.adaptive);
      expect(Math.abs((quarterGains(lin, ac.invariant.hz, g).bodyAcc * amp) / ac.invariant.bodyAcc - 1)).toBeLessThan(0.1);
      // Exactly there without the tyre's damping.
      expect((quarterGains({ ...lin, ct: 0 }, ac.invariant.hz, g).bodyAcc * amp) / ac.invariant.bodyAcc).toBeCloseTo(1, 9);
    }
    expect(Math.abs(ac.invariant.hz - Math.sqrt(rc.tyre.kt / rc.unsprungKg) / (2 * Math.PI))).toBeLessThan(1e-9);
  });

  it('on the road the skyhook calms the body, the camera more, and only the active strut spends power', () => {
    const run = (mode: (typeof ACTIVE_MODES)[number]) => new ActiveRun(rc, { ...ACTIVE_DEFAULT, mode }).run();
    const passive = run('passive');
    const semi = run('magneride');
    const active = run('active');
    const preview = run('preview');
    expect(semi.comfortAw).toBeLessThan(0.9 * passive.comfortAw);
    expect(semi.bodyRmsM).toBeLessThan(passive.bodyRmsM);
    expect(active.bodyRmsM).toBeLessThan(0.8 * passive.bodyRmsM);
    expect(preview.bodyRmsM).toBeLessThan(0.8 * active.bodyRmsM);
    expect(passive.actuatorPeakW).toBe(0);
    expect(semi.actuatorPeakW).toBe(0);
    expect(active.actuatorPeakW).toBeGreaterThan(0);
    expect(preview.actuatorMeanW).toBeGreaterThan(active.actuatorMeanW);
  });

  it('the scene from an address survives junk', () => {
    expect(clampActive({ mode: 'warp' as never, adaptive: 9, speedKmh: Number.NaN })).toEqual(ACTIVE_DEFAULT);
    expect(clampActive({ mode: 'preview', adaptive: 2, speedKmh: 500 }).speedKmh).toBe(130);
  });
});

describe('the springs stand on the corner\'s tables', () => {
  it('steel sinks onto the bump stop, which then carries the rest; levelled springs keep the ride height', () => {
    const rest = standPose(rc, 'coil', true, 0);
    expect(rest.travel).toBeCloseTo(rc.staticTravelM, 6);
    expect(rest.onStop).toBe(false);
    const light = standPose(rc, 'coil', true, 50);
    expect(light.travel - rc.staticTravelM).toBeCloseTo(loadState(s, 'coil', true, 50).sagM, 2);
    const heavy = standPose(rc, 'coil', true, 400);
    expect(heavy.onStop).toBe(true);
    expect(heavy.travel - rc.staticTravelM).toBeLessThan(loadState(s, 'coil', true, 400).sagM);
    for (const id of ['air', 'hydro'] as const) {
      const p = standPose(rc, id, true, 400);
      expect(p.travel).toBe(rc.staticTravelM);
      expect(p.springN).toBeGreaterThan(rc.spring.staticN);
    }
    expect(standPose(rc, 'air', false, 100).travel).toBeGreaterThan(rc.staticTravelM);
  });
});
