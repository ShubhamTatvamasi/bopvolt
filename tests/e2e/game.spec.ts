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
