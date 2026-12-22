import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Icon } from '../../components/ui/Icon';
import { canAnimate, useOnScreen } from '../../components/ui/motion';
import { RequirementBadge } from '../ai/AiComponents';
import type { RequirementStatus } from '../../types/api';

const ZOOM = 1.45;
/** How long the lens rests on a line while it moves by itself. */
const REST_MS = 3200;

interface Requirement {
  id: string;
  label: string;
  status: RequirementStatus;
  demonstrated: boolean;
  why: string;
}

/** An invented job and resume. The four answers are the ones the product gives. */
const REQUIREMENTS: Requirement[] = [
  { id: 'python', label: 'Python', status: 'matched', demonstrated: true, why: 'Shown at work, in a line about payment services.' },
  { id: 'postgres', label: 'PostgreSQL', status: 'matched', demonstrated: true, why: 'Shown at work, in a line about moving order history.' },
  { id: 'docker', label: 'Docker', status: 'matched', demonstrated: false, why: 'Only named in the skills list. Nothing shows it in use.' },
  { id: 'terraform', label: 'Terraform', status: 'missing', demonstrated: false, why: 'No line mentions it, so it is listed as not found. It is never guessed.' },
];

const Sheet: React.FC<{ active: string }> = ({ active }) => {
  const mark = (id: string, text: string) => <span data-line={id} className={active === id ? 'is-read' : undefined}>{text}</span>;
  return (
    <>
      <p className="sheet-name">Asha Rao</p>
      <p className="sheet-meta">Backend engineer, Pune</p>
      <p className="sheet-head">Experience</p>
      <p><strong>Senior engineer, Orbit Pay</strong></p>
      <p>Built {mark('python', 'Python')} services that settle card payments for small shops</p>
      <p>Moved three years of order history to {mark('postgres', 'PostgreSQL')} with no downtime</p>
      <p><strong>Engineer, Northwind Tools</strong></p>
      <p>Kept the parcel tracking API running through two holiday seasons</p>
      <p className="sheet-head">Skills</p>
      <p>Python, PostgreSQL, {mark('docker', 'Docker')}, Git</p>
    </>
  );
};

/** Choose what the job asks for, and the lens moves to the resume line that answers it. Until then it goes through them by itself. */
export const LensDemo: React.FC = () => {
  const [active, setActive] = useState('python');
  const [at, setAt] = useState<{ x: number; y: number; width: number } | null>(null);
  const [playing, setPlaying] = useState(canAnimate);
  const [figure, isOnScreen] = useOnScreen<HTMLElement>();
  const sheet = useRef<HTMLDivElement>(null);
  const moving = playing && isOnScreen;
  const current = REQUIREMENTS.find((r) => r.id === active)!;

  useLayoutEffect(() => {
    const measure = () => {
      const box = sheet.current?.getBoundingClientRect();
      const word = sheet.current?.querySelector(`.sheet-text [data-line="${active}"]`)?.getBoundingClientRect();
      if (!box) return;
      setAt((last) => (word
        ? { x: word.left - box.left + word.width / 2, y: word.top - box.top + word.height / 2, width: box.width }
        : last && { ...last, width: box.width }));
    };
    measure();
    void document.fonts?.ready.then(measure);
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [active]);

  useEffect(() => {
    if (!moving) return undefined;
    const timer = setTimeout(() => {
      setActive(REQUIREMENTS[(REQUIREMENTS.findIndex((r) => r.id === active) + 1) % REQUIREMENTS.length].id);
    }, REST_MS);
    return () => clearTimeout(timer);
  }, [moving, active]);

  const choose = (id: string) => {
    setPlaying(false);
    setActive(id);
  };
  const found = current.status !== 'missing';
  return (
    <figure className="lens-demo" data-reveal ref={figure} style={{ '--rest': `${REST_MS}ms` } as React.CSSProperties} aria-label="Example: a resume read beside a job">
      <div className="lens-ask">
        <p className="lens-title">The job asks for</p>
        <div className="lens-options" role="group" aria-label="What the job asks for">
          {REQUIREMENTS.map((r) => (
            <button key={r.id} type="button" aria-pressed={r.id === active} className={moving && r.id === active ? 'is-timed' : undefined} onClick={() => choose(r.id)}>
              <span>{r.label}</span>
              <RequirementBadge status={r.status} demonstrated={r.demonstrated} />
            </button>
          ))}
        </div>
        <p className="lens-why" aria-live={playing ? 'off' : 'polite'}>{current.why}</p>
      </div>
      <div className="lens-sheet paper" ref={sheet}>
        <div className="sheet-text"><Sheet active={active} /></div>
        {at && (
          <div className={`lens paper ${found ? '' : 'is-away'}`} aria-hidden="true" style={{ transform: `translate(${at.x}px, ${at.y}px) translate(-50%, -50%)` }}>
            {/* The same page again, larger, and moved so that the chosen word is in the middle of the ring. */}
            <div className="sheet-text" style={{ width: at.width, transform: `translate(${-at.x * ZOOM}px, ${-at.y * ZOOM}px) scale(${ZOOM})` }}><Sheet active={active} /></div>
          </div>
        )}
      </div>
      <figcaption>
        An example with an invented person and job.
        <button type="button" className="btn btn-quiet" onClick={() => setPlaying(!playing)}>
          <Icon name={playing ? 'pause' : 'play'} size={16} />{playing ? 'Pause' : 'Play'}
        </button>
      </figcaption>
    </figure>
  );
};
