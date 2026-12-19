import React from 'react';

export const LoadingState: React.FC<{ message?: string }> = ({ message = 'Loading...' }) => (
  <div className="card" role="status" aria-live="polite">
    <p style={{ margin: 0, color: 'var(--text-muted)' }}>{message}</p>
  </div>
);

export const EmptyState: React.FC<{ title: string; description?: string; action?: React.ReactNode }> = ({
  title,
  description,
  action,
}) => (
  <div className="card" style={{ textAlign: 'center', padding: '2rem' }}>
    <h3 style={{ marginTop: 0 }}>{title}</h3>
    {description && <p style={{ color: 'var(--text-muted)' }}>{description}</p>}
    {action}
  </div>
);

export const ErrorState: React.FC<{ message: string; onRetry?: () => void }> = ({ message, onRetry }) => (
  <div className="card" role="alert" style={{ borderColor: 'var(--danger)' }}>
    <p style={{ color: 'var(--danger)', marginTop: 0 }}>{message}</p>
    {onRetry && (
      <button type="button" className="btn btn-secondary" onClick={onRetry}>
        Retry
      </button>
    )}
  </div>
);

export const StatusBadge: React.FC<{ status: string }> = ({ status }) => {
  const tone =
    status === 'accepted' || status === 'active' || status === 'approved' || status === 'scheduled'
      ? 'badge-success'
      : status === 'rejected' || status === 'closed' || status === 'cancelled' || status === 'withdrawn'
        ? 'badge-danger'
        : status === 'pending' || status === 'paused' || status === 'rescheduled'
          ? 'badge-warning'
          : 'badge-info';
  return <span className={`badge ${tone}`}>{status.replace(/_/g, ' ')}</span>;
};

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="container">
          <ErrorState message="Something went wrong rendering this page. Please reload." />
        </div>
      );
    }
    return this.props.children;
  }
}
