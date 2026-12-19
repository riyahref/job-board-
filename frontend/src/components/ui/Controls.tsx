import React, { useState } from 'react';
import { asLink } from '../../services/format';
import type { PaginationMeta } from '../../types/api';

export const Pager: React.FC<{ meta?: PaginationMeta; onPage: (page: number) => void }> = ({ meta, onPage }) =>
  !meta || meta.totalPages <= 1 ? null : (
    <nav className="row" aria-label="Pages" style={{ justifyContent: 'center' }}>
      <button type="button" className="btn btn-secondary" disabled={meta.page <= 1} onClick={() => onPage(meta.page - 1)}>
        Previous
      </button>
      <span>Page {meta.page} of {meta.totalPages}</span>
      <button type="button" className="btn btn-secondary" disabled={meta.page >= meta.totalPages} onClick={() => onPage(meta.page + 1)}>
        Next
      </button>
    </nav>
  );

/** A button that asks before it acts, in place. With `reason` it also asks for a text. */
export const ConfirmButton: React.FC<{
  label: string;
  question: string;
  confirmLabel?: string;
  reason?: string;
  danger?: boolean;
  disabled?: boolean;
  onConfirm: (reason: string) => void;
}> = ({ label, question, confirmLabel = label, reason, danger = true, disabled, onConfirm }) => {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const tone = danger ? 'btn-danger' : 'btn-secondary';

  if (!open) {
    return (
      <button type="button" className={`btn ${tone}`} disabled={disabled} onClick={() => setOpen(true)}>
        {label}
      </button>
    );
  }
  return (
    <form
      className="row"
      role="group"
      aria-label={question}
      onSubmit={(e) => {
        e.preventDefault();
        setOpen(false);
        onConfirm(text.trim());
        setText('');
      }}
    >
      <span>{question}</span>
      {reason && (
        <input className="input" style={{ maxWidth: 260 }} autoFocus maxLength={500} aria-label={reason} placeholder={reason} value={text} onChange={(e) => setText(e.target.value)} />
      )}
      <button type="submit" className={`btn ${tone}`}>{confirmLabel}</button>
      <button type="button" className="btn btn-secondary" autoFocus={!reason} onClick={() => setOpen(false)}>Keep</button>
    </form>
  );
};

export const Message: React.FC<{ value: { ok: boolean; text: string } | null }> = ({ value }) =>
  value && <p role={value.ok ? 'status' : 'alert'} style={{ color: value.ok ? 'var(--success)' : 'var(--danger)' }}>{value.text}</p>;

/** Text that may be a web address, as a meeting link often is. */
export const MaybeLink: React.FC<{ text?: string }> = ({ text }) =>
  asLink(text) ? <a href={asLink(text)} target="_blank" rel="noopener noreferrer">{text}</a> : <>{text}</>;
