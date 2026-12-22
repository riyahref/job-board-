import React from 'react';
import { Icon, type IconName } from '../../components/ui/Icon';
import { CountUp, RingArc } from '../../components/ui/motion';
import { Card, Note } from '../../components/ui/Page';
import { CoverageBar, EvidenceList, RequirementBadge } from '../ai/AiComponents';
import type { AtsKeyword, AtsReport, AtsSection } from './atsApi';
import { SECTION_LABEL } from './sections';

const BAND = {
  strong: ['Strong match', 'badge-success'], fair: ['Fair match', 'badge-warning'], weak: ['Weak match', 'badge-danger'],
} as const;
const CHECK: Record<'pass' | 'warn' | 'fail', [IconName, string]> = { pass: ['check', 'Passed'], warn: ['info', 'Could be better'], fail: ['alert', 'Problem'] };

const Keywords: React.FC<{ title: string; items: AtsKeyword[] }> = ({ title, items }) =>
  items.length === 0 ? null : (
    <section>
      <h3>{title}</h3>
      <ul className="ai-list ai-list-wide">
        {items.map((k) => (
          <li key={k.label}>
            <div className="ai-row"><span>{k.label}</span><RequirementBadge status={k.status} demonstrated={k.demonstrated} /></div>
            {k.note && <small className="muted">{k.note}</small>}
            <EvidenceList evidence={k.evidence} />
          </li>
        ))}
      </ul>
    </section>
  );

export const AtsReportView: React.FC<{ report: AtsReport; children?: React.ReactNode }> = ({ report, children }) => {
  if (report.status !== 'scored') return <><Note tone="warning">{report.summary}</Note>{children}</>;
  const [band, tone] = BAND[report.band];
  // The order of the list stays: what is worth most comes first, so the section with the biggest gain leads.
  const sections = [...new Set(report.fixes.map((f) => f.section))] as AtsSection[];
  const count = (kind: string) => report.keywords.filter((k) => k.kind === kind);

  return (
    <>
      <section className="card ats-score" aria-label="Your ATS score" data-testid="ats-score">
        <div className="ats-ring">
          <strong className="score-lens"><RingArc value={report.score} /><span><CountUp value={report.score} /><small>/100</small></span></strong>
          <span className={`badge ${tone}`}>{band}</span>
        </div>
        <div className="stack">
          <div>
            <h2>{report.job_title}</h2>
            <p>{report.summary}</p>
          </div>
          <div className="grid-2">
            {report.parts.map((p) => (
              <CoverageBar key={p.key} label={`${p.label} (${Math.round(p.points)} of ${p.out_of})`} value={(p.points / p.out_of) * 100} note={p.note} />
            ))}
          </div>
        </div>
      </section>

      <Card title="What to change" icon="path">
        {sections.length === 0 ? <p className="ui">The rules found nothing to change for this job.</p> : (
          <div className="ats-sections">
            {sections.map((section) => (
              <section key={section}>
                <h3>{SECTION_LABEL[section]}</h3>
                <ul className="ai-list">
                  {report.fixes.filter((f) => f.section === section).map((f) => (
                    <li key={f.title}>
                      <div className="ai-row">
                        <strong className="ui">{f.title}</strong>
                        {f.gain >= 0.5 && <span className={`badge ${f.priority === 'high' ? 'badge-info' : ''}`}>up to +{Math.round(f.gain)}</span>}
                      </div>
                      <p className="muted ui">{f.detail}</p>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </Card>

      {children}

      <Card title="Keywords from the job" icon="search">
        <div className="ai-panel">
          <Keywords title="Required" items={count('required')} />
          <Keywords title="Nice to have" items={count('preferred')} />
        </div>
      </Card>

      <Card title="Checks of your file" icon="file">
        <ul className="ai-list ai-list-wide">
          {report.checks.map((c) => (
            <li key={c.label} className={`check-row is-${c.status}`}>
              <Icon name={CHECK[c.status][0]} size={18} />
              <div><strong className="ui">{c.label}<span className="sr-only">: {CHECK[c.status][1]}</span></strong><p className="muted ui">{c.detail}</p></div>
            </li>
          ))}
        </ul>
      </Card>
      {report.warnings.length > 0 && <p className="muted small">Notes: {report.warnings.join(' ')}</p>}
      <p className="muted small">{report.notice}</p>
    </>
  );
};
