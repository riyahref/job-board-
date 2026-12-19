import React from 'react';
import { Link, Outlet, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../providers/AuthProvider';
import { apiRequest } from '../../services/api/client';
import type { UserRole } from '../../types/api';

const LINKS: Record<UserRole, Array<[string, string]>> = {
  candidate: [
    ['/candidate/dashboard', 'Dashboard'],
    ['/candidate/profile', 'Profile'],
    ['/candidate/resumes', 'Resumes'],
    ['/candidate/career', 'Career Gaps'],
    ['/candidate/applications', 'Applications'],
    ['/interviews', 'Interviews'],
  ],
  company: [
    ['/recruiter/dashboard', 'Dashboard'],
    ['/recruiter/company', 'Company'],
    ['/recruiter/jobs', 'Manage Jobs'],
    ['/recruiter/applicants', 'Applicants'],
    ['/recruiter/talent', 'Find Talent'],
    ['/interviews', 'Interviews'],
  ],
  admin: [
    ['/admin/dashboard', 'Admin Overview'],
    ['/admin/verifications', 'Verifications'],
    ['/admin/users', 'Users'],
    ['/admin/jobs', 'Moderation'],
    ['/admin/audit', 'Audit Log'],
  ],
};

export const AppLayout: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const unreadQ = useQuery({
    queryKey: ['notifications', 'unread'],
    queryFn: () => apiRequest<{ unreadCount: number }>('/notifications?limit=1'),
    enabled: Boolean(user),
    refetchInterval: 60_000,
  });
  const unread = unreadQ.data?.data.unreadCount || 0;

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div>
      <header className="nav-bar">
        <div className="nav-inner">
          <Link to="/" style={{ fontWeight: 800, fontSize: '1.15rem', color: 'var(--primary)' }}>
            HireLens
          </Link>

          <nav className="nav-links" aria-label="Primary">
            <Link to="/jobs">Jobs</Link>
            {user && LINKS[user.role].map(([to, label]) => <Link key={to} to={to}>{label}</Link>)}

            {user ? (
              <>
                <Link to="/notifications">Notifications{unread > 0 && ` (${unread})`}</Link>
                <Link to="/settings">Settings</Link>
                <button type="button" className="btn btn-secondary" onClick={() => void handleLogout()}>
                  Logout
                </button>
              </>
            ) : (
              <>
                <Link to="/login">Login</Link>
                <Link to="/register" className="btn btn-primary">
                  Get Started
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="container">
        {user?.isEmailVerified === false && (
          <p className="card" style={{ marginTop: 0, borderColor: 'var(--warning)' }}>
            Please confirm your email address with the link we sent to {user.email}. <Link to="/settings">Send it again</Link>
          </p>
        )}
        <Outlet />
      </main>
    </div>
  );
};
