import React from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../app/providers/AuthProvider';
import { roleHome } from '../../app/router/paths';

/* Light running along thin lines, behind the night parts of a page. The lines keep to the margins, clear of the text. */
const LINES = {
  hero: ['M1330 -10V120L1400 190V560', 'M700 -10V80L640 140V240', 'M-10 720H60L100 680V420L60 380V200', 'M1160 -10V30L1100 90H930'],
  panel: ['M1240 -10V90L1160 170V290', 'M1400 -10V200L1350 250V820', 'M-10 120H40L90 170V820'],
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

/** A section statement: an eyebrow, a heading with one phrase in the gradient, and an optional line under it. */
export const Statement: React.FC<{ id?: string; eyebrow?: string; before: string; glow: string; after?: string; text?: string }> = ({
  id, eyebrow, before, glow, after, text,
}) => (
  <div className="statement" data-reveal>
    {eyebrow && <span className="eyebrow">{eyebrow}</span>}
    <h2 id={id}>{before} <span className="glow-word">{glow}</span>{after && ` ${after}`}</h2>
    {text && <p className="lede">{text}</p>}
  </div>
);

const ROLES = ['Candidate', 'Recruiter', 'Admin'];
/** Taken from the API's own rules (src/routes). */
const RULES: Array<[string, string[]]> = [
  ['Open a resume', ['Own', 'Applicants', 'Yes']],
  ['Change an application', ['Withdraw', 'Yes', 'Yes']],
  ['Write private notes', ['No', 'Yes', 'Yes']],
  ['Verify companies, moderate jobs', ['No', 'No', 'Yes']],
  ['Read the audit log', ['No', 'No', 'Yes']],
];

export const AccessMatrix: React.FC = () => (
  <table className="matrix">
    <caption className="sr-only">Who can do what in HireLens</caption>
    <thead><tr><th scope="col"><span className="sr-only">Action</span></th>{ROLES.map((r) => <th key={r} scope="col">{r}</th>)}</tr></thead>
    <tbody>
      {RULES.map(([action, cells]) => (
        <tr key={action}>
          <th scope="row">{action}</th>
          {cells.map((c, i) => <td key={ROLES[i]} className={c === 'No' ? 'is-no' : 'is-yes'}>{c}</td>)}
        </tr>
      ))}
    </tbody>
  </table>
);

/** The last section of a marketing page. */
export const Closing: React.FC<{ title: string }> = ({ title }) => {
  const { user } = useAuth();
  return (
    <section className="wrap section">
      <div className="closing night backdrop has-beams" data-reveal>
        <Beams />
        <h2>{title}</h2>
        <div className="row">
          {user ? (
            <Link to={roleHome(user.role)} className="btn btn-primary btn-lg">Go to your dashboard</Link>
          ) : (
            <>
              <Link to="/register?role=candidate" className="btn btn-primary btn-lg">Upload your resume</Link>
              <Link to="/register?role=company" className="btn btn-secondary btn-lg">Post a job</Link>
            </>
          )}
        </div>
      </div>
    </section>
  );
};
