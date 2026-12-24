import type { Domain } from '../domain.ts';

export const DOMAIN: Domain = {
  id: 'tyres',
  title: 'Шини',
  records: {
    tyres: { notFigures: ['TYRE_FILES.sedan-pac02.file', 'TYRE_FILES.sedan-pac02.nominalBarSource', 'TYRE_FILES.mf-185-80r14.file', 'TYRE_FILES.mf-185-80r14.nominalBarSource'] },
    'tyre-types': {
      // The studs are what the type is.
      notFigures: ['ice.studs'],
      noneCounts: ['wet.window', 'snow.window', 'gravel.window'],
      common: [
        { field: 'dry.mu', basis: 'derived', from: ['tyres#TYRE_MU'], by: 'the dry friction of the type, as the lap has it' },
        { field: ['dry.reference', 'wet.reference', 'snow.reference', 'gravel.reference', 'REFERENCE'], basis: 'estimate', note: 'The conditions the friction belongs to: 16 °C wet and −3 °C on snow are those of the TCS 2022, a dry road of 30 °C with 20 K on top for a road tyre, the optimum for a tyre of the track; ice at −5 °C is our choice between the tests.' },
        { field: 'dry.window', basis: 'estimate', by: 'tyres/dry-window' },
        { field: 'wet.window', basis: 'estimate', by: 'tyres/wet-window' },
        { field: ['snow.window', 'gravel.window'], basis: 'estimate', note: 'Nobody gives the friction there at two temperatures of the tread, so it does not change with it.' },
        { field: ['dry.band', 'wet.band', 'snow.band', 'ice.band'], basis: 'estimate', note: 'Nobody compared the brands of this type there: about the spread of the types somebody did compare (7 % dry, 8 to 23 % wet, 5 to 7 % on snow, 14 to 16 % on ice).' },
        { field: 'grooves', basis: 'estimate', by: 'tyres/spin-up' },
        { field: 'rolling', basis: 'estimate', note: 'The usual class of such a tyre; the label of one tyre tells of that tyre alone.' },
      ],
    },
  },
  code: [...['car-tyre', 'tyre-curves', 'tyre-data', 'tyre-patch', 'tyre-rating', 'tyre-sidewall', 'tyre-size', 'tyre-slip', 'tyre'].map((f) => `src/vehicle/${f}.ts`), 'src/tyres'],
  docs: ['docs/tyre-model.md', 'docs/suspension-model.md', 'docs/vehicle-model.md', 'docs/research/tyres.md'],
};
