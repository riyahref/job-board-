import { test, expect } from '@playwright/test';
import { TEST_PASSWORD, uniqueEmail } from '../helpers/api';
import { fromAccountMenu } from '../helpers/workspace';

test.describe('Candidate Browser E2E Workflow', () => {
  test('registers, updates profile, browses jobs, logs out, and checks console errors', async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    const email = uniqueEmail('cand_e2e');
    await page.goto('/register');
    await page.getByLabel('Full Name').fill('E2E Candidate');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password (min 8 chars)').fill(TEST_PASSWORD);
    await page.getByLabel('Account Role').selectOption('candidate');
    await page.getByRole('button', { name: 'Create Account' }).click();

    await expect(page).toHaveURL(/\/candidate\/dashboard/);
    await expect(page.getByText(/Welcome back, E2E Candidate/)).toBeVisible();

    await fromAccountMenu(page, 'Your profile');
    await expect(page).toHaveURL(/\/candidate\/profile/);
    await page.getByLabel('Headline').fill('Full-Stack Engineer');
    await page.getByLabel('Skills (comma separated)').fill('TypeScript, React, Node.js');
    await page.getByRole('button', { name: 'Save Profile' }).click();
    await expect(page.getByText('Profile updated successfully.')).toBeVisible();

    // Candidate cannot access recruiter or admin routes
    await page.goto('/admin/dashboard');
    await expect(page).toHaveURL(/\/unauthorized/);

    await page.goto('/jobs');
    await expect(page.getByText('Discover Opportunities')).toBeVisible();

    await fromAccountMenu(page, 'Sign out');
    await expect(page).toHaveURL(/\/login/);

    // Protected route redirects to login after logout
    await page.goto('/candidate/dashboard');
    await expect(page).toHaveURL(/\/login/);
    expect(consoleErrors).toEqual([]);
  });
});
