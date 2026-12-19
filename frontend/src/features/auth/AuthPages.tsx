import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../app/providers/AuthProvider';
import { ApiError } from '../../services/api/client';
import type { UserRole } from '../../types/api';

const roleHome = (role: UserRole) =>
  role === 'admin' ? '/admin/dashboard' : role === 'company' ? '/recruiter/dashboard' : '/candidate/dashboard';

export const LoginPage: React.FC = () => {
  const { login, farewell } = useAuth();
  const navigate = useNavigate();
  const state = useLocation().state as { from?: string } | null;
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await login(email.trim(), password);
      navigate(state?.from || roleHome(user.role), { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Login failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="card" style={{ maxWidth: 440, margin: '2rem auto' }}>
      <h1>Sign in to HireLens</h1>
      <p style={{ color: 'var(--text-muted)' }}>Intelligent Hiring. Better Career Decisions.</p>
      {farewell?.notice && <p role="status">{farewell.notice}</p>}
      {error && <p role="alert" style={{ color: 'var(--danger)' }}>{error}</p>}
      <form onSubmit={handleSubmit} style={{ display: 'grid', gap: '0.85rem' }}>
        <label>
          Email
          <input className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label>
          Password
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <input
              className="input"
              type={showPassword ? 'text' : 'password'}
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button type="button" className="btn btn-secondary" onClick={() => setShowPassword((s) => !s)}>
              {showPassword ? 'Hide' : 'Show'}
            </button>
          </div>
        </label>
        <button className="btn btn-primary" type="submit" disabled={submitting}>
          {submitting ? 'Signing in...' : 'Sign In'}
        </button>
      </form>
      <p style={{ marginTop: '1rem' }}>
        <Link to="/forgot-password">Forgot your password?</Link>
      </p>
      <p>
        New to HireLens? <Link to="/register">Create an account</Link>
      </p>
    </div>
  );
};

export const RegisterPage: React.FC = () => {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'candidate' | 'company'>('candidate');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await register(name.trim(), email.trim(), password, role);
      navigate(roleHome(user.role));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="card" style={{ maxWidth: 460, margin: '2rem auto' }}>
      <h1>Create HireLens Account</h1>
      {error && <p role="alert" style={{ color: 'var(--danger)' }}>{error}</p>}
      <form onSubmit={handleSubmit} style={{ display: 'grid', gap: '0.85rem' }}>
        <label>
          Full Name
          <input className="input" required minLength={2} maxLength={50} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label>
          Email
          <input className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label>
          Password (min 8 chars)
          <input className="input" type="password" autoComplete="new-password" required minLength={8} maxLength={72} value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        <label>
          Account Role
          <select className="select" value={role} onChange={(e) => setRole(e.target.value as 'candidate' | 'company')}>
            <option value="candidate">Candidate</option>
            <option value="company">Recruiter / Company</option>
          </select>
        </label>
        <button className="btn btn-primary" type="submit" disabled={submitting}>
          {submitting ? 'Creating account...' : 'Create Account'}
        </button>
      </form>
      <p style={{ marginTop: '1rem' }}>
        Already registered? <Link to="/login">Sign in</Link>
      </p>
    </div>
  );
};

export const UnauthorizedPage: React.FC = () => (
  <div className="card">
    <h1>Access Denied</h1>
    <p>You do not have permission to view this page.</p>
    <Link to="/jobs" className="btn btn-primary">Browse Jobs</Link>
  </div>
);

export const NotFoundPage: React.FC = () => (
  <div className="card">
    <h1>Page Not Found</h1>
    <p>The page you requested could not be found.</p>
    <Link to="/jobs" className="btn btn-primary">Back to Jobs</Link>
  </div>
);
