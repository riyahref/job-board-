import React from 'react';
import { words } from '../../services/format';
import { Icon } from './Icon';

export const LoadingState: React.FC<{ message?: string; rows?: number }> = ({ message = 'Loading...', rows = 3 }) => (
  <div className="skeleton" role="status" aria-live="polite">
    {Array.from({ length: rows }, (_, i) => <span key={i} />)}
    <span className="sr-only">{message}</span>
  </div>
);

export const EmptyState: React.FC<{
  title: string;
  description?: string;
  action?: React.ReactNode;
  /** Nothing else is on the page, so this is its title. */
  isPage?: boolean;
}> = ({ title, description, action, isPage }) => (
  <div className="empty">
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
        <div className="wrap page stack">
          <ErrorState message="This page could not be shown. Reloading usually helps." onRetry={() => window.location.reload()} />
        </div>
      );
    }
    return this.props.children;
  }
}
