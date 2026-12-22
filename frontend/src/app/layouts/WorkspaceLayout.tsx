import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../providers/AuthProvider';
import { BASE } from '../router/paths';
import { apiRequest } from '../../services/api/client';
import { Icon, type IconName } from '../../components/ui/Icon';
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
      ['interviews', 'Interviews', 'calendar'],
      ['resume', 'Resumes', 'file'],
      ['career', 'Skill gaps', 'path'],
      ['profile', 'Profile', 'user'],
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

/** The shell around every signed-in page. Each role has its own navigation. */
export const WorkspaceLayout: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const closer = useRef<HTMLButtonElement>(null);
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => setOpen(false), [location]);
  useEffect(() => {
    if (body.current) body.current.inert = open; // Keeps the keyboard inside the open drawer.
    if (open) closer.current?.focus();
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
    if (body.current) body.current.inert = false;
    opener.current?.focus();
  };
  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };
  const here = [...items, ['notifications', 'Notifications', 'bell'] as Item, ['settings', 'Settings', 'settings'] as Item]
    .find(([path]) => location.pathname.startsWith(`${base}/${path}`))?.[1] || name;
  const link = ([path, label, icon]: Item) => (
    <li key={path}><NavLink to={`${base}/${path}`} className="rail-link"><Icon name={icon} />{label}</NavLink></li>
  );

  return (
    <div className="workspace">
      <SkipLink />
      {open && <button type="button" className="rail-scrim" aria-label="Close navigation" tabIndex={-1} onClick={close} />}
      <nav className={`rail night ${open ? 'is-open' : ''}`} id="rail" aria-label={name} onKeyDown={(e) => { if (e.key === 'Escape' && open) close(); }}>
        <div className="rail-head">
          <Logo to={`${base}/dashboard`} />
          <button ref={closer} type="button" className="btn btn-quiet btn-icon rail-close" aria-label="Close navigation" onClick={close}><Icon name="close" /></button>
        </div>
        <div>
          <p className="rail-kind">{name}</p>
          <ul>{items.map(link)}</ul>
        </div>
        <div className="rail-foot">
          <ul>
            <li>
              <NavLink to={`${base}/notifications`} className="rail-link">
                <Icon name="bell" /><span>{`Notifications${unread > 0 ? ` (${unread})` : ''}`}</span>
              </NavLink>
            </li>
            {link(['settings', 'Settings', 'settings'])}
            <li><button type="button" className="rail-link" onClick={() => void handleLogout()}><Icon name="logout" />Logout</button></li>
          </ul>
        </div>
      </nav>

      <div ref={body}>
        <header className="topbar">
          <button ref={opener} type="button" className="btn btn-quiet btn-icon rail-open" aria-label="Navigation" aria-expanded={open} aria-controls="rail" onClick={() => setOpen(true)}><Icon name="menu" /></button>
          <Logo to={`${base}/dashboard`} />
          <p className="topbar-where"><span>{name}</span><span aria-hidden="true">/</span><strong>{here}</strong></p>
          <div className="topbar-end">
            <Link to={`${base}/notifications`} className="btn btn-quiet btn-icon bell" aria-label={unread ? `${unread} unread notifications` : 'No unread notifications'}>
              <Icon name="bell" />{unread > 0 && <span className="bell-count" aria-hidden="true">{unread > 99 ? '99+' : unread}</span>}
            </Link>
            <ProfileMenu base={base} onLogout={() => void handleLogout()} />
          </div>
        </header>
        {user.isDemo && (
          <aside className="workspace-main workspace-notice" aria-label="Demo account">
            <Note>
              This is a shared demo with invented people and companies. You can apply, evaluate and decide; writing and uploading are off. Changes are undone after about an hour. <Link to="/register" onClick={() => void logout()}>Create your own account</Link>
            </Note>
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
