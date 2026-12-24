// Where the scene «Rubber» of a tyre's page (src/ui/tyres/rubber-markup.ts) has its explanations from: how rubber grips
// the stones, what heat and load do to it, and what tears and boils it on a track. Two of the tests lie in tyre-tests.ts.

import { TYRE_SOURCES } from './tyre-tests.ts';

export const RUBBER_SOURCES = {
  michelin: { title: 'Michelin, The tyre: grip, 2001', url: 'https://docenti.ing.unipi.it/~a005973/Michelin_Tire_Grip.pdf' },
  persson: { title: 'Persson, Rubber friction and tire dynamics, 2010', url: 'https://arxiv.org/pdf/1007.2713' },
  fortunato: { title: 'Fortunato et al., Dependency of rubber friction on normal force, 2015', url: 'https://arxiv.org/pdf/1512.01359' },
  graining: { title: "Pirelli, It's graining men", url: 'https://pirelli.com/global/en-ww/race/racingspot/formula-1/it-s-graining-men--124082' },
  blistering: { title: 'RacingNews365, A guide to F1 tyre terminology', url: 'https://racingnews365.com/a-guide-to-f1-tyre-terminology' },
  ice: TYRE_SOURCES.wsdot,
  window: TYRE_SOURCES['flat-trac'],
} as const;
