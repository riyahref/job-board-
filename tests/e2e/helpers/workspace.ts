import type { Page } from '@playwright/test';

/** Chooses something in the menu under the person's initials. */
export async function fromAccountMenu(page: Page, item: string) {
  await page.getByRole('button', { name: /^Your account/ }).click();
  await page.getByRole('link', { name: item, exact: true }).or(page.getByRole('button', { name: item, exact: true })).click();
}
