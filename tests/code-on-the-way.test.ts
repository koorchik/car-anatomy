// What the shell says of a page's code on its way (src/shell/code-on-the-way.ts). A page often waits for two pieces:
// the oil page came to nothing while the engine's oil layer arrived a moment later and wiped the message away.

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CodeOnTheWay, type WayState } from '../src/shell/code-on-the-way.ts';

const settle = (ms = 0): Promise<void> => new Promise((r) => setTimeout(r, ms));
const later = () => {
  let comes!: () => void;
  let fails!: () => void;
  const code = new Promise<void>((done, failed) => {
    comes = done;
    fails = () => failed(new Error('no chunk'));
  });
  return { code, comes, fails };
};

let told: WayState | null = null;
let way = new CodeOnTheWay((state) => (told = state), 5);

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  told = null;
  way = new CodeOnTheWay((state) => (told = state), 5);
});

describe('code on its way', () => {
  it('says nothing of a piece that comes at once, and that it loads of one that does not', async () => {
    const [quick, slow] = [later(), later()];
    way.follow(quick.code, true, () => undefined);
    quick.comes();
    await settle();
    expect(told).toBeNull();
    way.follow(slow.code, true, () => undefined);
    await settle(20);
    expect(told).toEqual({ failed: false, part: true });
    slow.comes();
    await settle();
    expect(told).toBeNull();
  });

  it('keeps a failure while another piece loads and comes, and asks again for what failed only', async () => {
    const [page, layer] = [later(), later()];
    const asked: string[] = [];
    way.follow(page.code, true, () => asked.push('page'));
    way.follow(layer.code, true, () => asked.push('layer'));
    page.fails();
    await settle(20);
    expect(told).toEqual({ failed: true, part: true });
    layer.comes();
    await settle();
    expect(told).toEqual({ failed: true, part: true });
    way.retry();
    expect([asked, told]).toEqual([['page'], null]);
  });

  it('drops the failure of a switch pressed again, and only that one', async () => {
    const [first, layer, second] = [later(), later(), later()];
    const [arrows, layers] = [() => undefined, () => undefined];
    way.follow(first.code, true, arrows);
    first.fails();
    await settle();
    expect(told).toEqual({ failed: true, part: true });
    // The switch once more, not the notice's button: its code comes now, and the page must not go on saying it did not.
    way.follow(second.code, true, arrows);
    expect(told).toBeNull();
    way.follow(layer.code, true, layers);
    layer.fails();
    second.comes();
    await settle(20);
    expect(told).toEqual({ failed: true, part: true });
    way.follow(later().code, true, layers);
    expect(told).toBeNull();
    way.forget();
  });

  it('says nothing of an address the visitor has left', async () => {
    const page = later();
    way.follow(page.code, false, () => undefined);
    way.forget();
    page.fails();
    await settle(20);
    expect(told).toBeNull();
  });
});
