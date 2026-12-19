/**
 * Browser check of the Phase 4 features. Resumes live in Cloudinary in normal use, so this
 * spec seeds one straight into a throwaway database and serves the PDF itself.
 * Skipped unless E2E_SEED_MONGO_URI is set to a local "*_live_test" database.
 */
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import mongoose from 'mongoose';
import { test, expect, type Page } from '@playwright/test';
import makePdf from '../../live/pdf.js';
import { apiCall, TEST_PASSWORD, uniqueEmail } from '../helpers/api';

const SEED_URI = process.env.E2E_SEED_MONGO_URI || '';
test.skip(!/^mongodb:\/\/(127\.0\.0\.1|localhost):\d+\/\w+_live_test$/.test(SEED_URI), 'needs E2E_SEED_MONGO_URI');

const RESUME = `Asha Rao
asha@example.com
EXPERIENCE
Senior Backend Engineer, Orbit Pay
Mar 2021 - Present
- Built FastAPI services on PostgreSQL
- Streamed order events through Kafka
SKILLS
Python, FastAPI, PostgreSQL, Kafka, Docker`;

let fileIsBroken = false;
let server: http.Server;
let db: mongoose.Connection;

test.beforeAll(async () => {
  server = http.createServer((_req, res) => res.end(fileIsBroken ? '%PDF-1.4 broken' : makePdf(RESUME)));
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  db = await mongoose.createConnection(SEED_URI).asPromise();
});
test.afterAll(async () => {
  await db.close();
  server.close();
});

async function register(role: string, name: string) {
  const email = uniqueEmail(role);
  const res = await apiCall('/auth/register', {
    method: 'POST', body: JSON.stringify({ name, email, password: TEST_PASSWORD, role }),
  });
  expect(res.status).toBe(201);
  return { email, token: res.body.data.token as string };
}
async function loginAs(page: Page, token: string, path: string) {
  await page.goto('/login');
  await page.evaluate((t) => localStorage.setItem('hirelens_token', t), token);
  await page.goto(path);
}

test('candidate and recruiter use the AI features end to end', async ({ browser }) => {
  const candidate = await register('candidate', 'Asha Rao');
  const recruiter = await register('company', 'Rec Owner');
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/cv`;
  const resumeId = new mongoose.Types.ObjectId();
  await db.collection('users').updateOne(
    { email: candidate.email },
    { $set: { resumes: [{ _id: resumeId, filename: 'asha.pdf', url, isDefault: true, uploadedAt: new Date() }] } }
  );
  await apiCall('/companies', {
    method: 'POST',
    body: JSON.stringify({ name: 'E2E Co', description: 'A company used by browser tests.', industry: 'Technology' }),
  }, recruiter.token);
  const title = `Backend ${Date.now()}`;
  const job = await apiCall('/jobs', {
    method: 'POST',
    body: JSON.stringify({
      title, description: 'Own payment services from design to production with a small team.',
      requirements: ['3+ years of experience', 'Python', 'PostgreSQL', 'Terraform'],
      jobType: 'full-time', experienceLevel: 'mid',
      applicationDeadline: new Date(Date.now() + 864e5 * 10).toISOString(),
    }),
  }, recruiter.token);
  const jobId = job.body.data.job._id;

  const errors: string[] = [];
  const open = async (viewport?: { width: number; height: number }) => {
    const page = await (await browser.newContext(viewport ? { viewport } : {})).newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    return page;
  };

  // Candidate: analysis updates by itself, then a score, then gaps.
  const me = await open();
  await loginAs(me, candidate.token, '/candidate/resumes');
  await me.getByRole('button', { name: 'Analyze with AI' }).click();
  await expect(me.getByText('Shown in your experience or projects')).toBeVisible({ timeout: 20_000 });
  await expect(me.getByTestId('skill-profile')).toContainText('FastAPI');
  if (process.env.E2E_SHOTS) await me.screenshot({ path: `${process.env.E2E_SHOTS}/resume.png`, fullPage: true });

  await me.goto(`/jobs/${jobId}`);
  await me.getByRole('button', { name: 'Evaluate Compatibility' }).click();
  await expect(me.getByTestId('match-breakdown')).toContainText('/100', { timeout: 20_000 });
  await expect(me.getByTestId('match-breakdown')).toContainText('Terraform');
  if (process.env.E2E_SHOTS) await me.screenshot({ path: `${process.env.E2E_SHOTS}/match.png`, fullPage: true });

  await me.getByRole('link', { name: 'See skill gaps' }).click();
  await expect(me.getByText('Suggested next steps')).toBeVisible();
  await expect(me.getByText(/The target requires Terraform/)).toBeVisible();
  if (process.env.E2E_SHOTS) await me.screenshot({ path: `${process.env.E2E_SHOTS}/gap.png`, fullPage: true });

  const applied = await apiCall(`/applications/job/${jobId}`, {
    method: 'POST', body: JSON.stringify({ resumeId: resumeId.toString() }),
  }, candidate.token);
  expect(applied.status).toBe(201);

  // Recruiter, on a phone-sized screen.
  const rec = await open({ width: 390, height: 844 });
  await loginAs(rec, recruiter.token, '/recruiter/applicants');
  await rec.getByRole('button', { name: 'AI Compatibility' }).click();
  await expect(rec.getByTestId('match-breakdown')).toContainText('/100', { timeout: 20_000 });

  await rec.goto('/recruiter/talent');
  await rec.getByLabel('Describe the skills you need').fill(
    'Find candidates who have built backend APIs using Python and have experience with distributed systems.'
  );
  await rec.getByRole('button', { name: 'Search' }).click();
  await expect(rec.getByRole('heading', { name: 'Asha Rao' })).toBeVisible();
  await expect(rec.getByText('asha@example.com')).toHaveCount(0);
  expect(await rec.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  if (process.env.E2E_SHOTS) await rec.screenshot({ path: `${process.env.E2E_SHOTS}/talent.png`, fullPage: true });

  // Public job search in plain words.
  const visitor = await open();
  await visitor.goto('/jobs');
  await visitor.getByRole('button', { name: 'Search in your own words' }).click();
  await visitor.getByLabel('Describe the job you want').fill('python work with postgres');
  await visitor.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(visitor.getByRole('link', { name: title })).toBeVisible();

  expect(errors).toEqual([]);
});

test('a failed analysis can be retried, and deleting the resume removes it', async ({ page }) => {
  const candidate = await register('candidate', 'Retry Person');
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/cv`;
  const resumeId = new mongoose.Types.ObjectId();
  await db.collection('users').updateOne(
    { email: candidate.email },
    { $set: { resumes: [{ _id: resumeId, filename: 'retry.pdf', url, isDefault: true, uploadedAt: new Date() }] } }
  );
  await loginAs(page, candidate.token, '/candidate/resumes');

  fileIsBroken = true;
  await page.getByRole('button', { name: 'Analyze with AI' }).click();
  await expect(page.getByRole('alert')).toContainText('could not be read', { timeout: 20_000 });
  fileIsBroken = false;
  await page.getByRole('button', { name: 'Analyze with AI' }).click();
  await expect(page.getByTestId('skill-profile')).toContainText('FastAPI', { timeout: 20_000 });

  const other = await register('candidate', 'Other Person');
  expect((await apiCall(`/ai/resumes/${resumeId}/analysis`, {}, other.token)).status).toBe(404);

  await page.getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('button', { name: 'Yes, delete' }).click();
  await expect(page.getByText('No resumes uploaded')).toBeVisible();
  await expect(page.getByTestId('skill-profile')).toHaveCount(0);
  expect(await db.collection('resumeanalyses').countDocuments({ resumeId })).toBe(0);
});

test('AI pages are limited by role, and deactivated accounts are signed out', async ({ page }) => {
  const candidate = await register('candidate', 'Role Person');
  await loginAs(page, candidate.token, '/recruiter/talent');
  await expect(page.getByRole('heading', { name: 'Find Talent' })).toHaveCount(0);
  await page.goto('/candidate/career');
  await expect(page.getByRole('heading', { name: 'Career Gap Analysis' })).toBeVisible();
  await page.getByLabel('Target role').selectOption('backend-developer');
  await expect(page.getByText('Upload a resume first.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Find Talent' })).toHaveCount(0);

  await db.collection('users').updateOne({ email: candidate.email }, { $set: { isActive: false } });
  expect((await apiCall('/ai/roles', {}, candidate.token)).status).toBe(401);
  await page.goto('/candidate/career');
  await expect(page.getByRole('heading', { name: 'Career Gap Analysis' })).toHaveCount(0);
});
