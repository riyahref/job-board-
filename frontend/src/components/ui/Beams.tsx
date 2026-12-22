import React from 'react';

/* Light running along thin lines, behind the night parts of a page. */
const LINES = {
  hero: ['M1330 -10V120L1400 190V560', 'M700 -10V80L640 140V240', 'M-10 720H60L100 680V420L60 380V200', 'M1160 -10V30L1100 90H930'],
  panel: ['M1240 -10V90L1160 170V290', 'M1400 -10V200L1350 250V820', 'M-10 120H40L90 170V820'],
  /* Only in the margins, clear of the panels. */
  work: ['M1400 -10V200L1360 240V820', 'M-10 120H40L80 160V820'],
} as const;

export const Beams: React.FC<{ kind?: keyof typeof LINES }> = ({ kind = 'panel' }) => (
  <svg className="beams" viewBox="0 0 1440 800" preserveAspectRatio="xMidYMin slice" aria-hidden="true">
    {LINES[kind].map((d, i) => (
      <g key={d} style={{ '--i': i } as React.CSSProperties}>
        <path d={d} />
        <path d={d} pathLength={100} className="beam" />
      </g>
    ))}
  </svg>
);

/** The night sky behind a whole page of work: it stays in place while the glass panels scroll over it. */
export const Aurora: React.FC = () => <div className="aurora" aria-hidden="true"><Beams kind="work" /></div>;
