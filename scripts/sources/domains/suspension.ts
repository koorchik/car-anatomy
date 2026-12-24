import { CHASSIS_CONTROLS } from '../../../src/suspension-designer/controls.ts';
import { axleOf, isWishbone, type AxleEnd, type ChassisDesign } from '../../../src/suspension-designer/design.ts';
import type { Domain } from '../domain.ts';
import type { Basis } from '../register.ts';

const CONTROLS = new Map(CHASSIS_CONTROLS.map((c) => [c.key as string, c]));

/** Whether a parameter of a page car's design is read by the layout it has: the design keeps those of every other too. */
function read(design: ChassisDesign, key: string): boolean {
  const end = key.at(-1) as AxleEnd;
  // Three parameters are no controls of the designer's panel, and what is a strut's or a wishbone's says itself.
  if (key.startsWith('strutDamper')) return axleOf(design, end).layout === 'macpherson';
  if (key.startsWith('tieRodZMm')) return isWishbone(axleOf(design, end).layout);
  if (key.startsWith('steerArmAhead')) return end === 'F' && isWishbone(axleOf(design, end).layout);
  const control = CONTROLS.get(key);
  return control !== undefined && (control.applies?.(design) ?? true);
}

/** The same parameter of both axles. */
const ends = (...keys: string[]): string[] => keys.flatMap((key) => [`design.${key}F`, `design.${key}R`]);
/** Geometry nobody publishes, by the entry of the template that draws it. */
const typical = (by: string, ...keys: string[]): Basis => ({ field: ends(...keys), basis: 'estimate', by: `suspension/${by}`, note: 'Makers do not publish hardpoints: the typical ones of the layout, on the tracks and the tyres of the car.' });

/** What is the same for every page car: the figures no maker gives, and those the site works out. */
const PAGE_CARS: readonly Basis[] = [
  { field: 'design.massKg', basis: 'derived', from: ['kerbMassKg'], by: 'kerb mass + a driver of 75 kg' },
  { field: 'design.brakeFront', basis: 'derived', from: ['design.frontShare', 'design.cgHeightMm', 'design.wheelbaseMm'], by: 'brakes/site-front-share' },
  { field: 'design.cgHeightMm', basis: 'estimate', note: 'Nobody measured this car: the height of its class (src/vehicle/cg-height.ts).' },
  { field: 'design.tyre', basis: 'estimate', by: 'suspension/classic-tyre-year' },
  { field: 'design.dampers', basis: 'estimate', note: 'Passive dampers stand for whatever the car has.' },
  { field: 'design.finalDrive', basis: 'estimate', by: 'suspension/typical-corner' },
  typical('wishbone-typical', 'kpiDeg', 'casterDeg', 'scrubMm', 'lowerArmMm', 'upperArmMm', 'upperAngleDeg', 'lowerPivotZMm', 'lowerBallZMm', 'upperBallZMm', 'svAngleDeg', 'tieRodZMm', 'tieRodDzMm', 'steerArmAhead'),
  typical('split-knuckle', 'kingpinOffsetMm'),
  typical('pivot-typical', 'pivotArmMm', 'pivotYMm', 'pivotDzMm', 'pivotSvDeg', 'sweepDeg'),
  typical('twist-beam-typical', 'beamPos', 'shearDzMm', 'beamArmMm', 'beamBushInMm', 'beamBushDzMm', 'beamTorsionNmRad'),
  typical('solid-axle-typical', 'lowerLinkMm', 'upperLinkMm', 'linkAngleDeg', 'upperLinkAngleDeg', 'lateralZMm'),
  typical('pushrod-typical', 'rockerRatio', 'rockerProgressionDeg', 'thirdSpringNmm'),
  { field: ends('diffOutputYMm', 'diffOutputDzMm'), basis: 'estimate', note: 'Typical inner joints of the half-shafts: the gearbox of this car is not on the site.' },
  { field: ends('camberDeg'), basis: 'estimate', by: 'suspension/static-camber' },
  { field: ends('toeDeg'), basis: 'estimate', note: 'Straight wheels: makers give a window of a few minutes about it.' },
  { field: ends('springKind'), basis: 'estimate', note: 'A plain coil: no maker\'s rate or shape of a spring stands in the design.' },
  { field: ends('damper'), basis: 'estimate', by: 'suspension/damper-presets' },
  { field: ends('barMm', 'barWallMm', 'barArmMm'), basis: 'estimate', by: 'suspension/typical-bars' },
  { field: ends('unsprungKg'), basis: 'estimate', by: 'suspension/typical-corner', note: '40 kg a corner, 60 on a live axle and 50 on a de Dion one, less under a car too light for it.' },
  { field: ends('knuckle'), basis: 'estimate', note: 'The usual knuckle that turns with the strut: a maker names only the other kind.' },
  { field: ends('strutDamper'), basis: 'estimate', note: 'The usual way up: a maker names only the other one.' },
  { field: ends('brakeInboard'), basis: 'estimate', note: 'At the wheel, as on nearly every car: a maker names only the other place.' },
  { field: ends('steeringGear'), basis: 'estimate', note: 'A rack: no document read here names the gear of this car.' },
  { field: ends('rackMmPerRev', 'variableRatio'), basis: 'estimate', note: 'A typical rack of 50 mm a turn and an even ratio: makers print the ratio of the wheel at best.' },
  { field: ends('boxRatio', 'dragLinkDeg'), basis: 'estimate', by: 'suspension/steered-beam-typical' },
  { field: ends('assist'), basis: 'estimate', by: 'suspension/assist-curves' },
];

export const DOMAIN: Domain = {
  id: 'suspension',
  title: 'Підвіска, кермо й шасі',
  records: {
    suspensions: {
      stated: true,
      notFigures: ['facts', 'frontStandIn'],
      common: PAGE_CARS,
      applies: (record, path) => !path.startsWith('design.') || read((record as { design: ChassisDesign }).design, path.slice('design.'.length)),
    },
    chassis: {
      stated: true,
      common: [
        { field: ['front.knuckle', 'rear.knuckle'], basis: 'estimate', note: 'The usual knuckle that turns with the strut: a maker names only the other kind.' },
        { field: 'turning.kind', basis: 'unverified', note: 'No document read says whether its figure is kerb to kerb; the word of the trade usually means that.' },
      ],
    },
    'steering-examples': { stated: true },
  },
  code: ['src/suspension', 'src/suspension-designer'],
  docs: ['docs/suspension-model.md'],
};
