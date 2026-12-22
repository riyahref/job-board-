import { Icon } from '../../components/ui/Icon';
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../app/providers/AuthProvider';
import { roleHome } from '../../app/router/paths';
import { Message, PasswordField } from '../../components/ui/Controls';
import { Card, PageHeader, useTitle } from '../../components/ui/Page';
import { toast } from '../../components/ui/Toasts';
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
  useTitle('Forgotten password');
  const [email, setEmail] = useState('');
  const { busy, message, run } = useAction();
  return (
    <div className="stack stack-loose">
      <h1>Forgotten password</h1>
      <p className="muted">We send you a link to choose a new one. It works for 30 minutes.</p>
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
      <p className="ui"><Link to="/login">Back to sign in</Link></p>
    </div>
  );
};

export const ResetPasswordPage: React.FC = () => {
  useTitle('Choose a new password');
  const token = useLinkToken();
  const [password, setPassword] = useState('');
  const [done, setDone] = useState(false);
  const { busy, message, run } = useAction();
  return (
    <div className="stack stack-loose">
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
          <PasswordField label="New password (min 8 chars)" isNew value={password} onChange={setPassword} />
          <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Saving...' : 'Save password'}</button>
          <p className="ui"><Link to="/forgot-password">Ask for a new link</Link></p>
        </form>
      )}
    </div>
  );
};

export const VerifyEmailPage: React.FC = () => {
  useTitle('Confirm your email address');
  const token = useLinkToken();
  const { user, refreshUser } = useAuth();
  const [done, setDone] = useState(false);
  const { busy, message, run } = useAction();
  return (
    <div className="card stack measure">
      <h1>Confirm your email address</h1>
      <Message value={message} />
      {done ? (
        <div><Link to={user ? roleHome(user.role) : '/login'} className="btn btn-primary">Continue</Link></div>
      ) : !token ? (
        <p>This link is not complete. You can ask for a new one in <Link to="/settings">Settings</Link>.</p>
      ) : (
        // A click, so that mail programs which open links in advance do not use it up.
        <button
          type="button"
          className="btn btn-primary self-start"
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
    <div className="narrow">
      <PageHeader title="Settings" guide="settings" description="Your sign-in details." />
      <div className="stack">
        <Card title="Email address">
          <div className="stack">
            <p className="row ui">{user?.email} <span className={`badge ${user?.isEmailVerified ? 'badge-success' : 'badge-warning'}`}>{user?.isEmailVerified ? 'Confirmed' : 'Not confirmed'}</span></p>
            <Message value={email.message} />
            {!user?.isEmailVerified && (
              <div>
                <button type="button" className="btn btn-secondary" disabled={email.busy} onClick={() => void email.run(() => post('/auth/resend-verification'))}>
                  <Icon name="inbox" size={16} />Send a new link
                </button>
              </div>
            )}
          </div>
        </Card>

        <Card title="Change password">
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              void password.run(async () => {
                await changePassword(current, next);
                setCurrent('');
                setNext('');
                toast('Your password was changed.');
                return undefined;
              });
            }}
          >
            <p className="muted ui">This signs you out everywhere else.</p>
            <Message value={password.message} />
            <div className="grid-2">
              <PasswordField label="Current password" value={current} onChange={setCurrent} />
              <PasswordField label="New password (min 8 chars)" isNew value={next} onChange={setNext} />
            </div>
            <div><button type="submit" className="btn btn-primary" disabled={password.busy}>{password.busy ? 'Changing...' : 'Change password'}</button></div>
          </form>
        </Card>

        {user?.role === 'candidate' && (
          <Card title="Delete account" className="card-danger">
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
              <p className="ui">
                This withdraws all your applications and permanently deletes your profile, resumes and their analyses. It cannot
                be undone.
              </p>
              <Message value={removal.message} />
              <PasswordField label="Your password" value={confirmation} onChange={setConfirmation} />
              <div><button type="submit" className="btn btn-danger" disabled={removal.busy}>{removal.busy ? 'Deleting...' : 'Delete my account'}</button></div>
            </form>
          </Card>
        )}
      </div>
    </div>
  );
};
