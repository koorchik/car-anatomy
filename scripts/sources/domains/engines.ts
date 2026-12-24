import type { Domain, RecordKind } from '../domain.ts';
import type { Basis } from '../register.ts';

/** A design keeps its hardware among its own fields, a page of the catalogue in a part of its own. */
const HARDWARE = ['sump', 'oilL', 'oilCooler', 'oilFilter', 'oilPump', 'pistonJets', 'fuelSystem', 'ignition', 'sparkPlugs', 'glowPlugs', 'cooling', 'railMaxBar'];

const common = (facts: string, hardware: string): Basis[] => [
  {
    field: [
      'firing.order', 'firing.intervals', 'firing',
      ...['layout', 'cylinders', 'veeAngle', 'wAngle', 'narrowAngle', 'bore', 'stroke', 'rotorR', 'rotorE', 'rotorWidth', 'compression', 'balanceShafts'].map((f) => `design.${f}`),
      ...['valvetrain', 'valvesPerCyl', 'camPhaser', 'intakePhaseRange', 'exhaustPhaseRange', 'camSwitch', 'switchRpm', 'liftControl'].map((f) => `design.${f}`),
      ...['deactivation', 'deactivateGroup', 'deactivateRpm', 'charger', 'boostBar', 'fuel', 'directInjection', 'rpmLimit', 'blockMaterial'].map((f) => `design.${f}`),
      ...HARDWARE.map((f) => `${hardware}.${f}`),
      ...['years', 'engineCode', 'powerHp', 'powerRpm', 'torqueNm', 'torqueRpm'].map((f) => `${facts}${f}`),
      'variableValves', 'sideValve', 'stagedTurbos', 'chamberCc',
    ],
    basis: 'unverified',
    note: 'None of the documents read for this engine says it: the value is the one the site had before its register.',
  },
  {
    field: ['design.rodLength'], basis: 'estimate', by: 'engines/rod-ratio',
    note: 'Makers seldom print it: the stroke times the usual ratio of the layout, and the article says so.',
  },
  {
    field: ['design.intakeValve', 'design.exhaustValve', 'design.lift', 'design.intakeDuration', 'design.exhaustDuration', 'design.lobeSeparation', 'design.lowLift', 'design.lowDuration', 'design.springForce'],
    basis: 'estimate',
    note: 'Nobody publishes it for this engine: the usual size for its bore, its speed and its character, set so that the model comes to the published power and torque.',
  },
  {
    field: ['design.runnerLength', 'design.runnerDia', 'design.headerLength', 'design.headerDia', 'design.headerLengths', 'design.headerSpread', 'design.pipeDia', 'design.pipeLength'],
    basis: 'estimate',
    note: 'Nobody publishes it for this engine: a usual pipe for its power and its speed of best torque, set together with the valves.',
  },
  {
    field: ['design.muffler', 'design.mufflerOpen', 'design.catalyst', 'design.collector', 'design.collectorOf', 'design.pans', 'design.exhaust'],
    basis: 'estimate',
    note: 'How the pipes join follows from the layout, how open they are from the kind and the age of the car.',
  },
  {
    field: ['design.rasp', 'design.pops', 'design.turboWhine', 'design.blowoff', 'factory.rough', 'trim'],
    basis: 'estimate',
    note: 'The character of the voice, which no document gives as a number: set by the kind of the car and, where voiceEvidence says so, by what reviews tell of it.',
  },
  {
    field: ['factory.revTimeS', 'factory.idleRpm', 'design.flywheelKg'],
    basis: 'estimate',
    note: 'Nobody publishes it for this engine: usual for its size, its number of cylinders and its use.',
  },
  {
    field: ['design.lambda', 'design.ignitionOffset'],
    basis: 'estimate',
    note: 'The setting of the engine computer or the carburettor at full load, which makers keep to themselves: rich as is usual for the fuel and the charge.',
  },
  {
    field: ['design.turboSizeHp', 'design.intercooler'],
    basis: 'estimate',
    note: 'The size of a turbine in the measure of the model alone: set so that the boost arrives where the maker promises the torque.',
  },
  {
    field: ['design.pistonMaterial', 'design.rodMaterial', 'design.crankPreset'],
    basis: 'estimate',
    note: 'The usual choice for the load and the speed of the engine, where no document names the part.',
  },
];

/** The words the article has for a field («Не вдалося звірити…»), and the fields that stand behind each. */
const WORDS: Readonly<Record<string, readonly string[]>> = {
  redline: ['design.rpmLimit'],
  firingOrder: ['firing.order', 'firing'],
  firingIntervals: ['firing.intervals'],
  exhaust: ['design.collector', 'design.collectorOf', 'design.pans'],
  phaseRange: ['design.intakePhaseRange', 'design.exhaustPhaseRange'],
  lowCam: ['design.lowDuration', 'design.lowLift'],
  idle: ['factory.idleRpm'],
  deactivation: ['design.deactivation', 'design.deactivateGroup', 'design.deactivateRpm'],
  ...Object.fromEntries(HARDWARE.map((f) => [f, [`systems.${f}`, `design.${f}`]])),
  ...Object.fromEntries(['years', 'engineCode', 'powerHp', 'powerRpm', 'torqueNm', 'torqueRpm'].map((f) => [f, [f, `facts.${f}`]])),
  ...Object.fromEntries(
    ['fuel', 'compression', 'blockMaterial', 'valvetrain', 'valvesPerCyl', 'charger', 'boostBar', 'turboSizeHp', 'directInjection', 'bore', 'stroke', 'veeAngle', 'rodLength', 'rotorR', 'rotorE', 'rotorWidth',
      'flywheelKg', 'headerLength', 'intakeDuration', 'camPhaser', 'camSwitch', 'switchRpm', 'liftControl'].map((f) => [f, [`design.${f}`]]),
  ),
};

/** What says how the site draws or tells a thing, and is no figure of the engine. */
const HOW_SHOWN = ['voiceEvidence', 'facts.voiceEvidence', 'rodLengthSourced', 'balancerNotDrawn', 'design.veeMirror', 'design.switchKind'];

const applies = (record: unknown, path: string): boolean => {
  const { design, firing } = record as { design?: { layout?: string; cylinders?: number }; firing?: unknown };
  // The base of a page has no years of its own where the page is about a layout.
  if (path === 'years') return (record as { years?: string }).years !== '';
  // One or two cylinders have no order to choose.
  if (path === 'firing.order') return Array.isArray((firing as { order?: unknown[] } | undefined)?.order) && (firing as { order: unknown[] }).order.length > 2;
  // A rotor breathes through ports.
  return !(design?.layout === 'rotary' && /^design\.(?:valvesPerCyl|valvetrain|intakeValve|exhaustValve|lift|springForce)$/.test(path));
};

/** «Оцінка за об’ємом двигуна» of the oil, and «узято типове для такого двигуна» of the rest (src/data/stated-systems.ts). */
const DEFAULTS = ['oilL', 'ignition', 'sparkPlugs', 'oilCooler', 'pistonJets', 'oilPump'].flatMap((f) => [`systems.${f}`, `design.${f}`]);

const kind = (facts: string, hardware: string): RecordKind => ({ stated: true, notFigures: HOW_SHOWN, applies, common: common(facts, hardware), words: WORDS, defaults: DEFAULTS });

export const DOMAIN: Domain = {
  id: 'engines',
  title: 'Двигуни й конструктор двигуна',
  records: { engines: kind('', 'systems'), 'design-engines': kind('facts.', 'design') },
  code: ['src/engine', 'src/designer'],
  docs: ['docs/engine-designer-model.md', 'docs/engine-systems-model.md'],
};
