import React from 'react';
import { Aurora } from '../../components/ui/Beams';
import { Icon } from '../../components/ui/Icon';
import { Logo, PageOutlet, SkipLink } from './parts';

const PROMISES = [
  'Every match names the resume line it came from.',
  'Skills that were not found are listed as not found, never guessed.',
  'People make every hiring decision. An estimate never rejects anyone.',
];

/** Signing in, registering and choosing a password. */
export const AccountLayout: React.FC = () => (
  <div className="account night glass">
    <Aurora />
    <SkipLink />
    <div className="account-form">
      <header><Logo /></header>
      <PageOutlet />
    </div>
    <aside className="account-side" aria-label="About HireLens">
      <span className="account-lens" aria-hidden="true" />
      <div className="stack stack-loose">
        <span className="eyebrow">Resume and job intelligence</span>
        <h2>See <span className="glow-word">why</span> a job fits, not only that it does.</h2>
      </div>
      <ul>
        {PROMISES.map((text) => <li key={text}><Icon name="check" />{text}</li>)}
      </ul>
    </aside>
  </div>
);
