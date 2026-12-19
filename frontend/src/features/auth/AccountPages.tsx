import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../app/providers/AuthProvider';
import { Message } from '../../components/ui/Controls';
import { apiRequest } from '../../services/api/client';
import { errorText } from '../../services/format';

/** Run an action from a form, with its result as a message. */
function useAction() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const run = async (action: () => Promise<string | undefined>) => {
    setBusy(true);
    setMessage(null);
    try {
      const text = await action();
      if (text) setMessage({ ok: true, text });
      return true;
    } catch (err) {
      setMessage({ ok: false, text: errorText(err) });
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, message, run };
}

const post = async (path: string, body: unknown = {}) =>
  (await apiRequest<{ message: string }>(path, { method: 'POST', body: JSON.stringify(body) })).data.message;

/** The token from an emailed link. It leaves the address bar, so it does not stay in the history. */
function useLinkToken() {
  const [token] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('token') || '');
  useEffect(() => {
    if (token) window.history.replaceState(window.history.state, '', window.location.pathname);
  }, [token]);
  return token;
}

export const ForgotPasswordPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const { busy, message, run } = useAction();
  return (
    <div className="card" style={{ maxWidth: 440, margin: '2rem auto' }}>
      <h1>Forgotten password</h1>
      <p className="ai-muted">We send you a link to choose a new one. It works for 30 minutes.</p>
      <Message value={message} />
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          void run(() => post('/auth/forgot-password', { email: email.trim() }));
        }}
      >
        <label>Email<input className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Sending...' : 'Send link'}</button>
      </form>
      <p><Link to="/login">Back to sign in</Link></p>
    </div>
  );
};

export const ResetPasswordPage: React.FC = () => {
  const token = useLinkToken();
  const [password, setPassword] = useState('');
  const [done, setDone] = useState(false);
  const { busy, message, run } = useAction();
  return (
    <div className="card" style={{ maxWidth: 440, margin: '2rem auto' }}>
      <h1>Choose a new password</h1>
      <Message value={message} />
      {done ? (
        <Link to="/login" className="btn btn-primary">Sign in</Link>
      ) : !token ? (
        <p>This link is not complete. <Link to="/forgot-password">Ask for a new one</Link></p>
      ) : (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            void run(() => post('/auth/reset-password', { token, password })).then(setDone);
          }}
        >
          <label>
            New password (min 8 chars)
            <input className="input" type="password" autoComplete="new-password" required minLength={8} maxLength={72} value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
          <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Saving...' : 'Save password'}</button>
          <Link to="/forgot-password">Ask for a new link</Link>
        </form>
      )}
    </div>
  );
};

export const VerifyEmailPage: React.FC = () => {
  const token = useLinkToken();
  const { user, refreshUser } = useAuth();
  const [done, setDone] = useState(false);
  const { busy, message, run } = useAction();
  return (
    <div className="card" style={{ maxWidth: 440, margin: '2rem auto' }}>
      <h1>Confirm your email address</h1>
      <Message value={message} />
      {done ? (
        <Link to={user ? '/' : '/login'} className="btn btn-primary">Continue</Link>
      ) : !token ? (
        <p>This link is not complete. You can ask for a new one in <Link to="/settings">Settings</Link>.</p>
      ) : (
        // A click, so that mail programs which open links in advance do not use it up.
        <button
          type="button"
          className="btn btn-primary"
          disabled={busy}
          onClick={() => void run(() => post('/auth/verify-email', { token })).then((ok) => {
            setDone(ok);
            if (ok) void refreshUser();
          })}
        >
          {busy ? 'Confirming...' : 'Confirm'}
        </button>
      )}
    </div>
  );
};

export const SettingsPage: React.FC = () => {
  const { user, changePassword, deleteAccount } = useAuth();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const email = useAction();
  const password = useAction();
  const removal = useAction();

  return (
    <div className="stack" style={{ maxWidth: 560 }}>
      <h1>Settings</h1>

      <section className="card">
        <h2 style={{ marginTop: 0 }}>Email address</h2>
        <p>{user?.email} <span className={`badge ${user?.isEmailVerified ? 'badge-success' : 'badge-warning'}`}>{user?.isEmailVerified ? 'Confirmed' : 'Not confirmed'}</span></p>
        <Message value={email.message} />
        {!user?.isEmailVerified && (
          <button type="button" className="btn btn-secondary" disabled={email.busy} onClick={() => void email.run(() => post('/auth/resend-verification'))}>
            Send a new link
          </button>
        )}
      </section>

      <section className="card">
        <h2 style={{ marginTop: 0 }}>Change password</h2>
        <p className="ai-muted">This signs you out everywhere else.</p>
        <Message value={password.message} />
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            void password.run(async () => {
              await changePassword(current, next);
              setCurrent('');
              setNext('');
              return 'Your password was changed.';
            });
          }}
        >
          <label>Current password<input className="input" type="password" autoComplete="current-password" required minLength={8} value={current} onChange={(e) => setCurrent(e.target.value)} /></label>
          <label>New password (min 8 chars)<input className="input" type="password" autoComplete="new-password" required minLength={8} maxLength={72} value={next} onChange={(e) => setNext(e.target.value)} /></label>
          <button type="submit" className="btn btn-primary" disabled={password.busy}>Change password</button>
        </form>
      </section>

      {user?.role === 'candidate' && (
        <section className="card" style={{ borderColor: 'var(--danger)' }}>
          <h2 style={{ marginTop: 0 }}>Delete account</h2>
          <p>
            This withdraws all your applications and permanently deletes your profile, resumes and their analyses. It cannot
            be undone.
          </p>
          <Message value={removal.message} />
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              void removal.run(async () => {
                await deleteAccount(confirmation);
                return undefined;
              });
            }}
          >
            <label>Your password<input className="input" type="password" autoComplete="current-password" required minLength={8} value={confirmation} onChange={(e) => setConfirmation(e.target.value)} /></label>
            <button type="submit" className="btn btn-danger" disabled={removal.busy}>{removal.busy ? 'Deleting...' : 'Delete my account'}</button>
          </form>
        </section>
      )}
    </div>
  );
};
