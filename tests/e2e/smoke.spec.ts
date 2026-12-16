/**
 * TC-E2E: stage 0 "done when" — the build runs in a browser and shows the hex grid drawn from a map
 * data file (plan/Stage0_Programmer.txt), at the fixed 1280 × 720 canvas (design/ui-rules.md §1, §5).
 * Updated for the release (#59): the game opens on the Main menu or, with `?seed=`, the Level intro,
 * and the map screen draws locations, labels and far tiles over the terrain (design/screens/map.md).
 */
import { expect, test, type Page } from '@playwright/test';
import { execSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';

const repo = new URL('../..', import.meta.url);
const json = <T>(path: string): T => JSON.parse(readFileSync(new URL(path, repo), 'utf8')) as T;

const tokens = json<{
  color: { bg: { base: string }; land: Record<string, { ground: string; hazard: string }> };
  size: { hex: { radius: number } };
  opacity: Record<string, number>;
}>('design/tokens.json');
// The build draws the first level of data/levels/levels.json (map 1 since #43), as src/main.tsx does.
const firstLevel = json<string[]>('data/levels/levels.json')[0];
const level = json<{ land: string; terrain: string[] }>(`data/levels/${firstLevel}.json`);
const R = tokens.size.hex.radius;
const H = Math.sqrt(3) * R;
const GRID = { x: 150, y: 89 };
/** Where the build is served: the local `vite preview` by default, or E2E_BASE_URL (e.g. GitHub Pages). */
const BASE = process.env.E2E_BASE_URL ?? 'http://localhost:4173/';
const OUT = process.env.E2E_OUT ?? 'tests/results/latest';
const SHOTS = fileURLToPath(new URL(`${OUT}/screenshots`, repo));

const centreOnPage = (col: number, row: number) => ({
  x: GRID.x + R + col * 1.5 * R,
  y: GRID.y + H / 2 + row * H + (col % 2 === 1 ? H / 2 : 0),
});

function pixel(png: PNG, x: number, y: number): string {
  const i = (Math.round(y) * png.width + Math.round(x)) * 4;
  const hex = (v: number | undefined) => (v ?? 0).toString(16).padStart(2, '0').toUpperCase();
  return `#${hex(png.data[i])}${hex(png.data[i + 1])}${hex(png.data[i + 2])}`;
}

async function open(page: Page, query = '?seed=123') {
  const errors: string[] = [];
  const foreign: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('request', (r) => {
    if (!r.url().startsWith(BASE) && !r.url().startsWith('data:')) foreign.push(r.url());
  });
  await page.goto(query);
  await toMap(page);
  return { errors, foreign };
}

/**
 * Since #67 the game opens on the Main menu, and a `?seed=` link opens straight into the run, on
 * the Level intro (src/main.tsx). Clicks through whichever of them shows, to the map of level 1.
 */
async function toMap(page: Page) {
  const first = page.locator('#MainMenu, #LevelIntro, #HexGrid').first();
  await first.waitFor();
  if ((await first.getAttribute('id')) === 'MainMenu') await page.locator('#NewRunButton').click();
  if (await page.locator('#LevelIntro').isVisible()) await page.locator('#BeginLevelButton').click();
  await page.locator('#HexGrid').waitFor();
  await page.evaluate(() => document.fonts.ready);
}

/** The player's start tile and the distance rule of the map screen (map.md → Visibility). */
const start = json<{ start: [number, number] | { col: number; row: number } }>(`data/levels/${firstLevel}.json`).start;
const startHex = Array.isArray(start) ? { col: start[0], row: start[1] } : start;
const toCube = ({ col, row }: { col: number; row: number }) => {
  const x = col;
  const z = row - (col - (col & 1)) / 2;
  return { x, z, y: -x - z };
};
const steps = (a: { col: number; row: number }, b: { col: number; row: number }) => {
  const p = toCube(a);
  const q = toCube(b);
  return Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y), Math.abs(p.z - q.z));
};

test.describe('TC-E2E-01 the build opens', () => {
  test('TC-E2E-01a page loads with no errors and no requests to other sites (no font CDN)', async ({ page }) => {
    const { errors, foreign } = await open(page);
    expect(errors).toEqual([]);
    expect(foreign).toEqual([]);
    await expect(page).toHaveTitle('Hexbound');
    await page.screenshot({ path: `${SHOTS}/e2e-01-map-1280x720.png` });
  });

  test('TC-E2E-01b Inter and Cinzel are served from assets/fonts', async ({ page }) => {
    const fontRequests: string[] = [];
    page.on('request', (r) => {
      if (r.resourceType() === 'font') fontRequests.push(r.url());
    });
    await open(page);
    await page.evaluate(async () => {
      await document.fonts.load('700 20px Cinzel');
      await document.fonts.load('400 16px Inter');
    });
    const loaded = await page.evaluate(() => [document.fonts.check('700 20px Cinzel'), document.fonts.check('16px Inter')]);
    expect(loaded).toEqual([true, true]);
    expect(fontRequests.length).toBeGreaterThan(0);
    for (const url of fontRequests) {
      expect(url.startsWith(BASE)).toBe(true);
      expect(url).toMatch(/\.woff2$/);
    }
  });
});

test.describe('TC-E2E-02 canvas and grid placement (ui-rules.md §1, §5)', () => {
  test('TC-E2E-02a GameCanvas is exactly 1280 × 720 at a 1280 × 720 window', async ({ page }) => {
    await open(page);
    expect(await page.locator('#GameCanvas').boundingBox()).toEqual({ x: 0, y: 0, width: 1280, height: 720 });
  });

  test('TC-E2E-02b HexGrid sits at x 150, y 89, 644 × 597.56 (layout.json)', async ({ page }) => {
    await open(page);
    const box = await page.locator('#HexGrid').boundingBox();
    expect(box?.x).toBeCloseTo(150, 0);
    expect(box?.y).toBeCloseTo(89, 0);
    expect(box?.width).toBeCloseTo(644, 0);
    expect(box?.height).toBeCloseTo(597.56, 0);
  });

  test('TC-E2E-02c draws 63 tiles, flat-top, odd columns pushed down', async ({ page }) => {
    await open(page);
    const tiles = page.locator('#HexGrid polygon.hex-tile');
    await expect(tiles).toHaveCount(63);
    const boxes = await tiles.evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).map((b) => ({ w: b.width, h: b.height })));
    for (const b of boxes) {
      expect(b.w).toBeCloseTo(2 * R, 0); // flat-top: wider than tall
      expect(b.h).toBeCloseTo(H, 0);
    }
  });
});

test.describe('TC-E2E-03 terrain drawn from the map file and tokens', () => {
  const colours = tokens.color.land[level.land];
  if (!colours) throw new Error(`no colours for land ${level.land}`);
  const want = (char: string) => (char === '.' ? colours.ground : colours.hazard);
  const tiles = level.terrain.flatMap((line, row) => [...line].map((char, col) => ({ col, row, char })));

  test('TC-E2E-03a every tile is filled with the land colour of its terrain; tiles over 2 steps away are dimmed (map.md → Visibility)', async ({ page }) => {
    await open(page);
    const drawn = await page
      .locator('#HexGrid g.hex')
      .evaluateAll((els) => els.map((g) => ({ hex: g.getAttribute('data-hex'), opacity: g.getAttribute('opacity'), fill: g.querySelector('polygon.hex-tile')?.getAttribute('fill') })));
    const wrong: string[] = [];
    for (const { col, row, char } of tiles) {
      const tile = drawn.find((d) => d.hex === `${col},${row}`);
      const far = steps(startHex, { col, row }) > 2;
      if (tile?.fill?.toUpperCase() !== want(char)) wrong.push(`${col},${row}: fill ${tile?.fill} ≠ ${want(char)}`);
      if (Number(tile?.opacity) !== (far ? tokens.opacity['far-tile'] : 1)) wrong.push(`${col},${row}: opacity ${tile?.opacity}, far ${far}`);
    }
    expect(wrong).toEqual([]);
  });

  test('TC-E2E-03b pixel check: an empty tile next to the player shows its land colour exactly', async ({ page }) => {
    await open(page);
    const png = PNG.sync.read(await page.screenshot());
    // Tiles 1 step from the start with no location, label or token on them: nothing drawn over the centre.
    const empty = await page.locator('#HexGrid g.hex').evaluateAll((els) =>
      els.filter((g) => g.children.length === 1).map((g) => g.getAttribute('data-hex') ?? ''),
    );
    const near = tiles.filter((t) => steps(startHex, t) === 1 && empty.includes(`${t.col},${t.row}`));
    expect(near.length).toBeGreaterThan(0);
    for (const t of near) {
      const { x, y } = centreOnPage(t.col, t.row);
      expect(pixel(png, x, y), `${t.col},${t.row}`).toBe(want(t.char));
    }
  });

  test('TC-E2E-03c hazard tiles carry a word marker on a dark pill too (colour is never the only signal, ui-rules.md §8, map.md → Tile label)', async ({ page }) => {
    await open(page);
    const hazards = level.terrain.join('').replace(/\./g, '').length;
    const markers = page.locator('#TileLabels .tile-label', { hasText: /^slow$/ });
    await expect(markers).toHaveCount(hazards);
    const bg = await markers.first().evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(bg).not.toBe('rgba(0, 0, 0, 0)');
  });

  test('TC-E2E-03d space in MapArea outside the grid is bg.base', async ({ page }) => {
    await open(page);
    const png = PNG.sync.read(await page.screenshot());
    for (const [x, y] of [[40, 400], [880, 400], [880, 650]] as const) expect(pixel(png, x, y), `${x},${y}`).toBe(tokens.color.bg.base);
  });
});

test.describe('TC-E2E-04 build and seed are shown (Stage0_Tester.txt §4)', () => {
  test('TC-E2E-04a BuildInfo shows the commit of this build and the seed from the URL', async ({ page }) => {
    await open(page, '?seed=483921');
    const commit = (process.env.E2E_COMMIT ?? execSync('git rev-parse HEAD', { cwd: repo, encoding: 'utf8' })).trim().slice(0, 7);
    await expect(page.locator('#BuildInfo')).toHaveText(`build ${commit} · seed 483921`);
    const box = await page.locator('#BuildInfo').boundingBox();
    expect((box?.x ?? 999) < 640 && (box?.y ?? 0) > 360).toBe(true); // bottom-left corner
    await page.locator('#BuildInfo').screenshot({ path: `${SHOTS}/e2e-04-build-info.png` });
  });

  test('TC-E2E-04b without ?seed a new seed 0–999999 is chosen and shown', async ({ page }) => {
    await open(page, './');
    const text = (await page.locator('#BuildInfo').textContent()) ?? '';
    const seed = Number(/seed (\d+)$/.exec(text)?.[1]);
    expect(seed).toBeGreaterThanOrEqual(0);
    expect(seed).toBeLessThan(1_000_000);
  });

  test('TC-E2E-04c a seed that is not a number falls back to a new seed instead of breaking', async ({ page }) => {
    const { errors } = await open(page, '?seed=abc');
    expect(errors).toEqual([]);
    await expect(page.locator('#BuildInfo')).toHaveText(/seed \d+$/);
  });

  test('TC-E2E-04d the same seed renders the same screen twice', async ({ page }) => {
    await open(page, '?seed=42');
    const first = await page.locator('#app').innerHTML();
    await page.reload();
    await toMap(page);
    expect(await page.locator('#app').innerHTML()).toBe(first);
  });
});

test.describe('TC-E2E-05 scaling to the window (ui-rules.md §1)', () => {
  const cases = [
    { w: 960, h: 540, scale: 0.75, note: 'smallest supported window' },
    { w: 1920, h: 1080, scale: 1.5, note: 'full HD' },
    { w: 1280, h: 1000, scale: 1, note: 'tall window: bars top and bottom' },
    { w: 1600, h: 720, scale: 1, note: 'wide window: bars left and right' },
    { w: 1366, h: 768, scale: Math.min(1366 / 1280, 768 / 720), note: 'common laptop, not exactly 16:9' },
  ];
  for (const c of cases) {
    test(`TC-E2E-05 ${c.w} × ${c.h} (${c.note}) scales by ${c.scale.toFixed(3)}, keeps 16:9 and centres the canvas`, async ({ page }) => {
      await page.setViewportSize({ width: c.w, height: c.h });
      await open(page);
      const box = await page.locator('#GameCanvas').boundingBox();
      expect(box?.width).toBeCloseTo(1280 * c.scale, 0);
      expect(box?.height).toBeCloseTo(720 * c.scale, 0);
      expect((box?.x ?? 0) + (box?.width ?? 0) / 2).toBeCloseTo(c.w / 2, 0);
      expect((box?.y ?? 0) + (box?.height ?? 0) / 2).toBeCloseTo(c.h / 2, 0);
      const png = PNG.sync.read(await page.screenshot());
      // Leftover space (letterbox bars) is bg.base. An exactly 16:9 window has none: the canvas,
      // and the TopBar since #68, reach the corner.
      const barX = (c.w - 1280 * c.scale) / 2;
      const barY = (c.h - 720 * c.scale) / 2;
      if (barX >= 2) expect(pixel(png, 1, c.h / 2), 'left bar').toBe(tokens.color.bg.base);
      if (barY >= 2) expect(pixel(png, c.w / 2, 1), 'top bar').toBe(tokens.color.bg.base);
      await page.screenshot({ path: `${SHOTS}/e2e-05-${c.w}x${c.h}.png` });
    });
  }

  test('TC-E2E-05f resizing the window after load rescales the canvas', async ({ page }) => {
    await open(page);
    await page.setViewportSize({ width: 960, height: 540 });
    await expect.poll(async () => (await page.locator('#GameCanvas').boundingBox())?.width).toBeCloseTo(960, 0);
  });
});

/** WindowTooSmall (design/screens.md → System screens, since #15; built by PR #38). */
test.describe('TC-E2E-07 WindowTooSmall below 960 × 540', () => {
  const message = 'Hexbound needs a desktop browser window of at least 960 × 540.';

  for (const [w, h] of [
    [959, 540],
    [960, 539],
    [800, 600],
  ] as const) {
    test(`TC-E2E-07a ${w} × ${h} shows the message instead of the canvas`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await page.goto('?seed=1');
      await expect(page.locator('#WindowTooSmall')).toHaveText(message);
      await expect(page.locator('#GameCanvas')).toBeHidden();
      if (w === 959) await page.screenshot({ path: `${SHOTS}/e2e-07-window-too-small.png` });
    });
  }

  test('TC-E2E-07b exactly 960 × 540 (boundary) still shows the game', async ({ page }) => {
    await page.setViewportSize({ width: 960, height: 540 });
    await open(page);
    await expect(page.locator('#WindowTooSmall')).toHaveCount(0);
    await expect(page.locator('#GameCanvas')).toBeVisible();
  });

  test('TC-E2E-07c growing the window back brings the same game back', async ({ page }) => {
    await open(page, '?seed=5');
    await page.setViewportSize({ width: 800, height: 450 });
    await expect(page.locator('#WindowTooSmall')).toBeVisible();
    await page.setViewportSize({ width: 1280, height: 720 });
    await expect(page.locator('#WindowTooSmall')).toHaveCount(0);
    await expect(page.locator('#HexGrid')).toBeVisible();
    await expect(page.locator('#BuildInfo')).toHaveText(/seed 5$/);
  });
});

/** The first screens since #67 and #69: Main menu without a seed, the Level intro with one (src/main.tsx). */
test.describe('TC-E2E-08 first screens', () => {
  const map = json<{ name: string; startFood: number; boss: { enemy: string } }>(`data/levels/${firstLevel}.json`);
  const text = json<Record<string, string>>('data/text.json');

  test('TC-E2E-08a without ?seed the game opens on the Main menu; New run leads to the Level intro', async ({ page }) => {
    await page.goto('./');
    await expect(page.locator('#MainMenu')).toBeVisible();
    await expect(page.locator('#NewRunButton')).toHaveText(text['menu.newRun'] ?? '');
    await expect(page.locator('#HexGrid')).toHaveCount(0);
    await page.screenshot({ path: `${SHOTS}/e2e-08-main-menu.png` });
    await page.locator('#NewRunButton').click();
    await expect(page.locator('#LevelIntro')).toBeVisible();
  });

  test('TC-E2E-08b a ?seed= link opens the Level intro of level 1: its name, food at the start and boss from the map file', async ({ page }) => {
    await page.goto('?seed=123');
    const intro = page.locator('#LevelIntro');
    await expect(intro).toBeVisible();
    await expect(intro).toContainText(map.name);
    await expect(intro).toContainText(String(map.startFood));
    const boss = readdirSync(new URL('data/enemies/', repo))
      .flatMap((f) => json<{ id: string; name: string }[] | { enemies: { id: string; name: string }[] }>(`data/enemies/${f}`))
      .flatMap((e) => ('enemies' in e ? e.enemies : [e]))
      .find((e) => e.id === map.boss.enemy);
    expect(boss).toBeDefined();
    await expect(intro).toContainText(boss?.name ?? '');
    await page.screenshot({ path: `${SHOTS}/e2e-08-level-intro.png` });
    await page.locator('#BeginLevelButton').click();
    await expect(page.locator('#HexGrid')).toBeVisible();
  });

  test('TC-E2E-08c the map screen shows the top bar, the side panel and the player on the start tile', async ({ page }) => {
    await open(page);
    for (const id of ['TopBar', 'HealthChip', 'FoodChip', 'GoldChip', 'LivesChip', 'SidePanel', 'BossPanel', 'RouteSummary', 'TileDetails', 'Legend', 'PlayerToken'])
      await expect(page.locator(`#${id}`), id).toBeVisible();
    await expect(page.locator('#FoodChip')).toContainText(String(map.startFood));
    await expect(page.locator('#GoButton')).toBeDisabled();
    await expect(page.locator('#ClearRouteButton')).toBeDisabled();
  });
});
