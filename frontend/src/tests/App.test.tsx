import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { App } from '../App';

describe('HireLens Frontend', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('renders HireLens navigation and jobs discovery by default', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          data: { jobs: [] },
          meta: { total: 0, page: 1, limit: 10, totalPages: 1 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    render(<App />);
    expect(screen.getByText('HireLens')).toBeInTheDocument();
    expect(await screen.findByText('Discover Opportunities')).toBeInTheDocument();
  });

  it('navigates to login page and toggles password visibility', async () => {
    window.history.pushState({}, '', '/login');
    render(<App />);
    expect(await screen.findByText('Sign in to HireLens')).toBeInTheDocument();
    const toggleBtn = screen.getByRole('button', { name: 'Show' });
    fireEvent.click(toggleBtn);
    expect(screen.getByRole('button', { name: 'Hide' })).toBeInTheDocument();
  });

  it('redirects unauthenticated user from protected candidate dashboard to login', async () => {
    window.history.pushState({}, '', '/candidate/dashboard');
    render(<App />);
    expect(await screen.findByText('Sign in to HireLens')).toBeInTheDocument();
  });
});
