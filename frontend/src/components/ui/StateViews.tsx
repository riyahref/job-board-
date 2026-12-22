import React, { useEffect, useState } from 'react';
import { words } from '../../services/format';
import { Icon, type IconName } from './Icon';

/** The free server sleeps when nobody uses it. After this long, that is the likely reason for the wait. */
export const SLOW_MS = 4000;
export const WAKING = 'The server was asleep and is waking up. This can take up to a minute.';

export const LoadingState: React.FC<{ message?: string; rows?: number }> = ({ message = 'Loading...', rows = 3 }) => {
  const [isSlow, setIsSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setIsSlow(true), SLOW_MS);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div className="skeleton" role="status" aria-live="polite">
      {Array.from({ length: rows }, (_, i) => <span key={i} />)}
      <span className="sr-only">{message}</span>
      {isSlow && <p className="muted ui">{WAKING}</p>}
    </div>
  );
};

export const EmptyState: React.FC<{
  title: string;
  description?: string;
  action?: React.ReactNode;
  icon?: IconName;
  /** Nothing else is on the page, so this is its title. */
  isPage?: boolean;
}> = ({ title, description, action, icon = 'layers', isPage }) => (
  <div className="empty">
    <span className="empty-mark" aria-hidden="true"><Icon name={icon} size={22} /></span>
    {isPage ? <h1>{title}</h1> : <h2>{title}</h2>}
    {description && <p>{description}</p>}
    {action}
  </div>
);

export const ErrorState: React.FC<{ message: string; onRetry?: () => void }> = ({ message, onRetry }) => (
  <div className="note note-bad" role="alert">
    <Icon name="alert" />
    <div className="stack stack-tight">
      <p>{message}</p>
      {onRetry && (
        <div>
          <button type="button" className="btn btn-secondary" onClick={onRetry}>
            Retry
          </button>
        </div>
      )}
    </div>
  </div>
);

const TONE: Record<string, string> = {
  accepted: 'success', active: 'success', approved: 'success', scheduled: 'success', completed: 'success',
  rejected: 'danger', cancelled: 'danger', failed: 'danger',
  pending: 'warning', paused: 'warning', rescheduled: 'warning', queued: 'warning', processing: 'warning', retrying: 'warning',
  closed: 'neutral', withdrawn: 'neutral', draft: 'neutral',
};

export const StatusBadge: React.FC<{ status: string }> = ({ status }) => (
  <span className={`badge badge-${TONE[status] || 'info'}`}>{words(status)}</span>
);

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode; resetKey?: string },
  { hasError: boolean }
> {
  constructor(props: { children: React.ReactNode; resetKey?: string }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidUpdate(previous: { resetKey?: string }) {
    if (this.state.hasError && previous.resetKey !== this.props.resetKey) this.setState({ hasError: false });
  }

  render() {
    if (this.state.hasError) {
      // Also happens when a new version was released and the old page files are gone.
      return (
        <div className="night wrap page stack">
          <ErrorState message="This page could not be shown. Reloading usually helps." onRetry={() => window.location.reload()} />
        </div>
      );
    }
    return this.props.children;
  }
}
