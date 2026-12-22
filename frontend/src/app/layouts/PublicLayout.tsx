import React, { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../providers/AuthProvider';
import { roleHome } from '../router/paths';
import { Aurora } from '../../components/ui/Beams';
import { Icon, LogoMark } from '../../components/ui/Icon';
import { usePanelLight, useScrolled } from '../../components/ui/motion';
import { Logo, PageOutlet, SkipLink } from './parts';

const FOOTER: Array<[string, Array<[string, string]>]> = [
  ['Product', [['/product', 'How HireLens works'], ['/product#ai', 'What the AI does'], ['/about', 'About']]],
  ['Candidates', [['/jobs', 'Browse open jobs'], ['/#candidates', 'For candidates'], ['/register?role=candidate', 'Create a profile']]],
  ['Recruiters', [['/#recruiters', 'For recruiters'], ['/register?role=company', 'Post a job'], ['/about#privacy', 'How data is handled']]],
];

export const PublicLayout: React.FC<{ padded?: boolean }> = ({ padded }) => {
  const { user, isLoading } = useAuth();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [location]);
  // At the top the bar has no surface of its own. Over the page it needs one, or the links could not be read.
  const isOver = useScrolled();
  const light = usePanelLight<HTMLDivElement>();

  return (
    <div ref={light} className={padded ? 'night glass' : undefined}>
      {padded && <Aurora />}
      <SkipLink />
      <header className={`site-header ${padded ? '' : 'night is-overlay'} ${isOver ? 'is-over' : ''}`} onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }}>
        <div className="wrap">
          <div className="site-bar">
            <Logo />
            <button type="button" className="btn btn-quiet btn-icon site-menu" aria-label="Menu" aria-expanded={open} aria-controls="site-nav" onClick={() => setOpen(!open)}>
              <Icon name={open ? 'close' : 'menu'} />
            </button>
            <nav id="site-nav" className={`site-nav ${open ? 'is-open' : ''}`} aria-label="Main">
              <NavLink to="/product">Product</NavLink>
              <Link to="/#candidates">For Candidates</Link>
              <Link to="/#recruiters">For Recruiters</Link>
              <NavLink to="/jobs">Jobs</NavLink>
              <NavLink to="/about">About</NavLink>
              <div className="push">
                {user ? (
                  <Link to={roleHome(user.role)} className="btn btn-primary">Open HireLens</Link>
                ) : !isLoading && (
                  <>
                    <Link to="/login">Sign In</Link>
                    <Link to="/register" className="btn btn-primary">Get Started</Link>
                  </>
                )}
              </div>
            </nav>
          </div>
        </div>
      </header>
      <PageOutlet className={padded ? 'site-main wrap page' : 'site-main'} />
      <footer className="site-footer night">
        <div className="wrap">
          <div className="footer-brand">
            <p className="logo"><LogoMark /><span>HireLens — Intelligent Hiring.</span></p>
            <p className="muted">Better career decisions. A resume read beside a job, with the line behind every match.</p>
          </div>
          {FOOTER.map(([title, links]) => (
            <nav key={title} aria-label={title}>
              <h2>{title}</h2>
              <ul>{links.map(([to, label]) => <li key={label}><Link to={to}>{label}</Link></li>)}</ul>
            </nav>
          ))}
          <div className="footer-base muted small">
            <p>Estimates support a decision. People make it.</p>
            <p>No hiring decision is made by the AI.</p>
          </div>
        </div>
      </footer>
    </div>
  );
};
