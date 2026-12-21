import React, { useEffect, useId, useRef, useState } from 'react';
import { asLink } from '../../services/format';
import type { PaginationMeta } from '../../types/api';
import { Note } from './Page';

export const Pager: React.FC<{ meta?: PaginationMeta; onPage: (page: number) => void }> = ({ meta, onPage }) =>
  !meta || meta.totalPages <= 1 ? null : (
    <nav className="row row-center pager" aria-label="Pages">
      <button type="button" className="btn btn-secondary" disabled={meta.page <= 1} onClick={() => onPage(meta.page - 1)}>
        Previous
      </button>
      <span className="ui muted">Page {meta.page} of {meta.totalPages}</span>
      <button type="button" className="btn btn-secondary" disabled={meta.page >= meta.totalPages} onClick={() => onPage(meta.page + 1)}>
        Next
      </button>
    </nav>
  );

/** A button that asks in a dialog before it acts. With `reason` it also asks for a text. */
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
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const first = useRef<HTMLElement | null>(null);
  const wasOpen = useRef(false);
  const titleId = useId();
  const tone = danger ? 'btn-danger' : 'btn-secondary';

  useEffect(() => {
    if (open) {
      // The test environment has no modal dialogs.
      if (dialog.current?.showModal) dialog.current.showModal();
      else dialog.current?.setAttribute('open', '');
      first.current?.focus();
    } else if (wasOpen.current) {
      trigger.current?.focus();
    }
    wasOpen.current = open;
  }, [open]);

  const close = () => setOpen(false);
  if (!open) {
    return (
      <button ref={trigger} type="button" className={`btn ${tone}`} disabled={disabled} onClick={() => setOpen(true)}>
        {label}
      </button>
    );
  }
  return (
    <>
      <span className={`btn ${tone}`} aria-hidden="true">{label}</span>
      <dialog
        ref={dialog}
        className="dialog"
        aria-labelledby={titleId}
        onCancel={(e) => { e.preventDefault(); close(); }}
        onClick={(e) => { if (e.target === dialog.current) close(); }}
      >
        <form
          role="group"
          aria-labelledby={titleId}
          onSubmit={(e) => {
            e.preventDefault();
            e.stopPropagation();
            close();
            onConfirm(text.trim());
            setText('');
          }}
        >
          <p id={titleId}>{question}</p>
          {reason && (
            <label>{reason}<input ref={(el) => { first.current = el; }} className="input" maxLength={500} value={text} onChange={(e) => setText(e.target.value)} /></label>
          )}
          <div className="dialog-actions">
            <button type="button" ref={(el) => { if (!reason) first.current = el; }} className="btn btn-secondary" onClick={close}>Keep</button>
            <button type="submit" className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`}>{confirmLabel}</button>
          </div>
        </form>
      </dialog>
    </>
  );
};

export const Message: React.FC<{ value: { ok: boolean; text: string } | null }> = ({ value }) =>
  value && <Note tone={value.ok ? 'good' : 'bad'} role={value.ok ? 'status' : 'alert'}>{value.text}</Note>;

/** Text that may be a web address, as a meeting link often is. */
export const MaybeLink: React.FC<{ text?: string }> = ({ text }) =>
  asLink(text) ? <a href={asLink(text)} target="_blank" rel="noopener noreferrer">{text}</a> : <>{text}</>;

export const PasswordField: React.FC<{
  label: string;
  value: string;
  onChange: (value: string) => void;
  isNew?: boolean;
}> = ({ label, value, onChange, isNew }) => {
  const id = useId();
  const [shown, setShown] = useState(false);
  return (
    <div>
      <label htmlFor={id}>{label}</label>
      <div className="password">
        <input
          id={id}
          className="input"
          type={shown ? 'text' : 'password'}
          autoComplete={isNew ? 'new-password' : 'current-password'}
          required
          minLength={8}
          maxLength={isNew ? 72 : undefined}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        <button type="button" className="btn btn-quiet" onClick={() => setShown(!shown)}>{shown ? 'Hide' : 'Show'}</button>
      </div>
    </div>
  );
};

/** The value after it stopped changing for a moment, so that typing does not send a request per key. */
export function useSettled<T>(value: T, ms = 350) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}
