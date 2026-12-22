import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../providers/AuthProvider';
import { BASE } from '../router/paths';
import { apiRequest } from '../../services/api/client';
import { Icon, type IconName } from '../../components/ui/Icon';
import { Aurora } from '../../components/ui/Beams';
import { useMarker, usePanelLight, useScrolled } from '../../components/ui/motion';
import { Note } from '../../components/ui/Page';
import type { UserRole } from '../../types/api';
import { Logo, PageOutlet, SkipLink } from './parts';

type Item = [path: string, label: string, icon: IconName];

const WORKSPACE: Record<UserRole, { name: string; items: Item[] }> = {
  candidate: {
    name: 'Candidate',
    items: [
      ['dashboard', 'Dashboard', 'home'],
      ['jobs', 'Find jobs', 'search'],
      ['saved-jobs', 'Saved jobs', 'bookmark'],
      ['applications', 'Applications', 'inbox'],
      ['resume', 'Resumes', 'file'],
      ['ats', 'ATS check', 'spark'],
      ['career', 'Skill gaps', 'path'],
    ],
  },
  company: {
    name: 'Recruiter',
    items: [
      ['dashboard', 'Dashboard', 'home'],
      ['jobs', 'Manage Jobs', 'briefcase'],
      ['applicants', 'Applicants', 'inbox'],
      ['talent', 'Find Talent', 'search'],
      ['interviews', 'Interviews', 'calendar'],
      ['company', 'Company', 'building'],
    ],
  },
  admin: {
    name: 'Administration',
    items: [
      ['dashboard', 'Overview', 'home'],
      ['users', 'Users', 'users'],
      ['companies', 'Verifications', 'shield'],
      ['jobs', 'Moderation', 'briefcase'],
      ['interviews', 'Interviews', 'calendar'],
      ['audit-logs', 'Audit Log', 'list'],
    ],
  },
};

const initials = (name: string) => name.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

const ProfileMenu: React.FC<{ base: string; onLogout: () => void }> = ({ base, onLogout }) => {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const location = useLocation();
  useEffect(() => setOpen(false), [location]);
  useEffect(() => {
    if (!open) return undefined;
    const away = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);
  if (!user) return null;

  return (
    <div
      className="menu"
      ref={root}
      onBlur={(e) => { if (e.relatedTarget && !root.current?.contains(e.relatedTarget)) setOpen(false); }}
      onKeyDown={(e) => { if (e.key === 'Escape' && open) { setOpen(false); trigger.current?.focus(); } }}
    >
      <button ref={trigger} type="button" className="btn btn-quiet btn-icon" aria-label={`Your account, ${initials(user.name)}`} aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="avatar" aria-hidden="true">{initials(user.name)}</span>
      </button>
      {open && (
        <div className="menu-panel">
          <div className="menu-who"><strong>{user.name}</strong><br /><span className="muted">{user.email}</span></div>
          {user.role === 'candidate' && <Link to={`${base}/profile`}><Icon name="user" />Your profile</Link>}
          {user.role === 'company' && <Link to={`${base}/company`}><Icon name="building" />Company profile</Link>}
          <Link to={`${base}/settings`}><Icon name="settings" />Account settings</Link>
          <button type="button" onClick={onLogout}><Icon name="logout" />Sign out</button>
        </div>
      )}
    </div>
  );
};

/** The shell around every signed-in page: one bar at the top, with the navigation of the role in it. */
export const WorkspaceLayout: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const light = usePanelLight<HTMLDivElement>();
  const isOver = useScrolled();
  const nav = useMarker<HTMLUListElement>("[aria-current='page']", location.pathname);
  useEffect(() => setOpen(false), [location]);
  useEffect(() => {
    if (body.current) body.current.inert = open; // Keeps the keyboard in the bar while its menu is open.
  }, [open]);

  const unreadQ = useQuery({
    queryKey: ['notifications', 'unread'],
    queryFn: () => apiRequest<{ unreadCount: number }>('/notifications?limit=1'),
    enabled: Boolean(user),
    refetchInterval: 60_000,
  });
  if (!user) return null;

  const unread = unreadQ.data?.data.unreadCount || 0;
  const base = BASE[user.role];
  const { name, items } = WORKSPACE[user.role];
  const close = () => {
    setOpen(false);
    opener.current?.focus();
  };
  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="workspace night glass" ref={light}>
      <Aurora />
      <SkipLink />
      {open && <button type="button" className="nav-scrim" aria-label="Close navigation" tabIndex={-1} onClick={close} />}
      <header className={`site-header app-header ${isOver ? 'is-over' : ''}`} onKeyDown={(e) => { if (e.key === 'Escape' && open) close(); }}>
        <div className="wrap">
          <div className="site-bar">
            <Logo to={`${base}/dashboard`} />
            <nav id="app-nav" className={`app-nav ${open ? 'is-open' : ''}`} aria-label={name}>
              <ul ref={nav}>
                {items.map(([path, label, icon]) => (
                  <li key={path}><NavLink to={`${base}/${path}`}><Icon name={icon} />{label}</NavLink></li>
                ))}
              </ul>
            </nav>
            <div className="app-end">
              <NavLink to={`${base}/notifications`} className="btn btn-quiet btn-icon bell" aria-label={unread ? `${unread} unread notifications` : 'No unread notifications'}>
                <Icon name="bell" />{unread > 0 && <span className="bell-count" aria-hidden="true">{unread > 99 ? '99+' : unread}</span>}
              </NavLink>
              <ProfileMenu base={base} onLogout={() => void handleLogout()} />
              <button ref={opener} type="button" className="btn btn-quiet btn-icon app-menu" aria-label="Navigation" aria-expanded={open} aria-controls="app-nav" onClick={() => setOpen(!open)}>
                <Icon name={open ? 'close' : 'menu'} />
              </button>
            </div>
          </div>
        </div>
      </header>

      <div ref={body}>
        {user.isDemo && (
          <aside className="workspace-main workspace-notice" aria-label="Demo account">
            <p className="demo-strip">
              <span><strong>Shared demo.</strong> Invented people and companies. Writing and saving files are off, and changes are undone after about an hour.</span>
              <Link to="/register" onClick={() => void logout()}>Create your own account</Link>
            </p>
          </aside>
        )}
        {user.isEmailVerified === false && (
          <aside className="workspace-main workspace-notice" aria-label="Email address">
            <Note tone="warning">
              Please confirm your email address with the link we sent to {user.email}. <Link to={`${base}/settings`}>Send it again</Link>
            </Note>
          </aside>
        )}
        <PageOutlet className="workspace-main" />
      </div>
    </div>
  );
};
