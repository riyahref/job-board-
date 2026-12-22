/**
 * Opens every page with real data and checks it at five widths: nothing wider than the screen, one page
 * title, one main area, and no errors in the console.
 * E2E_SHOTS=<folder> also saves pictures. E2E_AXE=<path of axe.min.js> also runs the axe accessibility rules.
 */
import mongoose from 'mongoose';
import { test, expect, type Page } from '@playwright/test';
import makePdf from '../../../scripts/demo/pdf.js';
import startStorage from '../../live/storage.js';
import { apiCall, TEST_PASSWORD, uniqueEmail } from '../helpers/api';

const SEED_URI = process.env.E2E_SEED_MONGO_URI || '';
test.skip(!/^mongodb:\/\/(127\.0\.0\.1|localhost):\d+\/\w+_live_test$/.test(SEED_URI), 'needs E2E_SEED_MONGO_URI');

const WIDTHS = [1440, 1024, 768, 390, 360];
const RESUME = `Asha Rao
EXPERIENCE
Senior Backend Engineer, Orbit Pay
Mar 2021 - Present
- Built FastAPI services on PostgreSQL that settle card payments
- Streamed order events through Kafka
PROJECTS
Parcel map
- Drew parcel routes with React and TypeScript
SKILLS
Python, FastAPI, PostgreSQL, Kafka, React, TypeScript, Docker, Redis`;

let storage: Awaited<ReturnType<typeof startStorage>>;
let db: mongoose.Connection;
const ids = { job: '', draft: '', application: '', resume: '' };
const tokens = { candidate: '', recruiter: '', admin: '' };

async function register(role: string, name: string) {
  const email = uniqueEmail(role);
  const res = await apiCall('/auth/register', { method: 'POST', body: JSON.stringify({ name, email, password: TEST_PASSWORD, role }) });
  expect(res.status).toBe(201);
  return { email, token: res.body.data.token as string, id: res.body.data.user._id as string };
}
async function post(path: string, body: object, token: string, method = 'POST') {
  const res = await apiCall(path, { method, body: JSON.stringify(body) }, token);
  expect(res.status, `${method} ${path}: ${JSON.stringify(res.body)}`).toBeLessThan(300);
  return res.body.data;
}

test.beforeAll(async () => {
  test.setTimeout(90_000);
  storage = await startStorage({ port: 15099 });
  db = await mongoose.createConnection(SEED_URI).asPromise();
  const candidate = await register('candidate', 'Asha Rao');
  const recruiter = await register('company', 'Rohan Mehta');
  const admin = await register('candidate', 'Ada Admin');
  await db.collection('users').updateOne({ email: admin.email }, { $set: { role: 'admin', isEmailVerified: true } });
  await db.collection('users').updateOne({ email: recruiter.email }, { $set: { isEmailVerified: true } });
  Object.assign(tokens, { candidate: candidate.token, recruiter: recruiter.token });
  // The role is part of the token, so the administrator signs in again.
  tokens.admin = (await post('/auth/login', { email: admin.email, password: TEST_PASSWORD }, '')).token;

  await post('/companies', { name: 'Orbit Pay', description: 'Payments for small shops all over the country.', industry: 'Finance', website: 'https://orbit.example', location: { city: 'Pune', country: 'India' } }, recruiter.token);
  const job = (title: string, status = 'active') => post('/jobs', {
    title, status, description: 'Own payment services from design to production with a small team. You choose the tools with the people who run them.',
    requirements: ['3+ years of experience', 'Python', 'PostgreSQL', 'Terraform', 'Nice to have: Kafka'], skills: ['python', 'postgresql'],
    jobType: 'full-time', experienceLevel: 'mid', location: { city: 'Pune', state: 'Maharashtra', country: 'India', isRemote: true },
    salary: { min: 1800000, max: 2600000, currency: 'INR', isVisible: true }, applicationDeadline: new Date(Date.now() + 20 * 864e5).toISOString(),
  }, recruiter.token);
  ids.job = (await job('Backend engineer')).job._id;
  const other = (await job('Senior platform and developer experience engineer')).job._id;
  await job('Payments engineer');
  ids.draft = (await job('Data engineer', 'draft')).job._id;

  const _id = new mongoose.Types.ObjectId();
  storage.files.set(`e2e/${_id}`, makePdf(RESUME));
  await db.collection('users').updateOne({ email: candidate.email }, {
    $set: { resumes: [{ _id, filename: 'asha-rao-backend.pdf', publicId: `e2e/${_id}`, url: 'https://permanent.example/x', isDefault: true, uploadedAt: new Date() }] },
  });
  ids.resume = _id.toString();
  await post('/candidates/profile', { headline: 'Backend engineer, payments', skills: ['Python', 'PostgreSQL'], location: { city: 'Pune', country: 'India' } }, candidate.token, 'PATCH');
  await post(`/ai/resumes/${_id}/process`, {}, candidate.token);

  ids.application = (await post(`/applications/job/${ids.job}`, { resumeId: ids.resume, coverLetter: 'I have settled card payments for four years and would like to do it with you.' }, candidate.token)).application._id;
  const second = (await post(`/applications/job/${other}`, { resumeId: ids.resume }, candidate.token)).application._id;
  await post(`/applications/${ids.application}/status`, { status: 'shortlisted' }, recruiter.token, 'PATCH');
  await post(`/applications/${ids.application}/notes`, { text: 'Strong on databases. Ask about infrastructure.' }, recruiter.token);
  await post(`/applications/${second}/status`, { status: 'reviewed' }, recruiter.token, 'PATCH');
  await post('/interviews', {
    applicationId: ids.application, scheduledAt: new Date(Date.now() + 2 * 864e5).toISOString(), timezone: 'Asia/Kolkata', type: 'video',
    locationOrLink: 'https://meet.example/a-rather-long-meeting-address-that-must-not-widen-the-page/0123456789',
  }, recruiter.token);
  await expect.poll(async () => (await apiCall(`/ai/resumes/${ids.resume}/analysis`, {}, candidate.token)).body?.data?.analysis?.processingStatus, { timeout: 20_000 }).toBe('COMPLETED');
  await expect.poll(async () => (await apiCall(`/ai/jobs/${ids.job}/analysis`, {}, candidate.token)).body?.data?.analysis?.analysisStatus, { timeout: 20_000 }).toBe('COMPLETED');
});
test.afterAll(async () => {
  await db.close();
  await storage.close();
});

async function check(page: Page, name: string, path: string) {
  await page.setViewportSize({ width: WIDTHS[0], height: 900 });
  await page.goto(path);
  await page.waitForLoadState('networkidle');
  await expect(page.locator('h1').first(), path).toBeVisible();
  expect(await page.locator('main').count(), `${path} has one main area`).toBe(1);
  expect(await page.locator('h1').count(), `${path} has one title`).toBe(1);
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: width < 700 ? 844 : 900 });
    const wide = await page.evaluate(() => {
      const limit = document.documentElement.clientWidth;
      if (document.documentElement.scrollWidth <= limit) return [];
      return [...document.querySelectorAll('main *, header *')].filter((el) => el.getBoundingClientRect().right > limit + 1).slice(0, 5).map((el) => el.outerHTML.slice(0, 140));
    });
    expect.soft(wide, `${path} at ${width}px`).toEqual([]);
    if (process.env.E2E_SHOTS && [1440, 768, 390].includes(width)) {
      await page.waitForTimeout(450); // The lens and the panels have stopped moving.
      await page.screenshot({ path: `${process.env.E2E_SHOTS}/${name}-${width}.png`, fullPage: true });
    }
    if (process.env.E2E_AXE && [1440, 390].includes(width)) {
      await page.evaluate(await import('node:fs').then((fs) => fs.readFileSync(process.env.E2E_AXE!, 'utf8')));
      const found = await page.evaluate(async () => {
        const axe = (window as unknown as { axe: { run: (o: object) => Promise<{ violations: Array<{ id: string; nodes: Array<{ html: string; failureSummary: string }> }> }> } }).axe;
        const { violations } = await axe.run({ runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] });
        return violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => `${n.html.slice(0, 160)} ${n.failureSummary.slice(0, 200)}`).join(' | ')}`);
      });
      expect.soft(found, `${path} at ${width}px`).toEqual([]);
    }
  }
}

const open = async (page: Page, token: string) => {
  const problems: string[] = [];
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) problems.push(`${page.url()}: ${m.text()}`); });
  page.on('pageerror', (e) => problems.push(`${page.url()}: ${e.message}`));
  if (token) await page.addInitScript((t) => localStorage.setItem('hirelens_token', t), token);
  return problems;
};

test('public pages', async ({ page }) => {
  test.setTimeout(120_000);
  const problems = await open(page, '');
  for (const [name, path] of [
    ['home', '/'], ['product', '/product'], ['about', '/about'], ['login', '/login'], ['register', '/register'], ['forgot', '/forgot-password'],
    ['reset', '/reset-password'], ['verify', '/verify-email'], ['public-jobs', '/jobs'], ['public-job', `/jobs/${ids.job}`], ['not-found', '/nothing-here'],
  ]) await check(page, name, path);
  expect(problems).toEqual([]);
});

test('candidate pages', async ({ page }) => {
  test.setTimeout(180_000);
  const problems = await open(page, tokens.candidate);
  for (const [name, path] of [
    ['c-dashboard', 'dashboard'], ['c-jobs', 'jobs'], ['c-job', `jobs/${ids.job}`], ['c-saved', 'saved-jobs'], ['c-resume', 'resume'], ['c-analysis', 'resume/analysis'],
    ['c-career', `career?jobId=${ids.job}`], ['c-applications', 'applications'], ['c-application', `applications/${ids.application}`], ['c-interviews', 'interviews'],
    ['c-notifications', 'notifications'], ['c-profile', 'profile'], ['c-settings', 'settings'], ['c-missing', 'nothing-here'],
  ]) await check(page, name, `/candidate/${path}`);
  expect(problems).toEqual([]);
});

test('recruiter pages', async ({ page }) => {
  test.setTimeout(180_000);
  const problems = await open(page, tokens.recruiter);
  for (const [name, path] of [
    ['r-dashboard', 'dashboard'], ['r-jobs', 'jobs'], ['r-new-job', 'jobs/new'], ['r-job', `jobs/${ids.job}`], ['r-edit-job', `jobs/${ids.draft}/edit`],
    ['r-applicants', 'applicants'], ['r-applicant', `applicants/${ids.application}`], ['r-talent', 'talent'], ['r-interviews', 'interviews'], ['r-company', 'company'],
    ['r-notifications', 'notifications'], ['r-settings', 'settings'],
  ]) await check(page, name, `/recruiter/${path}`);
  expect(problems).toEqual([]);
});

test('admin pages', async ({ page }) => {
  test.setTimeout(120_000);
  const problems = await open(page, tokens.admin);
  for (const name of ['dashboard', 'users', 'companies', 'jobs', 'interviews', 'audit-logs', 'notifications', 'settings']) await check(page, `a-${name}`, `/admin/${name}`);
  expect(problems).toEqual([]);
});

test('the phone menu opens, keeps the keyboard in the bar, and closes', async ({ page }) => {
  await open(page, tokens.candidate);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/candidate/dashboard');
  const opener = page.getByRole('button', { name: 'Navigation', exact: true });
  await opener.click();
  await expect(page.getByRole('link', { name: 'Find jobs' })).toBeVisible();
  for (let i = 0; i < 16; i += 1) await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement === document.body || Boolean(document.activeElement?.closest('.app-header')))).toBe(true);
  await page.getByRole('link', { name: 'Find jobs' }).focus();
  await page.keyboard.press('Escape');
  await expect(opener).toBeFocused();
  await expect(page.getByRole('link', { name: 'Find jobs' })).toBeHidden();
  await opener.click();
  await page.getByRole('link', { name: 'Find jobs' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Discover Opportunities' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Find jobs' })).toBeHidden();

  await page.getByRole('button', { name: 'Your account' }).click();
  await page.getByRole('link', { name: 'Account settings' }).click();
  await expect(page).toHaveURL(/\/candidate\/settings/);
  await expect(page.getByRole('link', { name: 'Account settings' })).toHaveCount(0);
});

test('the navigation is one row at the top on a wide screen, and shows where you are', async ({ page }) => {
  await open(page, tokens.candidate);
  for (const width of [1440, 1024]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/candidate/dashboard');
    const links = page.getByRole('navigation', { name: 'Candidate' }).getByRole('link');
    await expect(links).toHaveCount(7);
    const tops = await links.evaluateAll((all) => all.map((el) => Math.round(el.getBoundingClientRect().top)));
    expect(new Set(tops).size, `one row at ${width}px`).toBe(1);
    expect(tops[0]).toBeLessThan(76);
    await expect(page.getByRole('button', { name: 'Navigation', exact: true })).toBeHidden();
  }
  await page.getByRole('link', { name: 'Applications', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Applications', exact: true })).toHaveAttribute('aria-current', 'page');
});

test('the home page moves in, and is simply there for people who asked for less movement', async ({ page }) => {
  const hidden = () => page.evaluate(() => [...document.querySelectorAll('[data-reveal]')].filter((el) => getComputedStyle(el).opacity === '0').length);
  await open(page, '');
  await page.goto('/');
  await expect.poll(hidden).toBeGreaterThan(0);
  for (let i = 0; i < 14; i += 1) {
    await page.mouse.wheel(0, 700);
    await page.waitForTimeout(150);
  }
  await expect.poll(hidden).toBe(0);

  // The lens moves by itself until it is paused or used.
  await page.locator('.lens-demo').scrollIntoViewIfNeeded();
  const chosen = page.locator('.lens-options [aria-pressed="true"]');
  await expect(chosen).toContainText('PostgreSQL', { timeout: 15_000 });
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.waitForTimeout(4000);
  await expect(chosen).toContainText('PostgreSQL');

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  expect(await hidden()).toBe(0);
  await expect(page.getByRole('button', { name: 'Play' })).toBeVisible();
});
