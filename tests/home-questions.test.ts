// The questions of the home page (src/home/home-questions.ts) against what the sections can show: the page cannot import
// their lists (they bring data, text and Three.js), so the list is held to them here. A new demonstration of the gearbox
// pages, or a new scene of the drivetrains, the suspensions or the brakes, fails a test until it has its question.

import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BRAKE_SCENES, scenesOfPage } from '../src/data/brakes.ts';
import { DRIVE_SCENES, scenesOf as driveScenesOf, type DriveLayoutId } from '../src/data/drive-layouts.ts';
import { engineById } from '../src/data/engines.ts';
import { suspensionPage } from '../src/data/suspensions.ts';
import { QUESTIONS, questionGroups, type Question } from '../src/home/home-questions.ts';
import { homeHtml } from '../src/home/home.ts';
import { pageShown } from '../src/shell/registry.ts';
import { parseRoute, QUERY_KEYS, type SectionId } from '../src/shell/routes.ts';
import { SCENE_MODULES } from '../src/ui/brakes/scenes.ts';
import { routeForces, routeLayers } from '../src/ui/engines/routes.ts';
import { demoAddress, GEARBOX_DEMOS, type GearboxDemoPage } from '../src/ui/gearboxes/demo-card.ts';
import { pageScenesOf, SCENES, scenesOf } from '../src/ui/suspensions/scenes.ts';

const ALL = Object.entries(QUESTIONS).flatMap(([section, questions]) => questions.map((q) => ({ section: section as SectionId, q, route: parseRoute(q.href) })));
const inSection = (section: keyof typeof QUESTIONS): { scene: string; page: string; q: Question }[] =>
  ALL.filter((e) => e.section === section && e.route.query.s !== undefined).map((e) => ({ scene: e.route.query.s!, page: e.route.path[0]!, q: e.q }));
const scenesAsked = (section: keyof typeof QUESTIONS, soon: boolean): string[] => [...new Set(inSection(section).filter((e) => !!e.q.soon === soon).map((e) => e.scene))].sort();

describe('the questions of the home page', () => {
  it('asks a question for every demonstration and lab of the gearbox pages, by its own address', () => {
    const addresses = (Object.entries(GEARBOX_DEMOS) as [GearboxDemoPage, readonly { id: string }[]][]).flatMap(([page, list]) => list.map((d) => demoAddress(page, d.id)));
    expect(QUESTIONS.gearboxes.map((q) => q.href).sort()).toEqual([...addresses].sort());
  });

  it('asks a question for every scene of the drivetrains a page shows, and keeps the others waiting', () => {
    expect(scenesAsked('drivetrains', false)).toEqual(DRIVE_SCENES.filter((s) => s.shown.length).map((s) => s.id).sort());
    // A scene that a page shows now is no longer `soon`: take the mark off its question.
    expect(scenesAsked('drivetrains', true)).toEqual(DRIVE_SCENES.filter((s) => !s.shown.length).map((s) => s.id).sort());
    for (const { scene, page, q } of inSection('drivetrains')) if (!q.soon) expect(driveScenesOf(page as DriveLayoutId), q.href).toContain(scene);
  });

  it('asks a question for every scene of the suspensions, on a page that has it', () => {
    expect(scenesAsked('suspensions', false)).toEqual([...SCENES].sort());
    for (const { scene, page, q } of inSection('suspensions')) expect(scenesOf(pageScenesOf(suspensionPage(page)!)), q.href).toContain(scene);
  });

  it('asks a question for every scene of the brakes, and keeps those still to come waiting', () => {
    const offered: string[] = SCENE_MODULES.map((m) => m.id);
    expect(scenesAsked('brakes', false)).toEqual([...offered].sort());
    // A scene with a module now is no longer `soon`: take the mark off its question.
    expect(scenesAsked('brakes', true)).toEqual(BRAKE_SCENES.map((s) => s.id as string).filter((id) => !offered.includes(id)).sort());
    for (const { scene, page, q } of inSection('brakes')) expect(scenesOfPage(page as Parameters<typeof scenesOfPage>[0]), q.href).toContain(scene);
  });

  it('opens the demonstrations of the drives by the ids their scenes offer', () => {
    const dir = join(import.meta.dirname, '..', 'src', 'ui', 'drivetrains', 'layout');
    const offering = readdirSync(dir).filter((file) => /demos\.offer\(\[[^\]]/.test(readFileSync(join(dir, file), 'utf8')));
    const asked = ALL.filter((e) => e.section === 'drivetrains' && e.route.query.demo).map((e) => e.route.query as { s: string; demo: string });
    expect(asked.map((a) => `${a.s}-scene.ts`).sort()).toEqual(offering.sort());
    for (const { s, demo } of asked) expect(readFileSync(join(dir, `${s}-scene.ts`), 'utf8'), s).toMatch(new RegExp(`(id: |DEMO = )'${demo}'`));
  });

  it('shows what the engines\' questions ask about: the inertia forces of the inline-four, the oil', () => {
    const engines = ALL.filter((e) => e.section === 'engines');
    for (const { route, q } of engines) if (route.page === 'catalogue') expect(engineById(route.path[0]!), q.href).toBeDefined();
    expect(engines.some((e) => e.route.path[0] === 'i4' && routeForces(e.route))).toBe(true);
    expect(engines.some((e) => routeLayers(e.route)?.includes('oil'))).toBe(true);
    // The arrows and the layers stay on from one engine to the next, so each of these says what is on, or that nothing is.
    for (const { route, q } of engines) if (route.page === 'catalogue') expect(routeLayers(route), q.href).not.toBeNull();
  });

  it('opens a page of its own section with every link, and asks each question once', () => {
    for (const { section, route, q } of ALL) {
      expect(route.section, q.href).toBe(section);
      if (section !== 'engines' && route.page === 'catalogue' && !q.soon) expect(pageShown(section, route.path[0]!), q.href).toBe(true);
      for (const key of Object.keys(route.query)) expect(QUERY_KEYS.find((k) => k.key === key)?.sections, `${q.href}: ${key}`).toContain(section);
      expect(q.ask(), q.href).toMatch(/^[А-ЯҐЄІЇ].+\?$/);
    }
    expect(new Set(ALL.map((e) => e.q.href)).size).toBe(ALL.length);
    expect(new Set(ALL.map((e) => e.q.ask())).size).toBe(ALL.length);
  });

  it('stands on the home page under the names of the sections, a few in sight and the rest one level deeper', () => {
    const html = homeHtml();
    const block = /<div class="home-questions">([\s\S]*?)<div class="home-tries">/.exec(html)![1]!;
    for (const group of questionGroups()) {
      const markup = block.split('<div class="question-group">').find((part) => part.startsWith(`<h3>${group.title}</h3>`))!;
      expect(markup, group.title).toBeDefined();
      for (const q of group.questions) expect(markup, q.href).toContain(`href="${q.href.replace(/&/g, '&amp;')}">${q.ask()}<`);
      const inSight = markup.split('<details>')[0]!.match(/<li>/g)!.length;
      expect(inSight, group.title).toBeLessThanOrEqual(4);
    }
    // A question that waits for its scene is not on the page.
    for (const { q } of ALL) if (q.soon) expect(html).not.toContain(q.ask());
  });
});
