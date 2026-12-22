import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Icon, type IconName } from './Icon';
import { CountUp, useMarker } from './motion';

export const useTitle = (title: string) =>
  useEffect(() => {
    document.title = title ? `${title} · HireLens` : 'HireLens — Intelligent Hiring. Better Career Decisions.';
  }, [title]);

export const PageHeader: React.FC<{
  title: string;
  description?: React.ReactNode;
  back?: { to: string; label: string };
  actions?: React.ReactNode;
}> = ({ title, description, back, actions }) => {
  useTitle(title);
  return (
    <header className="page-head">
      <div>
        {back && <Link to={back.to} className="crumbs"><Icon name="back" size={16} />{back.label}</Link>}
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {actions && <div className="row">{actions}</div>}
    </header>
  );
};

/** The night panel that opens a dashboard: its title and the figures that are really known. */
export const Spotlight: React.FC<{
  title: string;
  eyebrow?: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  children?: React.ReactNode;
}> = ({ title, eyebrow, description, actions, children }) => {
  useTitle(title);
  return (
    <header className="spotlight night">
      <div className="spotlight-head">
        <div>
          {eyebrow && <span className="eyebrow">{eyebrow}</span>}
          <h1>{title}</h1>
          {description && <p>{description}</p>}
        </div>
        {actions && <div className="row">{actions}</div>}
      </div>
      {children}
    </header>
  );
};

/** Figures in a spotlight. A link under a figure leads to the records behind it. */
export const Kpis: React.FC<{ items: Array<{ label: string; value: React.ReactNode; to?: string; link?: string }> }> = ({ items }) => (
  <dl className="kpis">
    {items.map(({ label, value, to, link }) => (
      <div key={label} className="kpi">
        <dt>{label}</dt>
        <dd>{typeof value === 'number' ? <CountUp value={value} /> : value}</dd>
        {to && link && <dd className="kpi-link"><Link to={to}>{link}</Link></dd>}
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
