import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { App } from '../App';

describe('HireLens Frontend', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('opens with the landing page, with a way in for candidates and for recruiters', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch');
    window.history.pushState({}, '', '/');
    render(<App />);
    expect(await screen.findByRole('heading', { level: 1, name: /Find the Right Opportunity/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Find a job' })).toHaveAttribute('href', '/register?role=candidate');
    expect(screen.getByRole('link', { name: 'Hire someone' })).toHaveAttribute('href', '/register?role=company');
    fireEvent.click(screen.getByRole('button', { name: /Terraform/ }));
    expect(screen.getByText(/It is never guessed/)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled(); // Visitors need no API to read it.
  });

  it('renders HireLens navigation and jobs discovery', async () => {
    window.history.pushState({}, '', '/jobs');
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
