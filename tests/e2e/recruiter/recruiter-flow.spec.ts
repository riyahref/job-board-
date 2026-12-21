import { test, expect } from '@playwright/test';
import { TEST_PASSWORD, uniqueEmail } from '../helpers/api';

test.describe('Recruiter Browser E2E Workflow', () => {
  test('registers recruiter, creates company, posts and pauses job', async ({ page }) => {
    const email = uniqueEmail('rec_e2e');
    await page.goto('/register');
    await page.getByLabel('Full Name').fill('E2E Recruiter');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password (min 8 chars)').fill(TEST_PASSWORD);
    await page.getByLabel('Account Role').selectOption('company');
    await page.getByRole('button', { name: 'Create Account' }).click();

    await expect(page).toHaveURL(/\/recruiter\/dashboard/);

    await page.getByRole('link', { name: 'Company Profile' }).click();
    await expect(page).toHaveURL(/\/recruiter\/company/);
    await page.getByLabel('Company Name').fill('E2E Talent Corp');
    await page.getByLabel('Description (min 20 chars)').fill('Automated E2E verification company for HireLens.');
    await page.getByRole('button', { name: 'Create Company' }).click();
    await expect(page.getByText('Company profile saved.')).toBeVisible();

    await page.getByRole('link', { name: 'Manage Jobs' }).click();
    await expect(page).toHaveURL(/\/recruiter\/jobs/);
    await page.getByRole('link', { name: 'New job' }).click();
    await page.getByLabel('Job title').fill('Platform Engineer');
    await page.getByLabel('Description (min 50 chars)').fill(
      'Build scalable Node.js, Python FastAPI, Redis, and MongoDB services for HireLens.'
    );
    await page.getByLabel('Requirements (one per line)').fill('Node.js\nPython\nRedis');
    const futureDate = new Date(Date.now() + 14 * 86400_000).toISOString().slice(0, 10);
    await page.locator('input[type="date"]').fill(futureDate);
    await page.getByRole('button', { name: 'Publish Job' }).click();
    await expect(page.getByText('Job created.')).toBeVisible();
    await expect(page.getByText('Platform Engineer')).toBeVisible();
    await page.getByRole('button', { name: 'Pause' }).click();
    await expect(page.locator('.badge', { hasText: /^paused$/i })).toBeVisible();
  });
});
