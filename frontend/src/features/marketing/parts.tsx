import React from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../app/providers/AuthProvider';
import { roleHome } from '../../app/router/paths';
import { Beams } from '../../components/ui/Beams';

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
