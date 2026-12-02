import { expect, test } from '@playwright/test';

test('desktop menu, settings, gameplay, pause, and automatic retry', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('./');

  await expect(page).toHaveTitle(/Bopvolt/);
  await expect(page.getByRole('heading', { name: /BOP\s*VOLT/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Night Current/ })).toBeDisabled();

  await page.getByRole('button', { name: 'Open settings' }).click();
  await expect(page.getByRole('dialog', { name: 'Settings' })).toBeVisible();
  const reducedMotion = page.getByRole('switch', { name: /Reduced motion/ });
  await reducedMotion.click();
  await expect(reducedMotion).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('button', { name: 'Close settings', exact: true }).last().click();

  await page.getByRole('button', { name: 'How to play' }).click();
  await expect(page.getByRole('dialog', { name: 'How to play' })).toBeVisible();
  await page.getByRole('button', { name: 'Got it' }).click();

  await page.getByRole('button', { name: /Start run/ }).click();
  await expect(page.getByRole('main', { name: /First Light run/ })).toBeVisible();
  await page.keyboard.press('Space');
  await page.getByRole('button', { name: 'Pause game' }).click();
  await expect(page.getByRole('dialog', { name: 'Take a breath.' })).toBeVisible();
  await page.getByRole('button', { name: /Resume run/ }).click();
  await expect(page.getByText('ATTEMPT 2', { exact: false })).toBeVisible({ timeout: 8_000 });
  expect(errors).toEqual([]);
});

test('production page keeps assets under the project base path', async ({ page, request }) => {
  await page.goto('./');
  const icon = await page.locator('link[rel="icon"]').getAttribute('href');
  const manifest = await page.locator('link[rel="manifest"]').getAttribute('href');
  expect(icon).toBe('/bopvolt/icon.svg');
  expect(manifest).toBe('/bopvolt/manifest.webmanifest');
  expect((await request.get('/bopvolt/icon.svg')).ok()).toBe(true);
  expect((await request.get('/bopvolt/manifest.webmanifest')).ok()).toBe(true);
  expect((await request.get('/bopvolt/social-card.png')).ok()).toBe(true);
});

test.describe('phone-sized touch controls', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('portrait menu and gameplay fit the viewport', async ({ page }) => {
    await page.goto('./');
    const dimensions = await page.evaluate(() => ({ width: innerWidth, scrollWidth: document.documentElement.scrollWidth }));
    expect(dimensions.scrollWidth).toBe(dimensions.width);
    await page.getByRole('button', { name: /Start run/ }).tap();
    await expect(page.getByRole('button', { name: 'Pause game' })).toBeVisible();
    await page.locator('canvas').tap({ position: { x: 180, y: 420 } });
    await page.getByRole('button', { name: 'Pause game' }).tap();
    await expect(page.getByRole('dialog', { name: 'Take a breath.' })).toBeVisible();
    const pauseBox = await page.getByRole('button', { name: 'Pause game' }).boundingBox();
    expect(pauseBox?.width).toBeGreaterThanOrEqual(42);
    expect(pauseBox?.height).toBeGreaterThanOrEqual(42);
  });
});

test('settings and help contain forward and reverse Tab and restore focus', async ({ page }) => {
  await page.goto('./');

  const settingsTrigger = page.getByRole('button', { name: 'Open settings' });
  await settingsTrigger.click();
  const settings = page.getByRole('dialog', { name: 'Settings' });
  const closeSettings = settings.getByRole('button', { name: 'Close settings', exact: true });
  await expect(closeSettings).toBeFocused();
  await expect(page.locator('.menu-screen')).toHaveJSProperty('inert', true);
  await expect(page.locator('canvas')).toHaveJSProperty('inert', true);
  await expect(page.locator('.settings-layer > .modal-scrim')).toHaveAttribute('tabindex', '-1');
  await page.keyboard.press('Shift+Tab');
  await expect(settings.getByRole('button', { name: 'Reset', exact: true })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(closeSettings).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(settings).toHaveCount(0);
  await expect(settingsTrigger).toBeFocused();

  const helpTrigger = page.getByRole('button', { name: 'How to play' });
  await helpTrigger.click();
  const help = page.getByRole('dialog', { name: 'How to play' });
  const closeHelp = help.getByRole('button', { name: 'Close instructions', exact: true });
  await expect(closeHelp).toBeFocused();
  await expect(page.locator('.help-layer > .modal-scrim')).toHaveAttribute('tabindex', '-1');
  await page.keyboard.press('Shift+Tab');
  await expect(help.getByRole('button', { name: 'Got it' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(closeHelp).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(help).toHaveCount(0);
  await expect(helpTrigger).toBeFocused();
});

test('Pause game, Resume, then Space keeps gameplay playing instead of pausing', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: /Start run/ }).click();
  const pauseButton = page.getByRole('button', { name: 'Pause game' });
  await pauseButton.click();

  const pauseDialog = page.getByRole('dialog', { name: 'Take a breath.' });
  const resume = pauseDialog.getByRole('button', { name: /Resume run/ });
  await expect(resume).toBeFocused();
  await expect(page.locator('.hud')).toHaveJSProperty('inert', true);
  await expect(page.locator('canvas')).toHaveJSProperty('inert', true);
  await expect(page.locator('.game-ui')).toHaveJSProperty('inert', false);
  await page.keyboard.press('Shift+Tab');
  await expect(pauseDialog.getByRole('button', { name: 'Back to tracks' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(resume).toBeFocused();

  await resume.click();
  await expect(pauseDialog).toHaveCount(0);
  const canvas = page.locator('canvas');
  await expect(canvas).toBeFocused();
  await page.keyboard.press('Space');
  await expect(pauseDialog).toHaveCount(0);
  await expect(page.getByRole('main', { name: /First Light run/ })).toBeVisible();

  await pauseButton.click();
  await pauseDialog.getByRole('button', { name: 'Restart track' }).click();
  await expect(pauseDialog).toHaveCount(0);
  await expect(canvas).toBeFocused();
  await page.keyboard.press('Space');
  await expect(pauseDialog).toHaveCount(0);
});

for (const viewport of [{ width: 568, height: 320 }, { width: 667, height: 375 }, { width: 844, height: 390 }]) {
  test(`landscape controls fit at ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('./');
    const startButton = page.getByRole('button', { name: /Start run/ });
    await expect(startButton).toBeEnabled();
    await expect(page.getByRole('group', { name: 'Available tracks' })).toBeVisible();

    for (const locator of [page.locator('.track-panel'), startButton]) {
      const box = await locator.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.y).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(viewport.width);
      expect(box!.y + box!.height).toBeLessThanOrEqual(viewport.height);
    }

    const dimensions = await page.evaluate(() => ({ width: innerWidth, scrollWidth: document.documentElement.scrollWidth }));
    expect(dimensions.scrollWidth).toBe(dimensions.width);
    const logoFits = await page.locator('.hero h1').evaluate((element) => element.scrollWidth <= element.clientWidth + 1);
    expect(logoFits).toBe(true);
  });
}
