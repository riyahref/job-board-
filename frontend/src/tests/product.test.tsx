import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { App } from '../App';
import { ConfirmButton, MaybeLink } from '../components/ui/Controls';
import { endOfDay, localDate, placeText, salaryText } from '../services/format';

type Answer = [number, unknown];
const user = (name: string) => ({ _id: name, name, email: `${name}@test.com`, role: 'candidate', isActive: true, isEmailVerified: true });
const ok = (data: unknown): Answer => [200, { success: true, data }];

function mockApi(
  answer: (path: string, init?: RequestInit) => Answer,
  wait: (path: string) => Promise<void> | undefined = () => undefined
) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const path = String(input).replace('/api/v1', '');
    await wait(path);
    const [status, body] = answer(path, init);
    return new Response(JSON.stringify(body), { status });
  });
}
const visit = (path: string) => {
  window.history.pushState(null, '', path);
  render(<App />);
};

beforeEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

const signOut = () => {
  fireEvent.click(screen.getByRole('button', { name: /^Your account/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
};

describe('sessions', () => {
  it('does not show one person\'s data to the next one on the same browser', async () => {
    let current = 'alice';
    let release = () => {};
    let held = Promise.resolve();
    mockApi((path) => {
      if (path === '/auth/login') return ok({ token: 't', user: user(current) });
      if (path === '/candidates/profile') return ok({ profile: user(current) });
      if (path.startsWith('/applications/my')) return ok({ applications: [] });
      return ok({ unreadCount: 0 });
    }, (path) => (path === '/candidates/profile' ? held : undefined));
    visit('/login');
    const signIn = async () => {
      fireEvent.change(await screen.findByLabelText('Email'), { target: { value: 'a@test.com' } });
      fireEvent.change(screen.getByLabelText(/^Password/), { target: { value: 'password123' } });
      fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));
    };
    await signIn();
    await screen.findByRole('heading', { name: 'Welcome back, alice' });
    signOut();
    await screen.findByText('Sign in to HireLens');

    current = 'bob';
    held = new Promise<void>((r) => { release = r; }); // Bob's own profile takes a while.
    await signIn();
    await waitFor(() => expect(screen.queryByText('Sign in to HireLens')).toBeNull());
    expect(screen.queryByRole('heading', { name: 'Welcome back, alice' })).toBeNull();
    release();
  });

  it('keeps people signed in when the server is briefly away', async () => {
    localStorage.setItem('hirelens_token', 't');
    mockApi(() => [503, { message: 'Please try again shortly.' }]);
    visit('/candidate/dashboard');
    expect(await screen.findByText('Please try again shortly.')).toBeInTheDocument();
    expect(localStorage.getItem('hirelens_token')).toBe('t');
  });

  it('says so when the server could not end the session', async () => {
    localStorage.setItem('hirelens_token', 't');
    mockApi((path) => {
      if (path === '/auth/logout') return [503, { message: 'no' }];
      if (path === '/auth/me') return ok({ user: user('alice') });
      return ok({ jobs: [], unreadCount: 3 });
    });
    visit('/settings'); // A page that redirects by itself when the session ends.
    expect(await screen.findByRole('link', { name: '3 unread notifications' })).toBeInTheDocument();
    signOut();
    expect(await screen.findByText(/could not end the session/)).toBeInTheDocument();
    expect(localStorage.getItem('hirelens_token')).toBeNull();
  });
});

describe('emailed links', () => {
  it('sends the token once and takes it out of the address bar', async () => {
    const token = 'a'.repeat(64);
    const fetchMock = mockApi(() => ok({ message: 'Your password was changed. Please sign in.' }));
    visit(`/reset-password#token=${token}`);
    fireEvent.change(await screen.findByLabelText(/New password/), { target: { value: 'new-password' } });
    expect(window.location.hash).toBe('');
    fireEvent.click(screen.getByRole('button', { name: 'Save password' }));
    expect(await screen.findByText('Your password was changed. Please sign in.')).toBeInTheDocument();
    const sent = fetchMock.mock.calls.find(([url]) => String(url).endsWith('/auth/reset-password'));
    expect(JSON.parse(sent![1]!.body as string)).toEqual({ token, password: 'new-password' });
  });

  it('shows what was wrong, not only that something was', async () => {
    mockApi(() => [400, { message: 'Validation failed', errors: [{ field: 'email', message: 'Please provide a valid email address' }] }]);
    visit('/forgot-password');
    fireEvent.change(await screen.findByLabelText('Email'), { target: { value: 'a@b' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send link' }));
    expect(await screen.findByText('Please provide a valid email address')).toBeInTheDocument();
  });
});

describe('applications without a resume file', () => {
  const application = (id: string, hasResume: boolean) => ({
    _id: id, status: 'pending', createdAt: '2026-06-30T00:00:00Z', hasResume,
    job: { _id: 'j', title: `Job ${id}` }, candidate: { _id: 'c', name: id, email: 'c@test.com' }, company: { _id: 'co', name: 'Acme' },
  });
  const signInAs = (role: string) => {
    localStorage.setItem('hirelens_token', 't');
    mockApi((path) => {
      if (path === '/auth/me') return ok({ user: { ...user('me'), role } });
      if (path.startsWith('/applications/')) return ok({ applications: [application('with', true), application('without', false)] });
      if (path.startsWith('/jobs/')) return ok({ jobs: [] });
      return ok({ unreadCount: 0 });
    });
  };

  it('tells the recruiter, and offers nothing to open or evaluate', async () => {
    signInAs('company');
    visit('/recruiter/applicants');
    const without = within(await screen.findByRole('article', { name: /without/ }));
    expect(without.getByText('No resume file attached')).toBeInTheDocument();
    expect(without.queryByRole('button', { name: 'View Authorized Resume' })).toBeNull();
    expect(without.queryByRole('button', { name: 'AI Compatibility' })).toBeNull();
    expect(screen.getAllByRole('button', { name: 'View Authorized Resume' })).toHaveLength(1);
  });

  it('tells the candidate', async () => {
    signInAs('candidate');
    visit('/candidate/applications');
    await screen.findByRole('article', { name: 'Job without' });
    expect(screen.getAllByText('No resume file attached')).toHaveLength(1);
  });
});

describe('small parts', () => {
  it('asks before a final action and passes the reason on', () => {
    const onConfirm = vi.fn();
    render(<ConfirmButton label="Reject" question="Reject?" reason="Reason" onConfirm={onConfirm} />);
    fireEvent.click(screen.getByRole('button', { name: 'Reject' }));
    expect(onConfirm).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Reason'), { target: { value: ' spam ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Reject' }));
    expect(onConfirm).toHaveBeenCalledWith('spam');
  });

  it('only turns web addresses into links', () => {
    render(<><MaybeLink text="https://meet.test/a" /><MaybeLink text="javascript:alert(1)" /></>);
    expect(screen.getAllByRole('link')).toHaveLength(1);
  });

  it('formats salary, place and dates', () => {
    expect(salaryText({ min: 0, max: 10, currency: 'USD' })).toMatch(/0.*10/);
    expect(salaryText({ currency: 'INR', isVisible: true })).toBe('');
    expect(placeText({ city: 'Pune', country: 'India', isRemote: true })).toBe('Remote or Pune, India');
    expect(placeText({ country: 'India' })).toBe('Location not given');
    expect(localDate(endOfDay('2027-03-04'))).toBe('2027-03-04');
  });
});
