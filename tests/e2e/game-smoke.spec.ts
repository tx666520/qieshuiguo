import { expect, test, type Page } from '@playwright/test';

type CanvasStats = {
  saturatedPixels: number;
  brightPixels: number;
  nonBackgroundPixels: number;
};

async function canvasStats(page: Page): Promise<CanvasStats> {
  return page.locator('#gameCanvas').evaluate((canvas) => {
    const c = canvas as HTMLCanvasElement;
    const ctx = c.getContext('2d');
    if (!ctx) {
      return { saturatedPixels: 0, brightPixels: 0, nonBackgroundPixels: 0 };
    }

    const step = Math.max(4, Math.floor(c.width / 420) * 4);
    const x = Math.floor(c.width * 0.05);
    const y = Math.floor(c.height * 0.12);
    const width = Math.floor(c.width * 0.9);
    const height = Math.floor(c.height * 0.78);
    const data = ctx.getImageData(x, y, width, height).data;
    let saturatedPixels = 0;
    let brightPixels = 0;
    let nonBackgroundPixels = 0;

    for (let i = 0; i < data.length; i += step) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      if (max - min > 70 && max > 120) saturatedPixels += 1;
      if (r + g + b > 560) brightPixels += 1;
      if (Math.abs(r - 17) + Math.abs(g - 24) + Math.abs(b - 32) > 80) nonBackgroundPixels += 1;
    }

    return { saturatedPixels, brightPixels, nonBackgroundPixels };
  });
}

async function visibleSongDifficulties(page: Page): Promise<number[]> {
  return page.locator('.songMeta').evaluateAll((nodes) =>
    nodes
      .slice(0, 8)
      .map((node) => node.textContent?.match(/(\d+\.\d)/)?.[1])
      .filter((value): value is string => Boolean(value))
      .map(Number)
  );
}

test('hud and controls do not overlap on the target desktop viewport', async ({ page }) => {
  await page.goto('/');
  const topbar = await page.locator('.topbar').boundingBox();
  const controls = await page.locator('.controls').boundingBox();
  expect(topbar).not.toBeNull();
  expect(controls).not.toBeNull();

  const overlap =
    Math.max(0, Math.min(topbar!.x + topbar!.width, controls!.x + controls!.width) - Math.max(topbar!.x, controls!.x)) *
    Math.max(0, Math.min(topbar!.y + topbar!.height, controls!.y + controls!.height) - Math.max(topbar!.y, controls!.y));
  expect(overlap).toBe(0);
});

test('mouse mode shows clearly visible fruit before game over', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '鼠标/触屏模式' }).click();
  await expect(page.locator('#modeOverlay')).toHaveClass(/hidden/);
  await expect(page.locator('body')).toHaveAttribute('data-game-state', 'running');
  await expect
    .poll(async () => Number(await page.locator('body').getAttribute('data-fruit-count')), { timeout: 3_000, intervals: [100] })
    .toBeGreaterThan(0);

  await expect
    .poll(async () => (await canvasStats(page)).saturatedPixels, { timeout: 2_000, intervals: [100] })
    .toBeGreaterThan(260);
  await expect(page.locator('#currentLyric')).not.toHaveText('选择一首歌开始');

  await page.screenshot({ path: 'test-results/mouse-mode-visible-fruit.png', fullPage: true });
  await expect(page.locator('body')).not.toHaveAttribute('data-game-state', 'game-over');
});

test('level and difficulty selection affect the started game', async ({ page }) => {
  await page.goto('/');
  await page.locator('button[data-level="pack-knife-sharpening"]').click();
  await expect(page.locator('.songCard.active strong')).toHaveText('磨剪子戗菜刀');
  await expect(page.locator('#levelTitleValue')).toHaveText('2. 磨剪子戗菜刀');

  await page.locator('button[data-level="pack-mentyvamen-vocal"]').click();
  await expect(page.locator('.songCard.active strong')).toHaveText('Mentyvamenvocal');
  await page.locator('button[data-difficulty="hard"]').click();
  await expect(page.locator('.segmented button.active strong')).toHaveText('Hard');
  await expect(page.locator('.segmented button.active small')).toContainText(/\d\.\d/);
  await expect(page.locator('#levelTitleValue')).toHaveText('3. Mentyvamenvocal');
  await expect(page.locator('#difficultyValue')).toHaveText('Hard');
  await expect(page.locator('#goalValue')).toHaveText(String(Math.round(260 * 1.28)));
  await expect(page.locator('#livesValue')).toHaveText('4');

  await page.getByRole('button', { name: '鼠标/触屏模式' }).click();
  await expect(page.locator('#modeOverlay')).toHaveClass(/hidden/);
  await expect(page.locator('#currentLyric')).toHaveText('在最神圣的道路上');
  await expect(page.locator('#levelTitleValue')).toHaveText('3. Mentyvamenvocal');
  await expect(page.locator('#difficultyValue')).toHaveText('Hard');
});

test('difficulty tabs are ordered chill normal hard and songs sort by displayed difficulty', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.segmented button strong')).toHaveText(['Chill', 'Normal', 'Hard']);

  for (const difficulty of ['chill', 'normal', 'hard']) {
    await page.locator(`button[data-difficulty="${difficulty}"]`).click();
    const values = await visibleSongDifficulties(page);
    expect(values.length).toBeGreaterThan(1);
    expect(values).toEqual([...values].sort((a, b) => a - b));
  }
});

test('duo and endless play modes change the prepared level rules', async ({ page }) => {
  await page.goto('/');
  await page.locator('button[data-level="pack-mentyvamen-vocal"]').click();
  await page.locator('button[data-difficulty="hard"]').click();

  await page.locator('button[data-play-mode="duo"]').click();
  await expect(page.locator('.playModeTabs button.active strong')).toHaveText('双人合奏');
  await expect(page.locator('#goalValue')).toHaveText(String(Math.round(260 * 1.28 * 1.45)));
  await expect(page.locator('#livesValue')).toHaveText('5');

  await page.locator('button[data-play-mode="endless"]').click();
  await expect(page.locator('.playModeTabs button.active strong')).toHaveText('无尽电台');
  await expect(page.locator('#goalValue')).toHaveText('∞');
  await page.getByRole('button', { name: '鼠标/触屏模式' }).click();
  await expect(page.locator('#modeOverlay')).toHaveClass(/hidden/);
  await expect(page.locator('body')).toHaveAttribute('data-play-mode', 'endless');
  await expect(page.locator('#goalValue')).toHaveText('∞');
});

test('song menu button returns from gameplay to the vocal song list', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#musicThemeInput')).toHaveCount(0);
  await expect(page.locator('.songInfo small').first()).toContainText('演唱歌曲 + 歌词');
  await page.getByRole('button', { name: '鼠标/触屏模式' }).click();
  await expect(page.locator('#modeOverlay')).toHaveClass(/hidden/);
  await page.getByRole('button', { name: '选歌' }).click();
  await expect(page.locator('#modeOverlay')).not.toHaveClass(/hidden/);
  await expect(page.locator('.songCard')).toHaveCount(60);
});

test('bundled vocal level loads and starts as a playable song level', async ({ page }) => {
  await page.goto('/');
  const assetResponse = await page.request.get('/songs/mentyvamen-vocal.ogg');
  expect(assetResponse.ok()).toBe(true);
  expect(Number(assetResponse.headers()['content-length'] ?? 0)).toBeGreaterThan(500_000);

  await page.locator('button[data-level="pack-mentyvamen-vocal"]').click();
  await expect(page.locator('.songCard.active strong')).toHaveText('Mentyvamenvocal');
  await expect(page.locator('#levelTitleValue')).toHaveText('3. Mentyvamenvocal');
  await page.getByRole('button', { name: '鼠标/触屏模式' }).click();
  await expect(page.locator('#modeOverlay')).toHaveClass(/hidden/, { timeout: 10_000 });
  await expect(page.locator('#levelTitleValue')).toHaveText('3. Mentyvamenvocal');
  await expect(page.locator('#currentLyric')).toHaveText('在最神圣的道路上');
  await expect
    .poll(async () => Number(await page.locator('body').getAttribute('data-fruit-count')), { timeout: 4_000, intervals: [100] })
    .toBeGreaterThan(0);
});

test('camera mode waits for a visible hand instead of immediately ending the game', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '摄像头手势模式' }).click();
  await expect(page.locator('#modeOverlay')).toHaveClass(/hidden/, { timeout: 45_000 });
  await expect(page.locator('body')).toHaveAttribute('data-game-state', 'waiting-for-hand');
  const initialLives = await page.locator('#livesValue').textContent();

  await page.waitForTimeout(3_000);
  await expect(page.locator('body')).toHaveAttribute('data-game-state', 'waiting-for-hand');
  await expect(page.locator('#livesValue')).toHaveText(initialLives ?? '');

  const stats = await canvasStats(page);
  expect(stats.nonBackgroundPixels).toBeGreaterThan(5_000);
  await page.screenshot({ path: 'test-results/camera-mode-waiting-for-hand.png', fullPage: true });
});
