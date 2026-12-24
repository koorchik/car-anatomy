// A design's name in a link (src/i18n/site-names.ts) on an English page: what the site named shows in English whatever
// page the link was made on, and goes into a new link in the source language; what the visitor typed stays as typed.

import { beforeAll, describe, expect, it, vi } from 'vitest';
import { fromBase64Url, toBase64Url } from '../src/shared/base64url.ts';

vi.mock('../src/i18n/locale.ts', () => ({ locale: 'en', numberLocale: 'en-US' }));

type Codec = typeof import('../src/designer/codec.ts');
type BoxCodec = typeof import('../src/gearbox-designer/codec.ts');
let engine: Codec;
let gearbox: BoxCodec;

const link = (name: string): string => toBase64Url(JSON.stringify({ name }));
const carried = (code: string): string => (JSON.parse(fromBase64Url(code)) as { name: string }).name;

beforeAll(async () => {
  const { registerDictionary, registerRecordText } = await import('../src/i18n/english.ts');
  registerRecordText('engine-records', (await import('../src/i18n/en/engine-records.ts')).ENGINE_RECORDS_EN);
  registerDictionary('presets', (await import('../src/i18n/en/presets.ts')).PRESETS_EN);
  registerDictionary('gearbox-designer', (await import('../src/i18n/en/gearbox-designer.ts')).GEARBOX_DESIGNER_EN);
  await import('../src/designer/presets.ts');
  await import('../src/gearbox-designer/presets.ts');
  engine = await import('../src/designer/codec.ts');
  gearbox = await import('../src/gearbox-designer/codec.ts');
});

describe('a name in a link', () => {
  it.each([
    ['Fiat 500 F (499,5 см³)', 'Fiat 500 F (499.5 cc)'],
    ['ЗАЗ-1102 «Таврія» (МеМЗ-245)', 'ZAZ-1102 Tavria (MeMZ-245)'],
    ['Міллер із турбіною', 'Turbo Miller'],
    ['Мій Fiat 500 F (499,5 см³), змінений', 'My Fiat 500 F (499.5 cc), modified'],
    ['Мій KTM 690 Duke (LC4), змінений', 'My KTM 690 Duke (LC4), modified'],
  ])('%s is %s on an English page, and goes on in the source language', (source, english) => {
    const d = engine.decodeDesign(link(source))!;
    expect(d.name).toBe(english);
    expect(carried(engine.encodeDesign(d))).toBe(source);
    expect(engine.decodeDesign(engine.encodeDesign(d))).toEqual(d);
  });

  it('stays as the visitor typed it', () => {
    for (const name of ['Дідів мотор', 'Мій Fiat, змінений', 'Двигун']) {
      const d = engine.decodeDesign(link(name))!;
      expect(d.name).toBe(name);
      expect(carried(engine.encodeDesign(d))).toBe(name);
    }
  });

  it('is a gearbox’s own too', () => {
    const d = gearbox.decodeGearboxDesign(link('Прямозуба гоночна'))!;
    expect(d.name).not.toMatch(/[а-яіїє]/i);
    expect(carried(gearbox.encodeGearboxDesign(d))).toBe('Прямозуба гоночна');
    expect(gearbox.decodeGearboxDesign(link('Гоночна'))!.name).toBe('Гоночна');
  });
});
