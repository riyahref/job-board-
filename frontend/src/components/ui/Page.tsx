import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon, type IconName } from './Icon';
import { GUIDES, type GuideName } from './guides';
import { CountUp, useMarker } from './motion';

export const useTitle = (title: string) =>
  useEffect(() => {
    document.title = title ? `${title} · HireLens` : 'HireLens — Intelligent Hiring. Better Career Decisions.';
  }, [title]);

const CLOSED = 'hirelens_closed_guides';
const closedGuides = (): string[] => {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(CLOSED) || '[]');
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
};

/** On a phone a guide would push the page itself out of sight, so it waits to be asked for. */
const isPhone = () => typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 768px)').matches;

/** Whether the guide of a page is open. A closed one stays closed in this browser until it is asked for. */
function useGuide(name?: GuideName) {
  const [isOpen, setIsOpen] = useState(() => Boolean(name) && !isPhone() && !closedGuides().includes(name!));
  const toggle = () => {
    const others = closedGuides().filter((n) => n !== name);
    try {
      localStorage.setItem(CLOSED, JSON.stringify(isOpen ? [...others, name] : others));
    } catch { /* Storage is full or off: the choice lasts for this visit. */ }
    setIsOpen(!isOpen);
  };
  return [isOpen, toggle] as const;
}

const GuideSteps: React.FC<{ name: GuideName }> = ({ name }) => (
  <ol className="guide" id="page-guide" aria-label="How this page works">
    {GUIDES[name].steps.map(([title, text], i) => (
      <li key={title}>
        <span className="guide-step" aria-hidden="true">{i + 1}</span>
        <div><strong>{title}</strong><p>{text}</p></div>
      </li>
    ))}
  </ol>
);

const GuideButton: React.FC<{ isOpen: boolean; onToggle: () => void }> = ({ isOpen, onToggle }) => (
  <button type="button" className="btn btn-quiet" aria-expanded={isOpen} aria-controls="page-guide" onClick={onToggle}>
    <Icon name="info" size={16} />{isOpen ? 'Hide guide' : 'How this works'}
  </button>
);

export const PageHeader: React.FC<{
  title: string;
  /** Explains the page in three steps, under its title. */
  guide?: GuideName;
  description?: React.ReactNode;
  back?: { to: string; label: string };
  actions?: React.ReactNode;
}> = ({ title, guide, description, back, actions }) => {
  useTitle(title);
  const [isOpen, toggle] = useGuide(guide);
  return (
    <header className="page-head">
      {guide && <span className="page-icon"><Icon name={GUIDES[guide].icon} size={24} /></span>}
      <div className="page-title">
        {back && <Link to={back.to} className="crumbs"><Icon name="back" size={16} />{back.label}</Link>}
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {(actions || guide) && <div className="row page-actions">{guide && <GuideButton isOpen={isOpen} onToggle={toggle} />}{actions}</div>}
      {guide && isOpen && <GuideSteps name={guide} />}
    </header>
  );
};

export interface JourneyStep {
  title: string;
  text: string;
  to: string;
  isDone: boolean;
}

/** The way through HireLens for one role, from what its records say. The first open step is the next one. */
export const Journey: React.FC<{ title: string; steps: JourneyStep[] }> = ({ title, steps }) => {
  const done = steps.filter((s) => s.isDone).length;
  if (done === steps.length) return null;
  const next = steps.findIndex((s) => !s.isDone);
  return (
    <section className="card journey" aria-label={title}>
      <div className="card-head"><h2 className="card-title"><Icon name="path" size={16} />{title}</h2><span className="muted small">{done} of {steps.length} done</span></div>
      <ol>
        {steps.map(({ title: name, text, to, isDone }, i) => (
          <li key={name} className={isDone ? 'is-done' : i === next ? 'is-next' : ''}>
            <span className="journey-dot" aria-hidden="true">{isDone ? <Icon name="check" size={16} /> : i + 1}</span>
            <div>
              <Link to={to}>{name}</Link>
              <span className="sr-only">{isDone ? ' (done)' : i === next ? ' (next)' : ''}</span>
              <p>{text}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
};

/** The night panel that opens a dashboard: its title and the figures that are really known. */
export const Spotlight: React.FC<{
  title: string;
  /** The end of the title, set in the gradient. */
  glow?: string;
  eyebrow?: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  children?: React.ReactNode;
}> = ({ title, glow, eyebrow, description, actions, children }) => {
  useTitle(title.replace(/,$/, ''));
  return (
    <header className="spotlight">
      <div className="spotlight-head">
        <div>
          {eyebrow && <span className="eyebrow">{eyebrow}</span>}
          <h1>{title}{glow && <> <span className="glow-word">{glow}</span></>}</h1>
          {description && <p>{description}</p>}
        </div>
        {actions && <div className="row">{actions}</div>}
      </div>
      {children}
    </header>
  );
};

/** Figures in a spotlight. A link under a figure leads to the records behind it. */
export const Kpis: React.FC<{ items: Array<{ label: string; icon: IconName; value: React.ReactNode; to?: string; link?: string }> }> = ({ items }) => (
  <dl className="kpis">
    {items.map(({ label, icon, value, to, link }) => (
      <div key={label} className="kpi">
        <dt><Icon name={icon} size={16} />{label}</dt>
        <dd>{typeof value === 'number' ? <CountUp value={value} /> : value}</dd>
        {to && link && <dd className="kpi-link"><Link to={to}>{link}<Icon name="arrow" size={14} /></Link></dd>}
      </div>
    ))}
  </dl>
);

export const Card: React.FC<{ title?: string; icon?: IconName; action?: React.ReactNode; className?: string; children: React.ReactNode }> = ({
  title, icon, action, className = '', children,
}) => (
  <section className={`card ${className}`} aria-label={title}>
    {title && <div className="card-head"><h2 className="card-title">{icon && <Icon name={icon} size={16} />}{title}</h2>{action}</div>}
    {children}
  </section>
);

const NOTE_ICON: Record<string, IconName> = { info: 'info', warning: 'alert', bad: 'alert', good: 'check' };

export const Note: React.FC<{ tone?: 'info' | 'warning' | 'bad' | 'good'; role?: string; children: React.ReactNode }> = ({ tone = 'info', role, children }) => (
  <div className={`note note-${tone}`} role={role}><Icon name={NOTE_ICON[tone]} /><div>{children}</div></div>
);

export const Segments: React.FC<{ label: string; value: string; options: Array<[string, string]>; onChange: (value: string) => void }> = ({
  label, value, options, onChange,
}) => {
  const group = useMarker<HTMLDivElement>("[aria-pressed='true']", value);
  return (
    <div className="segments" role="group" aria-label={label} ref={group}>
      {options.map(([id, text]) => (
        <button key={id} type="button" aria-pressed={id === value} onClick={() => onChange(id)}>{text}</button>
      ))}
    </div>
  );
};
