import React from 'react';
import { Icon } from '../../components/ui/Icon';
import { CountUp, RingArc } from '../../components/ui/motion';
import { StatusBadge } from '../../components/ui/StateViews';
import { RequirementBadge } from '../ai/AiComponents';
import type { RequirementStatus } from '../../types/api';

/* Invented people and jobs, drawn with the product's own badges. The figure says it is an example. */

const REQUIREMENTS: Array<[string, RequirementStatus, boolean]> = [
  ['Python', 'matched', true],
  ['PostgreSQL', 'matched', true],
  ['Docker', 'matched', false],
  ['Terraform', 'missing', false],
];

const APPLICANTS: Array<[string, string]> = [['Asha Rao', 'shortlisted'], ['Dev Malhotra', 'reviewed'], ['Mira Kapoor', 'pending']];

/** Three panels of the product, one in front of the other: a resume, an applicant list and a match. */
export const HeroVisual: React.FC = () => (
  <figure className="hero-visual" aria-label="Example: a resume compared with a job in HireLens">
    <div className="panel panel-back" aria-hidden="true">
      <p className="panel-title"><Icon name="file" size={16} />asha-rao-backend.pdf</p>
      <div className="panel-lines">
        <span /><span /><span className="is-found" /><span /><span className="is-found" /><span />
      </div>
    </div>

    <div className="panel panel-mid" aria-hidden="true">
      <p className="panel-title"><Icon name="inbox" size={16} />Applicants · Backend engineer</p>
      <ul className="panel-list">
        {APPLICANTS.map(([name, status]) => <li key={name}><span>{name}</span><StatusBadge status={status} /></li>)}
      </ul>
    </div>

    <div className="panel panel-front">
      <div className="panel-head">
        <p className="panel-title"><Icon name="spark" size={16} />Match · Backend engineer</p>
        <span className="badge">Example</span>
      </div>
      <div className="panel-score">
        <span className="ring" aria-hidden="true"><RingArc value={72} /><strong><CountUp value={72} /></strong></span>
        <div>
          <p className="panel-strong">2 of 3 required skills found</p>
          <p className="panel-muted">Both with examples from work. Medium confidence.</p>
        </div>
      </div>
      <ul className="panel-reqs" aria-label="What the job asks for">
        {REQUIREMENTS.map(([label, status, demonstrated], i) => (
          <li key={label} style={{ '--i': i } as React.CSSProperties}><span>{label}</span><RequirementBadge status={status} demonstrated={demonstrated} /></li>
        ))}
      </ul>
      <p className="panel-quote">
        <span className="panel-muted">Experience:</span> “Built <mark>Python</mark> services that settle card payments”
      </p>
      <p className="panel-foot">Decision support only · People decide</p>
    </div>
    <figcaption className="sr-only">An example with an invented person and job.</figcaption>
  </figure>
);
