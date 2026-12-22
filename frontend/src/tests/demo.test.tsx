import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App } from '../App';

const answer = (data: unknown, status = 200) =>
  new Response(JSON.stringify({ success: status < 400, data, message: 'The demo is not set up yet.' }), { status, headers: { 'Content-Type': 'application/json' } });

beforeEach(() => {
  localStorage.clear();
  window.history.pushState({}, '', '/login');
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

it('offers no demo where it is switched off', async () => {
  vi.stubEnv('VITE_DEMO_MODE', '');
  render(<App />);
  await screen.findByText('Sign in to HireLens');
  expect(screen.queryByRole('button', { name: 'Try as candidate' })).not.toBeInTheDocument();
});

it('opens the demo workspace of the chosen role without a password', async () => {
  vi.stubEnv('VITE_DEMO_MODE', 'true');
  const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) =>
    String(url).endsWith('/auth/demo')
      ? answer({ token: 't', user: { _id: 'u', name: 'Rohan Kapoor', email: 'recruiter@demo.hirelens.invalid', role: 'company', isActive: true, isDemo: true } })
      : answer({}, 500)
  );
  render(<App />);
  fireEvent.click(await screen.findByRole('button', { name: 'Try as recruiter' }));
  expect(await screen.findByText(/shared demo with invented people/)).toBeInTheDocument();
  expect(window.location.pathname).toBe('/recruiter/dashboard');
  expect(fetchMock.mock.calls[0][1]?.body).toBe('{"role":"company"}');
});

it('says why the demo did not open and lets people try again', async () => {
  vi.stubEnv('VITE_DEMO_MODE', 'true');
  vi.spyOn(globalThis, 'fetch').mockImplementation(async () => answer(null, 503));
  render(<App />);
  fireEvent.click(await screen.findByRole('button', { name: 'Try as candidate' }));
  expect(await screen.findByText('The demo is not set up yet.')).toBeInTheDocument();
  await waitFor(() => expect(screen.getByRole('button', { name: 'Try as candidate' })).toBeEnabled());
});
