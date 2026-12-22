import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth, type DemoRole } from '../../app/providers/AuthProvider';
import { roleHome } from '../../app/router/paths';
import { Message } from '../../components/ui/Controls';
import { SLOW_MS, WAKING } from '../../components/ui/StateViews';
import { errorText } from '../../services/format';

const ROLES: Array<[DemoRole, string]> = [['candidate', 'Try as candidate'], ['company', 'Try as recruiter']];

/** A look inside without an account. Shown only where the API has its demo switched on. */
export const DemoEntry: React.FC = () => {
  const { user, openDemo } = useAuth();
  const navigate = useNavigate();
  const [opening, setOpening] = useState<DemoRole | null>(null);
  const [isSlow, setIsSlow] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!opening) return undefined;
    const timer = setTimeout(() => setIsSlow(true), SLOW_MS);
    return () => {
      clearTimeout(timer);
      setIsSlow(false);
    };
  }, [opening]);

  if (user || import.meta.env.VITE_DEMO_MODE !== 'true') return null;

  const open = async (role: DemoRole) => {
    setError('');
    setOpening(role);
    try {
      navigate(roleHome((await openDemo(role)).role));
    } catch (err) {
      setError(errorText(err));
      setOpening(null);
    }
  };

  return (
    <section className="demo-entry" aria-label="Demo">
      <p className="ui muted">Just looking? Open a demo with sample data, no account needed.</p>
      <div className="row">
        {ROLES.map(([role, label]) => (
          <button key={role} type="button" className="btn btn-secondary" disabled={opening !== null} onClick={() => void open(role)}>
            {opening === role ? 'Opening the demo...' : label}
          </button>
        ))}
      </div>
      <div aria-live="polite">
        {isSlow && <p className="ui muted">{WAKING}</p>}
        {error && <Message value={{ ok: false, text: error }} />}
      </div>
    </section>
  );
};
