import React, { useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { DemoEntry } from './DemoEntry';
import { useAuth } from '../../app/providers/AuthProvider';
import { BASE, roleHome } from '../../app/router/paths';
import { Message, PasswordField } from '../../components/ui/Controls';
import { Note, useTitle } from '../../components/ui/Page';
import { EmptyState } from '../../components/ui/StateViews';
import { ApiError } from '../../services/api/client';
import type { UserRole } from '../../types/api';

/** Where to go after signing in. The page someone else was on may belong to another role. */
const destination = (role: UserRole, from?: string) =>
  from && !Object.entries(BASE).some(([r, base]) => r !== role && from.startsWith(`${base}/`)) ? from : roleHome(role);

export const LoginPage: React.FC = () => {
  useTitle('Sign in');
  const { login, farewell } = useAuth();
  const navigate = useNavigate();
  const state = useLocation().state as { from?: string } | null;
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await login(email.trim(), password);
      navigate(destination(user.role, state?.from), { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Login failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="stack stack-loose">
      <h1>Sign in to HireLens</h1>
      {farewell?.notice && <Note role="status">{farewell.notice}</Note>}
      <Message value={error ? { ok: false, text: error } : null} />
      <form onSubmit={handleSubmit} className="stack">
        <label>
          Email
          <input className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <PasswordField label="Password" value={password} onChange={setPassword} />
        <button className="btn btn-primary" type="submit" disabled={submitting}>
          {submitting ? 'Signing in...' : 'Sign In'}
        </button>
      </form>
      <div className="stack stack-tight ui">
        <p><Link to="/forgot-password">Forgot your password?</Link></p>
        <p>New to HireLens? <Link to="/register">Create an account</Link></p>
      </div>
      <DemoEntry />
    </div>
  );
};

const ROLE_HINT = {
  candidate: 'Find jobs, see how your resume compares with them, and apply.',
  company: 'Post jobs, review applicants and schedule interviews.',
};

export const RegisterPage: React.FC = () => {
  useTitle('Create an account');
  const { register } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'candidate' | 'company'>(params.get('role') === 'company' ? 'company' : 'candidate');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await register(name.trim(), email.trim(), password, role);
      navigate(roleHome(user.role), { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="stack stack-loose">
      <h1>Create your account</h1>
      <Message value={error ? { ok: false, text: error } : null} />
      <form onSubmit={handleSubmit} className="stack">
        <div>
          <label>
            Account Role
            <select className="select" aria-describedby="role-hint" value={role} onChange={(e) => setRole(e.target.value as 'candidate' | 'company')}>
              <option value="candidate">Candidate</option>
              <option value="company">Recruiter / Company</option>
            </select>
          </label>
          <span className="hint" id="role-hint">{ROLE_HINT[role]}</span>
        </div>
        <label>
          Full Name
          <input className="input" autoComplete="name" required minLength={2} maxLength={50} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label>
          Email
          <input className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <PasswordField label="Password (min 8 chars)" isNew value={password} onChange={setPassword} />
        <button className="btn btn-primary" type="submit" disabled={submitting}>
          {submitting ? 'Creating account...' : 'Create Account'}
        </button>
      </form>
      <p className="ui">Already registered? <Link to="/login">Sign in</Link></p>
    </div>
  );
};

const HomeLink: React.FC = () => {
  const { user } = useAuth();
  return <Link to={user ? roleHome(user.role) : '/'} className="btn btn-primary">{user ? 'Go to your start page' : 'Go to the home page'}</Link>;
};

export const UnauthorizedPage: React.FC = () => {
  useTitle('No access');
  return <EmptyState isPage title="This page is not for your account" description="It belongs to another type of account. If you have one, sign out and sign in with it." action={<HomeLink />} />;
};

export const NotFoundPage: React.FC = () => {
  useTitle('Page not found');
  return <EmptyState isPage title="Page not found" description="The address may be misspelled, or the page was moved." action={<HomeLink />} />;
};
