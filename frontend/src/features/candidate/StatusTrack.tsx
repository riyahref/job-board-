import React from 'react';
import type { Application, ApplicationStatus } from '../../types/api';

const STEPS: Array<[ApplicationStatus, string]> = [
  ['pending', 'Sent'],
  ['reviewed', 'Reviewed'],
  ['shortlisted', 'Shortlisted'],
  ['interview_scheduled', 'Interview'],
  ['accepted', 'Decision'],
];
const ORDER = STEPS.map(([s]) => s);

/** How far an application has come, from its own status and history. Nothing is guessed. */
export const StatusTrack: React.FC<{ application: Pick<Application, 'status' | 'statusHistory'> }> = ({ application: { status, statusHistory = [] } }) => {
  const final = status === 'rejected' || status === 'withdrawn' || status === 'accepted';
  // The furthest step the history shows, so a rejection after an interview still shows the interview.
  const reached = Math.max(0, ...[status, ...statusHistory.map((h) => h.status)].map((s) => ORDER.indexOf(s as ApplicationStatus)));
  const at = final ? STEPS.length - 1 : reached;
  const tone = status === 'accepted' ? 'is-good' : status === 'rejected' ? 'is-bad' : status === 'withdrawn' ? 'is-off' : '';
  return (
    <ol className={`track ${tone}`} aria-label="Progress">
      {STEPS.map(([step, label], i) => {
        const text = i === STEPS.length - 1 && final ? (status === 'accepted' ? 'Accepted' : status === 'rejected' ? 'Not selected' : 'Withdrawn') : label;
        const state = (final && (i <= reached || i === at)) || i < at ? 'is-done' : i === at ? 'is-now' : '';
        return (
          <li key={step} className={state} aria-current={i === at ? 'step' : undefined}>
            <span>{text}</span>
          </li>
        );
      })}
    </ol>
  );
};
