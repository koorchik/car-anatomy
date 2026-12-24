import type { Domain, RecordKind } from '../domain.ts';

const CAR: RecordKind = {
  stated: true,
  // How a figure was found, in the record's own words: the figures are its neighbours.
  notFigures: ['body.cgKnown.method', 'body.inertia.source'],
  common: [
    {
      field: 'mount.front', basis: 'derived', from: ['mount.axis', 'mount.position'], by: 'vehicle/mount-frame',
      note: 'The flywheel faces the gearbox, so the other end looks away from it.',
    },
    {
      field: 'body.cgHeightM', basis: 'estimate', by: 'vehicle/cg-classes',
      note: 'Nobody measured or rated this car: the height of its class, set by what NHTSA measured and rated on other cars.',
    },
    {
      field: 'dimensions.profile', basis: 'estimate',
      note: 'Makers print no such points: placed by eye on photographs and side views, for the look of the shell alone.',
    },
    {
      field: ['packaging.crankFront', 'packaging.bay', 'packaging.exhaustExit', 'packaging.fuelTank', 'packaging.radiator', 'packaging.intercooler'],
      basis: 'estimate',
      note: 'Makers print no coordinates: placed so that the parts the site draws find room where photographs and cutaways show them.',
    },
  ],
};

export const DOMAIN: Domain = {
  id: 'vehicle',
  title: 'Авто, коло й опір руху',
  records: { cars: CAR, 'electric-cars': CAR, surfaces: {} },
  code: ['src/vehicle', 'src/car-designer', 'src/shared/units.ts'],
  docs: ['docs/vehicle-model.md'],
};
