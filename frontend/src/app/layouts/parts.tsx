import React, { Suspense, useEffect, useRef } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { LogoMark } from '../../components/ui/Icon';
import { ErrorBoundary, LoadingState } from '../../components/ui/StateViews';

export const Logo: React.FC<{ to?: string }> = ({ to = '/' }) => (
  <Link to={to} className="logo" aria-label="HireLens home"><LogoMark /><span>HireLens</span></Link>
);

export const SkipLink: React.FC = () => <a className="skip-link" href="#main">Skip to content</a>;

/** The page inside a layout. After moving to another page, reading starts at its top, also for screen readers. */
export const PageOutlet: React.FC<{ className?: string }> = ({ className }) => {
  const { pathname, hash } = useLocation();
  const main = useRef<HTMLElement>(null);
  const previous = useRef(pathname);

  useEffect(() => {
    if (hash && !hash.includes('=')) {
      // The page may still be loading, so look for its section for a moment.
      let tries = 0;
      const timer = setInterval(() => {
        const target = document.getElementById(hash.slice(1));
        tries += 1;
        if (target || tries > 20) clearInterval(timer);
        target?.scrollIntoView?.();
      }, 50);
      return () => clearInterval(timer);
    }
    if (previous.current !== pathname) {
      previous.current = pathname;
      document.documentElement.scrollTop = 0;
      main.current?.focus({ preventScroll: true });
    }
    return undefined;
  }, [pathname, hash]);

  return (
    <main id="main" ref={main} tabIndex={-1} className={className}>
      <ErrorBoundary resetKey={pathname}>
        <Suspense fallback={<div className="night wrap page"><LoadingState /></div>}><Outlet /></Suspense>
      </ErrorBoundary>
    </main>
  );
};
