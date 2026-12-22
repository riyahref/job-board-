import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { App } from '../App';
import { ApiError, apiRequest, registerUnauthorizedHandler, setStoredToken } from '../services/api/client';
import { salaryText } from '../services/format';

const ok = (data: unknown, meta?: unknown) => [200, { success: true, data, meta }] as const;
const person = (name: string, role = 'candidate') => ({ _id: `id-${name}`, name, email: `${name}@test.com`, role, isActive: true, isEmailVerified: true });
const JOB_ID = 'a'.repeat(24);
const job = {
  _id: JOB_ID, title: 'Backend engineer', description: 'Own payment services.', requirements: ['Python'], skills: [], jobType: 'full-time',
  experienceLevel: 'mid', location: { city: 'Pune', country: 'India' }, status: 'active', totalApplications: 0,
  applicationDeadline: new Date(Date.now() + 864e5).toISOString(), company: { _id: 'c', name: 'Acme' },
};
const application = {
  _id: 'app1', status: 'shortlisted', createdAt: '2026-06-30T00:00:00Z', hasResume: false, job, company: { _id: 'c', name: 'Acme' },
  candidate: { _id: 'p', name: 'Asha', email: 'asha@test.com' }, statusHistory: [{ status: 'pending', changedAt: '2026-06-30T00:00:00Z' }],
};

let me = person('alice');
function mockApi(extra: Record<string, readonly [number, unknown]> = {}) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const path = String(input).replace('/api/v1', '');
    const key = Object.keys(extra).find((k) => path.startsWith(k));
    const [status, body] = key ? extra[key]
      : path === '/auth/me' ? ok({ user: me })
        : path.startsWith('/jobs?') ? ok({ jobs: [job] }, { total: 1, page: 1, limit: 10, totalPages: 1 })
          : path === `/jobs/${JOB_ID}` ? ok({ job })
            : path === '/candidates/profile' ? ok({ profile: me })
              : path.startsWith('/applications/my') ? ok({ applications: [] })
                : ok({});
    return new Response(JSON.stringify(body), { status });
  });
}
const visit = (path: string, user?: ReturnType<typeof person>) => {
  if (user) {
    me = user;
    localStorage.setItem('hirelens_token', 't');
  }
  window.history.pushState(null, '', path);
  render(<App />);
};

beforeEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('where each role goes', () => {
  it.each([
    ['candidate', '/candidate/resumes', '/candidate/resume'],
    ['candidate', '/settings', '/candidate/settings'],
    ['candidate', `/jobs/${JOB_ID}?x=1`, `/candidate/jobs/${JOB_ID}?x=1`],
    ['company', '/interviews?applicationId=1', '/recruiter/interviews?applicationId=1'],
    ['admin', '/admin/verifications', '/admin/companies'],
    ['admin', '/admin/audit', '/admin/audit-logs'],
    ['candidate', '/recruiter/jobs', '/unauthorized'],
    ['company', '/admin/users', '/unauthorized'],
  ])('%s opening %s lands on %s', async (role, from, to) => {
    mockApi();
    visit(from, person('x', role));
    await waitFor(() => expect(window.location.pathname + window.location.search).toBe(to));
  });

  it('returns people to the job they wanted after they sign in', async () => {
    mockApi({ '/auth/login': ok({ token: 't', user: person('alice') }) });
    visit(`/jobs/${JOB_ID}`);
    fireEvent.click(await screen.findByRole('link', { name: 'Sign in to apply' }));
    fireEvent.change(await screen.findByLabelText('Email'), { target: { value: 'a@test.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));
    expect(await screen.findByRole('button', { name: 'Submit Application' })).toBeInTheDocument();
    expect(window.location.pathname).toBe(`/candidate/jobs/${JOB_ID}`);
  });

  it('offers the role that a link asked for, and never administration', async () => {
    visit('/register?role=company');
    const role = await screen.findByLabelText('Account Role');
    expect(role).toHaveValue('company');
    expect(within(role).getAllByRole('option').map((o) => (o as HTMLOptionElement).value)).toEqual(['candidate', 'company']);
  });
});

describe('sessions across tabs', () => {
  it('follows a change of account made in another tab', async () => {
    mockApi();
    visit('/candidate/dashboard', person('alice'));
    await screen.findByRole('heading', { name: 'Welcome back, alice' });
    me = person('bob');
    act(() => {
      localStorage.setItem('hirelens_token', 't2');
      window.dispatchEvent(new StorageEvent('storage', { key: 'hirelens_token', oldValue: 't', newValue: 't2' }));
    });
    expect(screen.queryByRole('heading', { name: 'Welcome back, alice' })).toBeNull();
    expect(await screen.findByRole('heading', { name: 'Welcome back, bob' })).toBeInTheDocument();
  });

  it('does not end a new session because of a late answer to the old one', async () => {
    const onUnauthorized = vi.fn();
    registerUnauthorizedHandler(onUnauthorized);
    setStoredToken('old');
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
      setStoredToken('new');
      return new Response('{}', { status: 401 });
    });
    await expect(apiRequest('/x')).rejects.toBeInstanceOf(ApiError);
    expect(onUnauthorized).not.toHaveBeenCalled();
    await expect(apiRequest('/x')).rejects.toBeInstanceOf(ApiError);
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('explains a lost connection', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(apiRequest('/x')).rejects.toThrow(/could not be reached/);
  });
});

describe('saved jobs', () => {
  it('keeps them for this person only', async () => {
    mockApi();
    visit('/candidate/jobs', person('alice'));
    const save = await screen.findByRole('button', { name: 'Save Backend engineer' });
    fireEvent.click(save);
    expect(save).toHaveAttribute('aria-pressed', 'true');
    expect(JSON.parse(localStorage.getItem('hirelens_saved_jobs:id-alice')!)).toEqual([JOB_ID]);

    fireEvent.click(screen.getByRole('link', { name: 'Saved jobs' }));
    expect(await screen.findByText(/kept in this browser only/)).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Backend engineer' })).toBeInTheDocument();
  });

  it('shows another account nothing of it', async () => {
    localStorage.setItem('hirelens_saved_jobs:id-alice', JSON.stringify([JOB_ID]));
    mockApi();
    visit('/candidate/saved-jobs', person('bob'));
    expect(await screen.findByText('Nothing saved yet')).toBeInTheDocument();
  });
});

describe('application pages', () => {
  const routes = { '/applications/app1': ok({ application }), '/interviews': ok({ interviews: [] }) };

  it('show the candidate the status, and no resume control when nothing is attached', async () => {
    mockApi(routes);
    visit('/candidate/applications/app1', person('asha'));
    expect(await screen.findByText('The employer wants to take a closer look.')).toBeInTheDocument();
    expect(screen.getByText('No resume file attached')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Open resume' })).toBeNull();
    expect(screen.queryByText(/note/i)).toBeNull();
  });

  it('ask the recruiter before a final decision', async () => {
    const fetchMock = mockApi(routes);
    visit('/recruiter/applicants/app1', person('rec', 'company'));
    fireEvent.click(await screen.findByRole('button', { name: 'Mark rejected' }));
    expect(screen.getByRole('group', { name: /This is final/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Keep' }));
    expect(screen.queryByRole('group', { name: /This is final/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Mark rejected' })).toHaveFocus();
    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/status'))).toBe(false);
  });
});

it('does not show a salary that the employer hid', () => {
  expect(salaryText({ min: 10, max: 20, currency: 'INR', isVisible: false })).toBe('');
});
