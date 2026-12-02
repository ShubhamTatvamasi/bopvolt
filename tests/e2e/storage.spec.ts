import { expect, test } from '@playwright/test';

const waitForReady = async (page: import('@playwright/test').Page) => {
  await page.waitForFunction(() => {
    const button = [...document.querySelectorAll('button')].find((item) => item.textContent?.includes('Start run'));
    return button && !button.disabled;
  });
};

test('settings synchronize between open tabs', async ({ context }) => {
  const first = await context.newPage();
  const second = await context.newPage();
  await first.goto('./');
  await second.goto('./');
  await Promise.all([waitForReady(first), waitForReady(second)]);

  await first.getByRole('button', { name: 'Mute music' }).click();
  await expect(second.getByRole('button', { name: 'Enable music' })).toBeVisible();
  await second.getByRole('button', { name: 'Enable music' }).click();
  await expect(first.getByRole('button', { name: 'Mute music' })).toBeVisible();
});

test('blocked storage produces a durable session-only warning', async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('Storage is full', 'QuotaExceededError');
    };
  });
  await page.goto('./');
  await waitForReady(page);
  await page.getByRole('button', { name: 'Mute music' }).click();
  await expect(page.getByText('SESSION ONLY', { exact: true })).toBeVisible();
  await expect(page.getByText('Browser storage is unavailable. Progress will last for this session only.')).toBeVisible();
});
