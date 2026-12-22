/**
 * The whole product in a browser: real uploads, email links, hiring steps and moderation.
 * The API must send files to http://127.0.0.1:15099 and email to port 15025 (see playwright.config.ts).
 */
import mongoose from 'mongoose';
import { test, expect, type Page } from '@playwright/test';
import makePdf from '../../../scripts/demo/pdf.js';
import startStorage from '../../live/storage.js';
import startMail from '../../live/mail.js';
import { apiCall, TEST_PASSWORD, uniqueEmail } from '../helpers/api';
import { fromAccountMenu } from '../helpers/workspace';

const SEED_URI = process.env.E2E_SEED_MONGO_URI || '';
test.skip(!/^mongodb:\/\/(127\.0\.0\.1|localhost):\d+\/\w+_live_test$/.test(SEED_URI), 'needs E2E_SEED_MONGO_URI');

const pdf = makePdf('Maya Iyer\nEXPERIENCE\nBackend Engineer, Orbit\nMar 2021 - Present\n- Built Python services on PostgreSQL\nSKILLS\nPython, PostgreSQL');
const resume = { name: 'maya.pdf', mimeType: 'application/pdf', buffer: pdf };
let storage: Awaited<ReturnType<typeof startStorage>>;
let mail: Awaited<ReturnType<typeof startMail>>;
let db: mongoose.Connection;

test.beforeAll(async () => {
  storage = await startStorage({ port: 15099 });
  mail = await startMail({ port: 15025 });
  db = await mongoose.createConnection(SEED_URI).asPromise();
});
test.afterAll(async () => {
  await db.close();
  await mail.close();
  await storage.close();
});

async function register(page: Page, role: 'candidate' | 'company', name: string) {
  const email = uniqueEmail(role);
  await page.goto('/register');
  await page.getByLabel('Full Name').fill(name);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password (min 8 chars)').fill(TEST_PASSWORD);
  await page.getByLabel('Account Role').selectOption(role);
  await page.getByRole('button', { name: 'Create Account' }).click();
  await expect(page).toHaveURL(/dashboard/);
  return email;
}
async function signIn(page: Page, email: string, password = TEST_PASSWORD) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign In' }).click();
  await expect(page).not.toHaveURL(/login/);
}
/** The path of the link in the newest email to this person. */
const linkFor = async (email: string, page: string) => {
  const text = await mail.next(new RegExp(`To: ${email}[\\s\\S]*/${page}#token=[0-9a-f]{64}`));
  return new RegExp(`/${page}#token=[0-9a-f]{64}`).exec(text)![0];
};

test('from a draft job to an interview, a withdrawal and a deleted account', async ({ browser }) => {
  test.setTimeout(150_000);
  const errors: string[] = [];
  const open = async () => {
    const page = await (await browser.newContext({ timezoneId: 'Asia/Kolkata' })).newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    return page;
  };
  const rec = await open();
  const me = await open();
  const title = `Python Engineer ${Date.now()}`;

  await test.step('recruiter writes a draft, edits it and publishes it', async () => {
    await register(rec, 'company', 'Rohan Recruiter');
    await rec.getByRole('link', { name: 'Company', exact: true }).click();
    await rec.getByLabel('Company Name').fill('Orbit Pay');
    await rec.getByLabel('Description (min 20 chars)').fill('Payments for small shops all over the country.');
    await rec.getByLabel('Website').fill('orbit.example');
    await rec.getByRole('button', { name: 'Create Company' }).click();
    await expect(rec.getByText('Company profile saved.')).toBeVisible();

    await rec.getByRole('link', { name: 'Manage Jobs' }).click();
    await rec.getByRole('link', { name: 'New job' }).click();
    await rec.getByLabel('Job title').fill(title);
    await rec.getByLabel('Description (min 50 chars)').fill('Own payment services from design to production with a small team.');
    await rec.getByLabel('Requirements (one per line)').fill('Python\nPostgreSQL\nTerraform');
    const day = new Date(Date.now() + 10 * 864e5).toISOString().slice(0, 10);
    await rec.getByLabel('Last day to apply').fill(day);
    await rec.getByLabel('City').fill('Pune');
    await rec.getByLabel('Salary from').fill('2000000');
    await rec.getByLabel('Salary to', { exact: true }).fill('1000000');
    await rec.getByRole('button', { name: 'Save as Draft' }).click();
    await expect(rec.getByRole('alert')).toContainText('minimum salary cannot be above');
    await rec.getByLabel('Salary to', { exact: true }).fill('3000000');
    await rec.getByRole('button', { name: 'Save as Draft' }).click();
    await expect(rec.getByText('Draft saved.')).toBeVisible();

    const saved = await db.collection('jobs').findOne({ title });
    expect(saved?.applicationDeadline.toISOString()).toBe(new Date(`${day}T23:59:59+05:30`).toISOString());

    const card = rec.getByRole('article', { name: title });
    await card.getByRole('link', { name: 'Edit' }).click();
    await expect(rec.getByLabel('Salary to', { exact: true })).toHaveValue('3000000');
    await rec.getByLabel('City').fill('Bengaluru');
    await rec.getByRole('button', { name: 'Save Changes' }).click();
    await expect(rec.getByRole('heading', { name: title })).toBeVisible();
    await expect(rec.getByText('Bengaluru, India')).toBeVisible();
    await rec.getByRole('link', { name: 'Manage Jobs' }).click();
    await card.getByRole('button', { name: 'Publish' }).click();
    await expect(card.getByText('active', { exact: true })).toBeVisible();
  });

  let email = '';
  await test.step('candidate confirms the address, fills in the profile and uploads a resume', async () => {
    email = await register(me, 'candidate', 'Maya Iyer');
    await expect(me.getByText('Please confirm your email address')).toBeVisible();
    await me.goto(await linkFor(email, 'verify-email'));
    await me.getByRole('button', { name: 'Confirm' }).click();
    await expect(me.getByText('Your email address is confirmed.')).toBeVisible();
    await expect(me.getByText('Please confirm your email address')).toHaveCount(0);
    expect(me.url()).not.toContain('token');

    await fromAccountMenu(me, 'Your profile');
    await me.getByLabel('LinkedIn URL').fill('linkedin.com/in/maya');
    await me.getByRole('button', { name: 'Add position' }).click();
    await me.getByLabel('Job title').fill('Backend Engineer');
    await me.getByLabel('Employer').fill('Orbit');
    await me.getByLabel('From', { exact: true }).fill('2021-03-01');
    await me.getByLabel('I work here now').check();
    await me.getByRole('button', { name: 'Save Profile' }).click();
    await expect(me.getByText('Profile updated successfully.')).toBeVisible();
    await me.reload();
    await expect(me.getByLabel('Employer')).toHaveValue('Orbit');
    await expect(me.getByLabel('LinkedIn URL')).toHaveValue('https://linkedin.com/in/maya');

    await me.getByRole('link', { name: 'Resumes' }).click();
    await me.getByLabel('PDF resume').setInputFiles(resume);
    await me.getByRole('button', { name: 'Upload PDF' }).click();
    await expect(me.getByText('Resume uploaded.')).toBeVisible();
    const [file] = await Promise.all([
      me.context().waitForEvent('request', (r) => r.url().includes('/download?')),
      me.getByRole('button', { name: 'Open' }).click(),
    ]);
    expect(Buffer.from(await (await fetch(file.url())).arrayBuffer()).equals(pdf)).toBe(true);
    await me.bringToFront();
    // Nothing is analyzed until the candidate asks for it.
    await me.getByRole('link', { name: 'Dashboard' }).click();
    await expect(me.getByText('Analyze your default resume to get recommendations.')).toBeVisible();
    await me.getByRole('link', { name: 'Go to Resumes' }).click();
    await me.getByRole('button', { name: 'Analyze with AI' }).click();
    await expect(me.getByTestId('skill-profile')).toContainText('Python', { timeout: 20_000 });
  });

  await test.step('candidate finds the job among the recommendations and applies', async () => {
    await me.getByRole('link', { name: 'Dashboard' }).click();
    const item = me.getByRole('listitem').filter({ hasText: title });
    await expect(item).toContainText('Found: Python, PostgreSQL');
    await expect(item).toContainText('Not found: Terraform');
    if (process.env.E2E_SHOTS) await me.screenshot({ path: `${process.env.E2E_SHOTS}/dashboard.png`, fullPage: true });
    await item.getByRole('link', { name: title, exact: true }).click();
    await expect(me).toHaveURL(/\/jobs\/[0-9a-f]{24}/);
    // The dashboard stays on screen until the job page has loaded.
    await expect(me.getByRole('heading', { level: 1, name: title })).toBeVisible();
    await expect(me.getByText('Bengaluru, India')).toBeVisible();
    await expect(me.getByText(/20,00,000|2,000,000/)).toBeVisible();
    await me.getByLabel('Select Saved Resume').selectOption({ index: 1 });
    await me.getByLabel('Cover Letter (optional)').fill('I would like to join.');
    await me.getByRole('button', { name: 'Submit Application' }).click();
    await expect(me.getByText('Application submitted successfully!')).toBeVisible();
  });

  await test.step('recruiter reviews, notes and schedules in local time', async () => {
    await rec.getByRole('link', { name: 'Applicants' }).click();
    const card = rec.getByRole('article', { name: /Maya Iyer/ });
    await card.getByRole('button', { name: 'Details and notes' }).click();
    await expect(card.getByText('I would like to join.')).toBeVisible();
    await card.getByLabel('New note').fill('Strong on databases');
    await card.getByRole('button', { name: 'Save Note' }).click();
    await expect(card.getByText('Strong on databases')).toBeVisible();
    await card.getByRole('button', { name: 'Mark shortlisted' }).click();
    await expect(card.getByRole('button', { name: 'Mark reviewed' })).toHaveCount(0);
    if (process.env.E2E_SHOTS) await rec.screenshot({ path: `${process.env.E2E_SHOTS}/applicant.png`, fullPage: true });
    await card.getByRole('link', { name: 'Schedule interview' }).click();

    const day = new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10);
    await expect(rec.getByLabel('Applicant')).toHaveValue(/[0-9a-f]{24}/);
    await rec.getByLabel(/Date and time/).fill(`${day}T10:30`);
    await rec.getByLabel(/Meeting link/).fill('https://meet.example/abc');
    await rec.getByRole('button', { name: 'Schedule Interview' }).click();
    await expect(rec.getByText('Interview scheduled.')).toBeVisible();
    const stored = await db.collection('interviews').findOne({}, { sort: { _id: -1 } });
    expect(stored?.scheduledAt.toISOString()).toBe(`${day}T05:00:00.000Z`);

    // Candidates have no page of interviews: the link is on the dashboard and in the application.
    const meeting = me.getByRole('link', { name: 'https://meet.example/abc' });
    await me.getByRole('link', { name: 'Dashboard' }).click();
    await expect(meeting).toBeVisible();
    await me.goto(`/candidate/applications/${stored?.application}`);
    await expect(me.getByRole('heading', { level: 1, name: title })).toBeVisible();
    await expect(meeting).toBeVisible();
    await me.goto('/candidate/interviews'); // Links in older messages.
    await expect(me).toHaveURL(/\/candidate\/applications$/);
  });

  await test.step('candidate withdraws, then the recruiter sees it', async () => {
    await me.getByRole('link', { name: 'Applications' }).click();
    await me.getByRole('button', { name: 'Withdraw' }).click();
    await me.getByRole('group').getByRole('button', { name: 'Withdraw' }).click();
    await expect(me.getByText('Application withdrawn.')).toBeVisible();
    await rec.reload();
    await expect(rec.getByText('The candidate withdrew the application.')).toBeVisible();
    await expect(rec.getByRole('link', { name: '2 unread notifications' })).toBeVisible();
  });

  await test.step('password reset by email, then account deletion', async () => {
    await fromAccountMenu(me, 'Sign out');
    await me.getByRole('link', { name: 'Forgot your password?' }).click();
    await expect(me).toHaveURL(/forgot-password/);
    await expect(me.getByRole('heading', { level: 1, name: 'Forgotten password' })).toBeVisible();
    await me.getByLabel('Email').fill(email);
    await me.getByRole('button', { name: 'Send link' }).click();
    await expect(me.getByText(/If that address has an account/)).toBeVisible();
    await me.goto(await linkFor(email, 'reset-password'));
    await me.getByLabel('New password (min 8 chars)').fill('another-password-1');
    await me.getByRole('button', { name: 'Save password' }).click();
    await me.getByRole('link', { name: 'Sign in' }).click();
    await signIn(me, email, 'another-password-1');

    await fromAccountMenu(me, 'Account settings');
    await me.getByLabel('Your password').fill('another-password-1');
    await me.getByRole('button', { name: 'Delete my account' }).click();
    await expect(me.getByText('Your account was deleted.')).toBeVisible();
    expect(await db.collection('users').countDocuments({ email })).toBe(0);
    expect(storage.files.size).toBe(0);
  });
  expect(errors).toEqual([]);
});

test('an administrator verifies a company and takes a job offline', async ({ browser }) => {
  const admin = await (await browser.newContext()).newPage();
  const rec = await (await browser.newContext()).newPage();
  const adminEmail = await register(admin, 'candidate', 'Ada Admin');
  await db.collection('users').updateOne({ email: adminEmail }, { $set: { role: 'admin' } });
  await fromAccountMenu(admin, 'Sign out');
  await signIn(admin, adminEmail);

  await register(rec, 'company', 'Second Recruiter');
  const token = await rec.evaluate(() => localStorage.getItem('hirelens_token') as string);
  const name = `Company ${Date.now()}`;
  await apiCall('/companies', { method: 'POST', body: JSON.stringify({ name, description: 'A company used by browser tests.', industry: 'Technology' }) }, token);
  const posted = await apiCall('/jobs', {
    method: 'POST',
    body: JSON.stringify({
      title: `Job of ${name}`, description: 'Own payment services from design to production with a small team.', requirements: ['Python'],
      jobType: 'full-time', experienceLevel: 'mid', applicationDeadline: new Date(Date.now() + 864e6).toISOString(),
    }),
  }, token);
  expect(posted.status).toBe(201);

  await admin.getByRole('link', { name: 'Verifications' }).click();
  await admin.getByLabel('Search company name').fill(name);
  const company = admin.getByRole('article', { name });
  await company.getByRole('button', { name: 'Reject' }).click();
  await company.getByLabel('Reason, shown to the company').fill('Please add your website');
  await company.getByRole('button', { name: 'Reject' }).click();
  await expect(company).toHaveCount(0);
  await rec.goto('/recruiter/company');
  await expect(rec.getByText(/Please add your website/)).toBeVisible();
  await rec.getByLabel('Website').fill('https://company.example');
  await rec.getByRole('button', { name: 'Update Company' }).click();
  await expect(rec.getByText('Company profile saved.')).toBeVisible();
  await admin.reload();
  await admin.getByLabel('Search company name').fill(name);
  await company.getByRole('button', { name: 'Approve' }).click();
  await expect(company).toHaveCount(0);

  await admin.getByRole('link', { name: 'Moderation' }).click();
  await admin.getByLabel('Search job title').fill(name);
  const job = admin.getByRole('article', { name: `Job of ${name}` });
  await job.getByRole('button', { name: 'Pause' }).click();
  await job.getByLabel('Reason, shown to the company').fill('Salary looks wrong');
  await job.getByRole('button', { name: 'Pause' }).click();
  await expect(job.getByText(/Salary looks wrong/)).toBeVisible();
  await rec.goto('/recruiter/jobs');
  await expect(rec.getByText(/Taken offline by an administrator: Salary looks wrong/)).toBeVisible();
  await expect(rec.getByRole('button', { name: 'Activate' })).toHaveCount(0);

  await admin.getByRole('link', { name: 'Users' }).click();
  await admin.getByLabel('Search name or email').fill(adminEmail);
  await expect(admin.getByText('You', { exact: true })).toBeVisible();
});
