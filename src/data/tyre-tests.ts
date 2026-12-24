// What tests of tyres measured: the points the pages lay over the model's curves, and what the model is held against
// (scripts/tyre-table.ts prints it, tests/tyre-types.test.ts holds the rows it names). A row keeps the figure as it was
// published and says nothing of the model; tyre-check.ts turns it into friction.
//
// 'measured' is the page of whoever ran the test, and it was read. 'unchecked' is somebody else's account of a test, or an
// excerpt of a page that would not open: such a row is not shown to a visitor (shownTests).
//
// The research (docs/research/tyres.md) also names tests that left no figure to hold a model against: the order of the
// types at 0–8 °C, winter tyres of 205–275 mm, studs on dry asphalt, seconds gained on a lap whose own time nobody told
// (semi-slicks on the M2, 225 against 255 mm in the wet), the best hot pressure on a track, wear cycles, rolling
// resistance of unnamed tyres, and the radial tyre against the bias one, which `classic` cannot be compared with, as it
// carries forty years of rubber too. Coefficients of public tyre files (load sensitivity, stiffness by width, camber)
// belong to the Magic Formula sets, not here. Makers' advice and limits (pressures, working temperatures, the EU label)
// are not tests.

import {
  BarGauge, Celsius, FrictionCoefficient, Gravities, KmPerH, Metres, Millimetres, Seconds,
} from '../shared/units.ts';
import type { SurfaceId } from '../vehicle/surface.ts';
import type { TyreId } from '../vehicle/vehicle.ts';

export type TyreTestStatus = 'measured' | 'unchecked';

/** Two ends of what was found: the best and the worst tyre of a test, or twice the same figure of one tyre. */
export type Span<T> = readonly [T, T];

export type TyreFigure =
  /** Stop to a standstill, the shortest and the longest. */
  | { readonly kind: 'stop'; readonly fromKmh: KmPerH; readonly metres: Span<Metres> }
  /** Stops beside another type's in the same test; the speed they began at was not told. */
  | { readonly kind: 'stopBeside'; readonly metres: Span<Metres>; readonly other: TyreId; readonly otherMetres: Metres }
  /** So much longer than another type's stop. */
  | { readonly kind: 'stopLonger'; readonly fromKmh: KmPerH; readonly byMetres: Metres; readonly than: TyreId }
  /** So many per cent longer than another type's stop, by the best and by the worst tyre. */
  | { readonly kind: 'stopLongerBy'; readonly percent: Span<number>; readonly than: TyreId }
  /** Still at this speed where a car on the other type has stopped. */
  | { readonly kind: 'stillAt'; readonly fromKmh: KmPerH; readonly kmh: KmPerH; readonly when: TyreId }
  | { readonly kind: 'friction'; readonly mu: Span<FrictionCoefficient> }
  | { readonly kind: 'skidpad'; readonly g: Span<Gravities> }
  /** A lap of one car on both types: per cent of the other's time gained. */
  | { readonly kind: 'lapGain'; readonly percent: Span<number>; readonly than: TyreId }
  /** The first lap and the best one of a run. */
  | { readonly kind: 'warmUp'; readonly first: Seconds; readonly best: Seconds }
  /** The speed at which the tyre floats up. */
  | { readonly kind: 'aquaplaning'; readonly kmh: Span<KmPerH> }
  /** One thing about the tyre changed, and what that did, per cent. */
  | { readonly kind: 'change'; readonly of: ChangedFigure; readonly by: Change; readonly percent: Span<number> }
  | { readonly kind: 'life'; readonly km: Span<number> };

export type ChangedFigure = 'peak' | 'cornering-stiffness' | 'stop' | 'traction' | 'aquaplaning-speed';

export type Change =
  | { readonly tread: Span<Celsius> }
  | { readonly fromColdToHot: true }
  /** Against the same tyre when new. */
  | { readonly treadDepthShare: number }
  | { readonly bar: Span<BarGauge> }
  | { readonly pressureShare: number }
  /** Against the same stop with locked wheels. */
  | { readonly antiLock: true };

export interface TyreTest {
  readonly id: string;
  readonly source: TyreSourceId;
  readonly status: TyreTestStatus;
  readonly type: TyreId;
  readonly surface: SurfaceId;
  /** Null where the source does not say. */
  readonly car: string | null;
  readonly size: string | null;
  /** Temperature of the road, coldest and hottest. */
  readonly road: Span<Celsius> | null;
  readonly water?: Millimetres;
  readonly tread?: Millimetres;
  readonly figure: TyreFigure;
}

export interface TyreSource {
  readonly title: string;
  /** Null for what is known only from an excerpt with no page of its own to point at. */
  readonly url: string | null;
}

export const TYRE_SOURCES = {
  'tcs-2022': { title: 'TCS, Sommerreifen 2022', url: 'https://www.tcs.ch/mam/Digital-Media/PDF/Booklets/sommerreifen-2022.pdf' },
  'tcs-2026': { title: 'TCS, Winterreifen-Ratgeber 2026', url: 'https://www.tcs.ch/mam/Digital-Media/PDF/Booklets/tcs-winterreifen-ratgeber-2026.pdf' },
  'ams-allseason': { title: 'auto motor und sport, Allwetterreifen 225/45 R18, 2020', url: 'https://www.auto-motor-und-sport.de/verkehr/allwetterreifen-test-2020-225-45-r18/' },
  'ams-m2': { title: 'sport auto, Semi-Slicks, 2018', url: 'https://www.auto-motor-und-sport.de/verkehr/sommerreifen-test-2018-sportwagen-semi-slicks/' },
  'motor1-i30n': { title: 'Motor1, Slick versus track tire', url: 'https://www.motor1.com/news/540774/slick-versus-track-tire-test/' },
  'tuv-golf': {
    title: 'Auto-Illustrierte, TÜV Süd (kfz-betrieb)',
    url: 'https://www.kfz-betrieb.vogel.de/die-dimension-beeinflusst-die-reifenleistung-nur-gering-a-87c0e03fb6dd6a7b57f3bc3720229631/',
  },
  'adac-winter-in-summer': { title: 'ADAC, Winterreifen im Sommer', url: 'https://presse.adac.de/meldungen/adac-ev/technik/winterreifen-im-sommer-keine-gute-idee.html' },
  tegiwa: { title: 'Tegiwa, Oulton Park, 2023 (trackparts.ch)', url: 'https://trackparts.ch/Semislick-Test-2023' },
  'flat-trac': { title: 'Singh et al., Extended Pacejka Tire Model', url: 'https://arxiv.org/pdf/2305.18422' },
  fsae: { title: 'Tire Model with Temperature Effects for Formula SAE', url: 'https://www.mdpi.com/2076-3417/9/24/5328' },
  ttc: {
    title: 'FSAE Tire Test Consortium, 16×7.5-10 slick at 8 and 14 psi (PAC2002 fits)',
    url: 'https://github.com/Brandonscampbs/Endurance-Sim/tree/HEAD/Real-Car-Data-And-Stats/Tire%20Models%20from%20TTC',
  },
  wsdot: { title: 'WSDOT WA-RD 551.1 (VTI, 1991)', url: 'https://digitalarchives.wa.gov/do/1E58EFEC99EC65C17476A4E77F2BDD33.pdf' },
  'tcs-2026-summer': { title: 'TCS, Ratgeber Sommerreifen 2026', url: 'https://www.tcs.ch/mam/Digital-Media/PDF/Booklets/ratgeber-sommerreifen-2026.pdf' },
  'adac-street': {
    title: 'ADAC, Sommerreifentest 2025, 225/40 R18',
    url: 'https://www.adac.de/rund-ums-fahrzeug/ausstattung-technik-zubehoer/reifen/reifentest/sommerreifen/225-40-r18/continental-sportcontact7-id-4986/',
  },
  'adac-touring-2026': {
    title: 'ADAC, Sommerreifentest 2026, 225/50 R17',
    url: 'https://www.adac.de/rund-ums-fahrzeug/ausstattung-technik-zubehoer/reifen/reifentest/sommerreifen/225-50-r17-2026/continental-premiumcontact-7-id-5128/',
  },
  'adac-winter': {
    title: 'ADAC, Winterreifentest 2025, 225/40 R18',
    url: 'https://www.adac.de/rund-ums-fahrzeug/ausstattung-technik-zubehoer/reifen/reifentest/winterreifen/225-40-r18/semperit-speed-grip-5-id-5063/',
  },
  'adac-allseason': {
    title: 'ADAC, Ganzjahresreifentest 2025, 225/45 R17',
    url: 'https://www.adac.de/rund-ums-fahrzeug/ausstattung-technik-zubehoer/reifen/reifentest/ganzjahresreifen/225-45-r17/michelin-crossclimate-2-id-5038/',
  },
  'sport-auto-allseason': { title: 'sport auto, Allwetterreifen 225/45 R18, 11/2020', url: 'https://www.maxxis.com/media/988089/sportauto-test.pdf' },
  'vti-2022': { title: 'VTI, Tyres and traffic safety, 2022', url: 'https://nvfnorden.org/wp-content/uploads/2022/10/16-Tires-and-safety.pdf' },
  'adac-worn': { title: 'ADAC, Test abgefahrene Reifen, 2023', url: 'https://www.adac.de/rund-ums-fahrzeug/ausstattung-technik-zubehoer/reifen/sicherheit/abgefahrene-reifen/' },
  'motor-authority': { title: 'Motor Authority, winter tires in the dry and cold', url: 'https://www.motorauthority.com/news/1114452_do-winter-tires-help-when-its-dry-and-cold' },
  'tr-pressure': { title: 'Vi Bilagare, tyre pressure (Tyre Reviews)', url: 'https://www.tyrereviews.com/Article/The-Effect-of-Tyre-Pressure-on-Tyre-Performance.htm' },
  'tr-road-track': { title: 'Tyre Reviews, Road vs Trackday Tyres', url: 'https://www.tyrereviews.com/Article/Road-VS-Trackday-Tyres-Mega-Test.htm' },
  'tr-seven-types': {
    title: 'Tyre Reviews, six types of one brand, 2019',
    url: 'https://www.tyrereviews.com/Tyre-Tests/Summer-All-Season-All-Weather-Winter-Nordic-and-Studded-Tyres.htm',
  },
  'tirerack-pressure': {
    title: 'Tire Rack, Confirming Optimal Track Tire Pressures',
    url: 'https://www.tirerack.com/tires/tests/confirming-optimal-track-tire-pressures-14-extreme-performance-competition-tires-tested-on-a-bmw-m2?ttid=357',
  },
  'autobild-m2cs': { title: 'AutoBild sportscars, Track Day Tyre Test 2026', url: 'https://www.tyrereviews.com/Tyre-Tests/2026-AutoBild-Track-Day-Tyre-Test.htm' },
  'adac-at': { title: 'ADAC, All-Terrain-Reifen im Test, 2025', url: 'https://www.adac.de/rund-ums-fahrzeug/ausstattung-technik-zubehoer/reifen/reifentest/spezielle-reifentests/all-terrain-reifen-test/' },
  'adac-summer': {
    title: 'ADAC, Sommerreifentest 2024, 215/55 R17',
    url: 'https://www.adac.de/rund-ums-fahrzeug/ausstattung-technik-zubehoer/reifen/reifentest/sommerreifen/215-55-r17/continental-premiumcontact-7-id-4796/',
  },
  'car-and-driver': { title: 'Car and Driver, Corvette E-Ray, 2025', url: 'https://www.caranddriver.com/news/a69811929/2026-chevy-corvette-e-ray-all-season-tires-skidpad-record-test/' },
  'gt4-n1': { title: 'auto motor und sport, Porsche 718 Cayman GT4', url: 'https://www.auto-motor-und-sport.de/test/porsche-718-cayman-gt4-bremsentest/' },
  nhtsa: { title: 'NHTSA, SAE 1999-01-1287', url: 'https://www.nhtsa.gov/sites/nhtsa.dot.gov/files/sae1999-01-1287.pdf' },
} as const satisfies Record<string, TyreSource>;

export type TyreSourceId = keyof typeof TYRE_SOURCES;

const degrees = (cold: number, hot: number): Span<Celsius> => [Celsius(cold), Celsius(hot)];
/** Winter tyres of 8 mm, worn to 4 and to 2 mm. */
const HALF_WORN: Change = { treadDepthShare: 0.5 };
const QUARTER_LEFT: Change = { treadDepthShare: 0.25 };
const stop = (fromKmh: number, best: number, worst: number = best): TyreFigure => ({ kind: 'stop', fromKmh: KmPerH(fromKmh), metres: [Metres(best), Metres(worst)] });
/** A test in miles per hour and feet, which gives the row its odd decimals. */
const stopInFeet = (mph: number, best: number, worst: number = best): TyreFigure => stop(mph * 1.609344, best * 0.3048, worst * 0.3048);
const beside = (other: TyreId, otherMetres: number, best: number, worst: number = best): TyreFigure => ({
  kind: 'stopBeside', metres: [Metres(best), Metres(worst)], other, otherMetres: Metres(otherMetres),
});
const longer = (fromKmh: number, byMetres: number, than: TyreId): TyreFigure => ({ kind: 'stopLonger', fromKmh: KmPerH(fromKmh), byMetres: Metres(byMetres), than });
/** Per cent longer than another type's stop. */
const longerBy = (than: TyreId, least: number, most: number = least): TyreFigure => ({ kind: 'stopLongerBy', percent: [least, most], than });
const friction = (low: number, high: number): TyreFigure => ({ kind: 'friction', mu: [FrictionCoefficient(low), FrictionCoefficient(high)] });
const skidpad = (g: number): TyreFigure => ({ kind: 'skidpad', g: [Gravities(g), Gravities(g)] });
const lapGain = (than: TyreId, least: number, most: number = least): TyreFigure => ({ kind: 'lapGain', percent: [least, most], than });
const floats = (slowest: number, fastest: number = slowest): TyreFigure => ({ kind: 'aquaplaning', kmh: [KmPerH(slowest), KmPerH(fastest)] });
const change = (of: ChangedFigure, by: Change, least: number, most: number = least): TyreFigure => ({ kind: 'change', of, by, percent: [least, most] });
const life = (least: number, most: number): TyreFigure => ({ kind: 'life', km: [least, most] });

type Row = Omit<TyreTest, 'source' | 'status' | 'car' | 'size' | 'road'> & Partial<Pick<TyreTest, 'car' | 'size' | 'road'>>;
const from = (source: TyreSourceId, status: TyreTestStatus, rows: readonly Row[], shared: Partial<Pick<TyreTest, 'car' | 'size' | 'road'>> = {}): TyreTest[] =>
  rows.map((row) => ({ car: null, size: null, road: null, ...shared, ...row, source, status }));

export const TYRE_TESTS: readonly TyreTest[] = [
  // The all-season tyre against the specialists: one car, one size, one day for each surface.
  ...from('tcs-2022', 'measured', [
    { id: 'tcs-dry-touring', type: 'touring', surface: 'dry', road: degrees(30, 36), figure: stop(80, 25.9) },
    { id: 'tcs-dry-winter', type: 'winter', surface: 'dry', road: degrees(30, 36), figure: stop(80, 31) },
    { id: 'tcs-dry-allseason', type: 'allseason', surface: 'dry', road: degrees(30, 36), figure: stop(80, 27.3, 31) },
    { id: 'tcs-wet7-touring', type: 'touring', surface: 'wet', road: degrees(7, 7), figure: stop(80, 42.7) },
    { id: 'tcs-wet7-winter', type: 'winter', surface: 'wet', road: degrees(7, 7), figure: stop(80, 36.2) },
    { id: 'tcs-wet7-allseason', type: 'allseason', surface: 'wet', road: degrees(7, 7), figure: stop(80, 37.6, 48.2) },
    { id: 'tcs-wet16-touring', type: 'touring', surface: 'wet', road: degrees(16, 16), figure: stop(80, 37.6) },
    { id: 'tcs-wet16-winter', type: 'winter', surface: 'wet', road: degrees(16, 16), figure: stop(80, 41) },
    { id: 'tcs-wet16-allseason', type: 'allseason', surface: 'wet', road: degrees(16, 16), figure: stop(80, 37.6, 48.2) },
    { id: 'tcs-snow-winter', type: 'winter', surface: 'snow', road: degrees(-3, -3), figure: stop(50, 29.1) },
    { id: 'tcs-snow-touring', type: 'touring', surface: 'snow', road: degrees(-3, -3), figure: stop(50, 63.1) },
    { id: 'tcs-snow-allseason', type: 'allseason', surface: 'snow', road: degrees(-3, -3), figure: stop(50, 29.4, 35.5) },
  ], { car: 'Ford Fiesta', size: '175/65 R14 T' }),
  ...from('tcs-2022', 'measured', [{ id: 'tcs-wet-summer-spread', type: 'touring', surface: 'wet', figure: stop(100, 54, 69) }]),
  ...from('tcs-2026', 'measured', [
    { id: 'tcs26-wet-winter', type: 'winter', surface: 'wet', size: '185/65 R15 88T', figure: stop(80, 33.5, 51.4) },
    { id: 'tcs26-snow-winter', type: 'winter', surface: 'snow', size: '185/65 R15 88T', figure: stop(50, 27.8, 30.6) },
    { id: 'tcs26-wet-allseason', type: 'allseason', surface: 'wet', size: '185/65 R15 88H', figure: stop(80, 32.4, 38.3) },
    { id: 'tcs26-snow-allseason', type: 'allseason', surface: 'snow', size: '185/65 R15 88H', figure: stop(50, 31.4, 36.4) },
    { id: 'tcs26-aquaplaning', type: 'touring', surface: 'wet', size: '235/55 R17', water: Millimetres(8), figure: floats(80, 86) },
    { id: 'tcs26-life-summer', type: 'street', surface: 'dry', size: '225/40 R18', figure: life(33_600, 56_400) },
    { id: 'tcs26-life-allseason', type: 'allseason', surface: 'dry', size: '225/45 R17', figure: life(34_670, 67_960) },
    { id: 'tcs26-life-winter', type: 'winter', surface: 'dry', size: '205/55 R16', figure: life(33_400, 52_800) },
  ]),
  // The best tyre of each season, four years later.
  ...from('tcs-2026-summer', 'measured', [
    { id: 'tcs26s-dry-touring', type: 'touring', surface: 'dry', size: '205/55 R16', road: degrees(30, 36), figure: stop(80, 23) },
    { id: 'tcs26s-dry-winter', type: 'winter', surface: 'dry', size: '205/55 R16', road: degrees(30, 36), figure: stop(80, 26.5) },
    { id: 'tcs26s-dry-allseason', type: 'allseason', surface: 'dry', size: '205/55 R16', road: degrees(30, 36), figure: stop(80, 26) },
    { id: 'tcs26s-wet7-touring', type: 'touring', surface: 'wet', size: '175/65 R14 T', road: degrees(7, 7), figure: stop(80, 41) },
    { id: 'tcs26s-wet7-winter', type: 'winter', surface: 'wet', size: '175/65 R14 T', road: degrees(7, 7), figure: stop(80, 35.5) },
    { id: 'tcs26s-wet7-allseason', type: 'allseason', surface: 'wet', size: '175/65 R14 T', road: degrees(7, 7), figure: stop(80, 33) },
  ]),
  // Whole fields of one size, the best tyre and the worst, on one track.
  ...from('adac-street', 'measured', [
    { id: 'adac25-dry-street', type: 'street', surface: 'dry', figure: stop(100, 34.8, 39.5) },
    { id: 'adac25-wet-street', type: 'street', surface: 'wet', figure: stop(80, 28.4, 45.1) },
  ], { size: '225/40 R18' }),
  ...from('adac-summer', 'measured', [
    { id: 'adac24-dry-touring', type: 'touring', surface: 'dry', figure: stop(100, 35.4, 40.9) },
    { id: 'adac24-wet-touring', type: 'touring', surface: 'wet', figure: stop(80, 28.5, 35.1) },
  ], { size: '215/55 R17' }),
  ...from('adac-touring-2026', 'measured', [
    { id: 'adac26-dry-touring', type: 'touring', surface: 'dry', figure: stop(100, 33.9, 36.7) },
    { id: 'adac26-wet-touring', type: 'touring', surface: 'wet', figure: stop(80, 30.1, 37.9) },
  ], { size: '225/50 R17' }),
  ...from('adac-winter', 'measured', [
    { id: 'adac25-dry-winter', type: 'winter', surface: 'dry', figure: stop(100, 41.4, 46.2) },
    { id: 'adac25-wet-winter', type: 'winter', surface: 'wet', figure: stop(80, 31.7, 47.1) },
    { id: 'adac25-snow-winter', type: 'winter', surface: 'snow', figure: stop(30, 9.2, 12.2) },
    { id: 'adac25-ice-winter', type: 'winter', surface: 'ice', figure: stop(20, 15.2, 21.1) },
  ], { size: '225/40 R18' }),
  ...from('adac-allseason', 'measured', [
    { id: 'adac25-dry-allseason', type: 'allseason', surface: 'dry', figure: stop(100, 38, 45.3) },
    { id: 'adac25-wet-allseason', type: 'allseason', surface: 'wet', figure: stop(80, 31.3, 42.6) },
    { id: 'adac25-snow-allseason', type: 'allseason', surface: 'snow', figure: stop(30, 9, 12.5) },
    { id: 'adac25-ice-allseason', type: 'allseason', surface: 'ice', figure: stop(20, 14.2, 18.7) },
  ], { size: '225/45 R17' }),
  // Cold asphalt, wet and dry, whose temperature the magazine does not give: a summer and a winter tyre beside seven all-season ones.
  ...from('sport-auto-allseason', 'measured', [
    { id: 'sa20-cold-dry-winter', type: 'winter', surface: 'dry', figure: beside('touring', 36.6, 43.8) },
    { id: 'sa20-cold-dry-allseason', type: 'allseason', surface: 'dry', figure: beside('touring', 36.6, 39.6, 43.8) },
    { id: 'sa20-aquaplaning', type: 'allseason', surface: 'wet', water: Millimetres(9), figure: floats(90.2, 97.2) },
  ], { car: 'BMW 330i', size: '225/45 R18' }),
  // One all-season tyre, the best of the test in the dry, beside a summer and a winter tyre of its own brand. The article
  // gives the metres without the speed; 100 is the magazine's usual dry stop [estimate].
  ...from('ams-allseason', 'measured', [
    { id: 'ams-dry-allseason-touring', type: 'allseason', surface: 'dry', figure: longer(100, 3.4, 'touring') },
    { id: 'ams-dry-allseason-winter', type: 'allseason', surface: 'dry', figure: longer(100, -3.8, 'winter') },
  ], { car: 'BMW 3 Series', size: '225/45 R18' }),
  ...from('ams-m2', 'measured', [
    // "At best": the shortest stop of the six road tyres, so it stands above the middle of the type.
    { id: 'ams-wet-street', type: 'street', surface: 'wet', figure: stop(80, 29) },
    { id: 'ams-wet-semi', type: 'semi', surface: 'wet', figure: stop(80, 38, 43) },
  ], { car: 'BMW M2', size: '245/35 R19, 265/35 R19' }),
  ...from('motor1-i30n', 'measured', [
    // 1:38.02 on road tyres, 1:34.81 on semi-slicks, 1:32.33 and 1:31.79 on two sets of slicks.
    { id: 'i30n-street-semi', type: 'semi', surface: 'dry', figure: lapGain('street', 3.3) },
    { id: 'i30n-semi-slick', type: 'slick', surface: 'dry', figure: lapGain('semi', 2.6, 3.2) },
  ], { car: 'Hyundai i30 N' }),
  ...from('tegiwa', 'measured', [
    // 1:56.06 on the road tyre, 1:53.30 to 1:51.96 on five others.
    { id: 'm240i-street-track200', type: 'track200', surface: 'dry', figure: lapGain('street', 2.4, 3.5) },
  ], { car: 'BMW M240i', size: '235/40 R18, 265/40 R18' }),
  ...from('adac-winter-in-summer', 'measured', [
    { id: 'adac-summer-winter', type: 'winter', surface: 'dry', figure: { kind: 'stillAt', fromKmh: KmPerH(100), kmh: KmPerH(37), when: 'touring' } },
  ]),
  // One all-season tyre in four sizes on one car, air of 30 °C: the best size and the worst.
  ...from('tuv-golf', 'measured', [
    { id: 'golf-dry', type: 'allseason', surface: 'dry', size: '195/65 R15 – 225/40 R18', figure: stop(100, 41.5, 43) },
    { id: 'golf-wet', type: 'allseason', surface: 'wet', size: '195/65 R15 – 225/40 R18', figure: stop(80, 35.5, 37) },
    { id: 'golf-aquaplaning-195', type: 'allseason', surface: 'wet', size: '195/65 R15', figure: floats(90) },
    { id: 'golf-aquaplaning-225', type: 'allseason', surface: 'wet', size: '225/40 R18', figure: floats(76.1) },
  ], { car: 'Volkswagen Golf' }),
  ...from('flat-trac', 'measured', [
    { id: 'flat-trac-hot-peak', type: 'street', surface: 'dry', figure: change('peak', { fromColdToHot: true }, -10) },
    { id: 'flat-trac-hot-stiffness', type: 'street', surface: 'dry', figure: change('cornering-stiffness', { fromColdToHot: true }, -25, -20) },
    { id: 'flat-trac-pressure', type: 'street', surface: 'dry', figure: change('cornering-stiffness', { pressureShare: 1.2 }, 10) },
    { id: 'flat-trac-worn-stiffness', type: 'street', surface: 'dry', figure: change('cornering-stiffness', { treadDepthShare: 0.4 }, 30) },
    { id: 'flat-trac-worn-peak', type: 'street', surface: 'dry', figure: change('peak', { treadDepthShare: 0.4 }, 10) },
  ]),
  // The curve fitted there, 1 + 0.25·τ − 0.1·τ² with τ = (T − 50)/50, read at two temperatures.
  ...from('fsae', 'measured', [{ id: 'fsae-slick-cold', type: 'slick', surface: 'dry', figure: change('peak', { tread: degrees(100, 20) }, -29.2) }]),
  // The peaks of the two fits, 2.528 and 2.360 at 657 N.
  ...from('ttc', 'measured', [
    { id: 'fsae-slick-pressure', type: 'slick', surface: 'dry', size: '16×7.5-10', figure: change('peak', { bar: [BarGauge(0.55), BarGauge(0.97)] }, -6.7) },
  ]),
  // Smooth ice, the slip that holds best. The tyre without studs there is a winter tyre made for them.
  ...from('wsdot', 'measured', [
    { id: 'vti-ice0-nordic', type: 'nordic', surface: 'ice', road: degrees(0, 0), figure: friction(0.09, 0.11) },
    { id: 'vti-ice0-studded', type: 'studded', surface: 'ice', road: degrees(0, 0), figure: friction(0.14, 0.21) },
    { id: 'vti-cold-nordic', type: 'nordic', surface: 'ice', road: degrees(-14, -1), figure: friction(0.09, 0.25) },
    { id: 'vti-cold-studded', type: 'studded', surface: 'ice', road: degrees(-14, -1), figure: friction(0.14, 0.26) },
  ]),
  // Smooth ice of −3 °C: the winter and the summer tyre beside the Nordic one, in three series of stops.
  ...from('vti-2022', 'measured', [
    { id: 'vti22-ice-winter', type: 'winter', surface: 'ice', road: degrees(-3, -3), figure: longerBy('nordic', 16, 45) },
    { id: 'vti22-ice-allseason', type: 'allseason', surface: 'ice', road: degrees(-3, -3), figure: longerBy('nordic', 50) },
    { id: 'vti22-ice-touring', type: 'touring', surface: 'ice', road: degrees(-3, -3), figure: longerBy('nordic', 53) },
    { id: 'vti22-snow-winter', type: 'winter', surface: 'snow', figure: longerBy('nordic', 6) },
    { id: 'vti22-snow-studded', type: 'studded', surface: 'snow', figure: longerBy('nordic', 2) },
  ]),
  // One brand's tyre of each type on one car, by the stop. The seventh, an all-season tyre without the snowflake mark
  // (60.24 m on snow, 57.9 on ice), is of a kind the site has no type for, and the summer tyre was not taken to the ice.
  ...from('tr-seven-types', 'measured', [
    { id: 'brand-dry-winter', type: 'winter', surface: 'dry', figure: beside('touring', 25.62, 29.74) },
    { id: 'brand-dry-nordic', type: 'nordic', surface: 'dry', figure: beside('touring', 25.62, 31.58) },
    { id: 'brand-dry-studded', type: 'studded', surface: 'dry', figure: beside('touring', 25.62, 33.21) },
    { id: 'brand-snow-studded', type: 'studded', surface: 'snow', figure: beside('nordic', 33.87, 32.83) },
    { id: 'brand-snow-allseason', type: 'allseason', surface: 'snow', figure: beside('nordic', 33.87, 35.19) },
    { id: 'brand-snow-touring', type: 'touring', surface: 'snow', figure: beside('nordic', 33.87, 98.62) },
    { id: 'brand-ice-studded', type: 'studded', surface: 'ice', figure: beside('nordic', 26.78, 24.23) },
    { id: 'brand-ice-winter', type: 'winter', surface: 'ice', figure: beside('nordic', 26.78, 43.25) },
    { id: 'brand-ice-allseason', type: 'allseason', surface: 'ice', figure: beside('nordic', 26.78, 48.45) },
  ], { size: '205/55 R16' }),
  // Five winter tyres as new, with 4 and with 2 mm: the mean of what each lost.
  ...from('adac-worn', 'measured', [
    { id: 'worn4-aquaplaning', type: 'winter', surface: 'wet', figure: change('aquaplaning-speed', HALF_WORN, -12) },
    { id: 'worn2-aquaplaning', type: 'winter', surface: 'wet', figure: change('aquaplaning-speed', QUARTER_LEFT, -22) },
    { id: 'worn2-wet-stop', type: 'winter', surface: 'wet', figure: change('stop', QUARTER_LEFT, 17) },
    { id: 'worn4-snow-traction', type: 'winter', surface: 'snow', figure: change('traction', HALF_WORN, -8.8) },
    { id: 'worn2-snow-traction', type: 'winter', surface: 'snow', figure: change('traction', QUARTER_LEFT, -15.9) },
    { id: 'worn4-snow-stop', type: 'winter', surface: 'snow', figure: change('stop', HALF_WORN, 12.4) },
    { id: 'worn2-snow-stop', type: 'winter', surface: 'snow', figure: change('stop', QUARTER_LEFT, 20.5) },
  ], { size: '185/65 R15' }),
  // The best stop of a comparison, on tyres "rolled warm": below the eighty degrees where the maker opens their window.
  ...from('gt4-n1', 'measured', [
    { id: 'gt4-semi', type: 'semi', surface: 'dry', car: 'Porsche 718 Cayman GT4', figure: stop(100, 34.4) },
  ]),
  // A steady turn of 300 feet: the same model on both tyres.
  ...from('car-and-driver', 'measured', [
    { id: 'eray-allseason', type: 'allseason', surface: 'dry', figure: skidpad(1.01) },
    { id: 'eray-street', type: 'street', surface: 'dry', figure: skidpad(1.08) },
  ], { car: 'Chevrolet Corvette E-Ray' }),
  // Nine cars on some 5 cm of loose crushed limestone, from 35 mph; the friction is read off the chart of the stops.
  ...from('nhtsa', 'measured', [
    { id: 'gravel-stop', type: 'touring', surface: 'gravel', figure: friction(0.36, 0.46) },
    { id: 'gravel-abs', type: 'touring', surface: 'gravel', figure: change('stop', { antiLock: true }, 27.2) },
  ]),
  // Eight all-terrain tyres beside one passenger car's all-season tyre: the best of them in the wet, which stopped in
  // "just under 40 metres", and the worst.
  ...from('adac-at', 'measured', [
    { id: 'adac-wet-offroad', type: 'offroad', surface: 'wet', figure: longer(80, 6, 'allseason') },
    { id: 'adac-dry-offroad', type: 'offroad', surface: 'dry', figure: beside('allseason', 41, 46.1, 49.3) },
    { id: 'adac-snow-offroad', type: 'offroad', surface: 'snow', figure: stop(30, 10.9, 12.8) },
    { id: 'adac-wet-offroad-worst', type: 'offroad', surface: 'wet', figure: stop(80, 48.8) },
  ], { size: '225/65 R17' }),

  // Accounts and excerpts from here on.
  ...from('motor-authority', 'unchecked', [
    { id: 'cold-dry-touring', type: 'touring', surface: 'dry', road: degrees(-4, -4), figure: stopInFeet(60, 127, 130) },
    { id: 'cold-dry-winter', type: 'winter', surface: 'dry', road: degrees(-4, -4), figure: stopInFeet(60, 157, 165) },
  ]),
  ...from('autobild-m2cs', 'unchecked', [
    { id: 'm2cs-dry-semi', type: 'semi', surface: 'dry', figure: stop(100, 28.8, 30.9) },
    { id: 'm2cs-wet-semi', type: 'semi', surface: 'wet', figure: stop(100, 47, 55.5) },
    // Beside the middle of four semi-slicks (50.1 to 55.5 m); the fifth, by its grooves the most a road tyre, stopped in 47.
    { id: 'm2cs-wet-slick', type: 'slick', surface: 'wet', figure: beside('semi', 52.6, 113.8) },
    { id: 'm2cs-wet-track200', type: 'track200', surface: 'wet', figure: beside('semi', 52.6, 47.2) },
    { id: 'm2cs-semi-slick', type: 'slick', surface: 'dry', figure: lapGain('semi', 0.6) },
  ], { car: 'BMW M2 CS' }),
  ...from('tirerack-pressure', 'unchecked', [{ id: 'm2-skidpad-semi', type: 'semi', surface: 'dry', car: 'BMW M2', figure: skidpad(1.12) }]),
  ...from('tr-pressure', 'unchecked', [
    { id: 'pressure-low-wet-stop', type: 'street', surface: 'wet', figure: change('stop', { bar: [BarGauge(2.4), BarGauge(1.7)] }, 8.9) },
    { id: 'pressure-low-dry-stop', type: 'street', surface: 'dry', figure: change('stop', { bar: [BarGauge(2.4), BarGauge(1.7)] }, -0.8) },
    { id: 'pressure-high-dry-stop', type: 'street', surface: 'dry', figure: change('stop', { bar: [BarGauge(2.4), BarGauge(3.1)] }, 1.4) },
    { id: 'pressure-low-aquaplaning', type: 'street', surface: 'wet', figure: change('aquaplaning-speed', { bar: [BarGauge(2.4), BarGauge(1.7)] }, -10.6) },
    { id: 'pressure-high-aquaplaning', type: 'street', surface: 'wet', figure: change('aquaplaning-speed', { bar: [BarGauge(2.4), BarGauge(3.1)] }, 4.1) },
    { id: 'pressure-high-wet-stop', type: 'street', surface: 'wet', figure: change('stop', { bar: [BarGauge(2.4), BarGauge(3.1)] }, -0.1) },
  ]),
  ...from('tr-road-track', 'unchecked', [
    { id: 'v70a-warm-up', type: 'semi', surface: 'dry', figure: { kind: 'warmUp', first: Seconds(83.4), best: Seconds(82.9) } },
  ]),
];

/** What a page may show: only tests somebody has read. */
export const shownTests = (type: TyreId, surface: SurfaceId): readonly TyreTest[] =>
  TYRE_TESTS.filter((test) => test.status === 'measured' && test.type === type && test.surface === surface);
