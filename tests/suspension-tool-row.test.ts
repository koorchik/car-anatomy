// The suspension scenes on the shared regions (src/ui/suspensions/scene-regions.ts, the plan of one layout, ToolRow and
// Dash): a scene's switches go into the shell's ToolRow after «Розібрати», so the row reads View → Speed → Take apart →
// the scene's own; no scene draws an explode slider of its own; every scene keeps the four speeds, the ones it lacks
// inactive with its own reason; every dash is one of the shared heights, with the action column first; the scenes'
// lines of state become status cards.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { STILL_REASON, timeButtons } from '../src/shell/time.ts';
import { toolRowHtml } from '../src/shell/tool-row.ts';
import { dashHtml, dashPlaceHtml, panelHtml, toolsHtml } from '../src/ui/suspensions/markup.ts';
import { chunkOf, loadScene, SCENE_CHUNKS } from '../src/ui/suspensions/scene-chunks.ts';
import { SCENE_DASHES, sceneMarkup, type SceneMarkup } from '../src/ui/suspensions/scene-parts.ts';
import { statusContent, statusSources } from '../src/ui/suspensions/scene-status.ts';
import { sceneDashHeight, sceneExplodes, sceneHasTools, sceneTime } from '../src/ui/suspensions/scene-regions.ts';
import { SCENES } from '../src/ui/suspensions/scenes.ts';
import { DASH_HEIGHTS, PHONE_DASH_HEIGHT } from '../src/ui/widgets/dash-size.ts';

const MARKUP: ReadonlyMap<string, SceneMarkup> = new Map(await Promise.all(SCENE_CHUNKS.map(async (id) => [id, sceneMarkup(id, await loadScene(id))] as const)));

/** The row as the page has it: the section's switches in the shell's box for them (ctx.tools.add). */
const pageRow = (scene: (typeof SCENES)[number]): string =>
  toolRowHtml({ solid: 'Підвіска', time: timeButtons(sceneTime(scene), 'real') }).replace('<div class="tool-section" id="tool-section"></div>', `<div class="tool-section" id="tool-section">${toolsHtml(-80, 80)}</div>`);

describe('the travel scene in the ToolRow', () => {
  const html = pageRow('travel');
  const at = (needle: string): number => {
    const i = html.indexOf(needle);
    expect(i, needle).toBeGreaterThan(-1);
    return i;
  };

  it('reads View → Speed → Take apart → wheel travel → forces → lasers', () => {
    const order = ['id="view"', 'id="speed"', 'id="explode"', 'id="susp-travel"', 'id="susp-forces"', 'id="susp-laser"'].map(at);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it('has the shell’s explode slider only, none of its own', () => {
    expect(html.match(/type="range" id="[a-z-]*explode/g)).toEqual(['type="range" id="explode']);
    expect(toolsHtml(-80, 80)).not.toContain('explode');
  });

  it('offers «Розібрати» where the model comes apart and switches where the scene has them', () => {
    expect(SCENES.filter(sceneExplodes)).toEqual(['travel']);
    expect(SCENES.filter((s) => !sceneHasTools(s))).toEqual(['lap']);
  });
});

describe('the time of every suspension scene', () => {
  it('keeps the four speeds, the ones it lacks inactive with the scene’s own reason', () => {
    for (const scene of SCENES) {
      const buttons = timeButtons(sceneTime(scene), 'real');
      expect(buttons.map((b) => b.mode)).toEqual(['slow', 'readable', 'real', 'slowdown']);
      expect(buttons.find((b) => b.mode === 'real')!.reason, scene).toBeUndefined();
      for (const b of buttons.filter((x) => x.reason !== undefined)) {
        expect(b.reason, `${scene} ${b.mode}`).not.toBe(STILL_REASON());
        expect(b.reason, `${scene} ${b.mode}`).not.toBe('На цій сторінці цього режиму немає');
      }
    }
    expect(sceneTime('bump').modes).toEqual(['real', 'slowdown']);
    expect(sceneTime('travel').modes).toEqual(['real']);
  });
});

describe('the dash of every suspension scene', () => {
  it('takes one of the shared heights, and the phone’s one height', () => {
    for (const scene of SCENES) {
      expect(DASH_HEIGHTS).toContain(sceneDashHeight(scene, false));
      expect(sceneDashHeight(scene, true)).toBe(PHONE_DASH_HEIGHT);
    }
  });
});

describe('the scenes that come with code of their own', () => {
  const page = toolsHtml(-80, 80) + panelHtml();

  it('are every scene but the obstacle', () => {
    for (const beam of [false, true]) for (const scene of SCENES) expect(chunkOf(scene, beam) === null, scene).toBe(scene === 'bump');
    expect(chunkOf('travel', true)).not.toBe(chunkOf('travel', false));
  });

  it('have one place in the page for each part they bring, and no place stands empty', () => {
    const kept = [...page.matchAll(/data-susp-place="([a-z]+-[a-z]+)"/g)].map((m) => m[1]!);
    const brought = [...MARKUP].flatMap(([id, m]) => (['tools', 'settings', 'about'] as const).filter((part) => m[part] !== undefined).map((part) => `${id}-${part}`));
    expect(kept.sort()).toEqual(brought.sort());
  });

  it('fill the footer the section made for them', () => {
    for (const dash of SCENE_DASHES) {
      const html = MARKUP.get(dash.chunk)!.dashes[dash.id]!;
      expect(html.trim().startsWith(dashPlaceHtml(dash).replace('</footer>', '')), dash.id).toBe(true);
      expect(html.match(/<footer/g), dash.id).toHaveLength(1);
    }
    expect([...MARKUP.values()].flatMap((m) => Object.keys(m.dashes)).sort()).toEqual(SCENE_DASHES.map((d) => d.id).sort());
  });

  // A page opened by its address has the code of one scene: the section reached for the others' sliders and stopped there.
  it('keep their controls to themselves: the section asks by name only for its own', () => {
    const section = readFileSync('src/ui/suspensions/section.ts', 'utf8');
    const asked = [...section.matchAll(/\$(?:<\w+>)?\('([\w-]+)'\)/g)].map((m) => m[1]!);
    const own = new Set([...(page + dashHtml()).matchAll(/\bid="([\w-]+)"/g)].map((m) => m[1]!));
    // Read where the scene's code has just come (build()) or been checked for (setRideMass()).
    const guarded = ['susp-ride-mass', 'susp-road-again', 'susp-active-again'];
    expect(asked.length).toBeGreaterThan(30);
    expect([...new Set(asked)].filter((id) => !own.has(id) && !guarded.includes(id))).toEqual([]);
  });
});

describe('the dash and the status cards of the suspension scenes', () => {
  const dashes = dashHtml() + [...MARKUP.values()].flatMap((m) => Object.values(m.dashes)).join('');

  it('puts the shared action column first in every dash that has an event', () => {
    for (const footer of dashes.split('</footer>').filter((f) => f.includes('<footer'))) {
      const action = footer.indexOf('<section class="dash-col action-col');
      if (action < 0) continue;
      expect(footer.indexOf('<section'), footer.slice(0, 120)).toBe(action);
    }
    for (const id of ['susp-go', 'susp-road-again', 'susp-active-again', 'susp-swerve', 'susp-pitch-brake', 'susp-lap-go', 'susp-handling-go', 'susp-solid-bind']) {
      expect(dashes, id).toMatch(new RegExp(`class="btn primary action-primary" type="button" id="${id}"`));
    }
  });

  it('reads each card from a hidden line the scene writes', () => {
    for (const scene of SCENES) {
      for (const source of statusSources(scene)) expect(dashes, `${scene} ${source.id}`).toMatch(new RegExp(`id="${source.id}"[^>]*hidden|hidden[^>]*id="${source.id}"|class="visually-hidden" id="${source.id}"`));
    }
    expect(statusContent({ card: 'event', id: 'x', tone: 'info' }, 'горб 50 мм')).toEqual({ text: 'горб 50 мм', tone: 'info' });
    expect(statusContent({ card: 'alarm', id: 'x', tone: 'warn' }, 'Удар у відбійник.')).toEqual({ title: 'Удар у відбійник.', tone: 'warn' });
  });
});
