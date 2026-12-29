import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Page, TestInfo } from '@playwright/test';
import { expect } from '../fixtures';
import { VIEWPORTS } from '../../frontend/preview-server/screens.mjs';

export const OUT = path.resolve(__dirname, '../.screens');

export interface Screen {
  id: string;
  title: string;
  as: string;
  to: string;
  scenarios?: string[];
}

export interface Shot {
  app: 'admin' | 'mobile';
  scenario: string;
  screen: string;
  title: string;
  viewport: string;
  viewportLabel: string;
  width: number;
  height: number;
  file: string;
  /** How many CSS pixels the page is wider than the viewport; 0 means no sideways scroll. */
  overflowX: number;
}

/** Scenarios to capture, from SCREENS_SCENARIOS, defaulting to the sample and empty data. */
export function scenarios(): string[] {
  return (process.env.SCREENS_SCENARIOS ?? 'sample,empty')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Review viewports, optionally narrowed with SCREENS_VIEWPORTS (comma-separated ids). */
export function viewports() {
  const only = process.env.SCREENS_VIEWPORTS?.split(',').map((s) => s.trim());
  return only ? VIEWPORTS.filter((v) => only.includes(v.id)) : VIEWPORTS;
}

export function appliesTo(screen: Screen, scenario: string) {
  return !screen.scenarios || screen.scenarios.includes(scenario);
}

/**
 * Resizes the open page through every review viewport, saving a screenshot of what is
 * above the fold and measuring sideways overflow at each size. Writes one manifest file
 * per screen, which gallery.ts turns into the review page.
 */
export async function captureViewports(
  page: Page,
  testInfo: TestInfo,
  meta: { app: Shot['app']; scenario: string; screen: Screen },
) {
  const dir = path.join(OUT, meta.app, meta.scenario);
  mkdirSync(dir, { recursive: true });
  const shots: Shot[] = [];

  for (const v of viewports()) {
    await page.setViewportSize({ width: v.width, height: v.height });
    // Let responsive layouts re-measure and any entrance motion finish
    await page.waitForTimeout(600);
    const file = `${meta.screen.id}--${v.id}.png`;
    await page.screenshot({ path: path.join(dir, file), animations: 'disabled' });
    const overflowX = await page.evaluate(() =>
      Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
    );
    shots.push({
      app: meta.app,
      scenario: meta.scenario,
      screen: meta.screen.id,
      title: meta.screen.title,
      viewport: v.id,
      viewportLabel: v.label,
      width: v.width,
      height: v.height,
      file: path.posix.join(meta.app, meta.scenario, file),
      overflowX,
    });
    // Reported at the end of the run rather than stopping the capture
    expect
      .soft(overflowX, `${meta.screen.title} scrolls sideways at ${v.label} (${v.width}px)`)
      .toBe(0);
  }

  writeFileSync(path.join(dir, `${meta.screen.id}.json`), JSON.stringify(shots, null, 2));
  testInfo.annotations.push({ type: 'shots', description: String(shots.length) });
}
