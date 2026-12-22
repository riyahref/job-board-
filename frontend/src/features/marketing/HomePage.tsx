import React from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../app/providers/AuthProvider';
import { roleHome } from '../../app/router/paths';
import { Icon, type IconName } from '../../components/ui/Icon';
import { useScrollReveal } from '../../components/ui/motion';
import { useTitle } from '../../components/ui/Page';
import '../../styles/marketing.css';
import { HeroVisual } from './HeroVisual';
import { LensDemo } from './LensDemo';
import { ProductPreview } from './ProductPreview';
import { DemoEntry } from '../auth/DemoEntry';
import { Beams } from '../../components/ui/Beams';
import { AccessMatrix, Closing, Statement } from './parts';

const CAPABILITIES: Array<[IconName, string]> = [
  ['eye', 'Evidence for every match'],
  ['layers', 'Skills read by fixed rules'],
  ['lock', 'Private resume links that expire'],
  ['users', 'A workspace for each role'],
];

const STEPS = [
  ['Read', 'Text is taken from the PDF resume. Skills, positions and projects are recognized in it, each with the line it came from.'],
  ['Compare', 'Each requirement of the job is looked up in the resume: found, shown only in a list, related, or not found.'],
  ['Explain', 'The estimate comes with its parts, its confidence and its evidence. With too little to go on, there is no number.'],
  ['Decide', 'Candidates choose where to apply. Recruiters choose whom to meet. The AI cannot reject or shortlist anyone.'],
];

const USE_CASES: Array<{ id?: string; icon: IconName; title: string; text: string; points: string[]; cta: [string, string] }> = [
  {
    id: 'candidates', icon: 'user', title: 'Candidates', text: 'Apply knowing what your resume already says, and what it leaves out.',
    points: ['See which requirements a job shares with your resume', 'Follow every application, from sent to decided', 'Keep several resumes and choose one per job', 'Get interview times in your own time zone'],
    cta: ['/register?role=candidate', 'Create a candidate profile'],
  },
  {
    id: 'recruiters', icon: 'briefcase', title: 'Recruiters', text: 'Spend your time on reading people, not on searching through files.',
    points: ['Post a job and see which skills it is understood to ask for', 'Read each applicant with the evidence beside the estimate', 'Search by skill in your own words', 'Keep private notes and plan interviews'],
    cta: ['/register?role=company', 'Create a recruiter account'],
  },
  {
    icon: 'shield', title: 'Administrators', text: 'Keep the marketplace honest, with every change on the record.',
    points: ['Verify companies before candidates trust them', 'Take a job offline with a reason the company sees', 'Block and restore accounts', 'Read an audit log that cannot be changed'],
    cta: ['/about#privacy', 'How data is handled'],
  },
];

const FEATURES: Array<[IconName, string, string]> = [
  ['file', 'AI resume intelligence', 'Reads skills, positions and projects from a PDF, and separates skills with an example from skills that are only named.'],
  ['spark', 'Explainable job compatibility', 'An estimate with its parts, its confidence and its evidence. No number when there is too little to go on.'],
  ['path', 'Skill gap insights', 'Compares a resume with a job or a role, and suggests what to learn or to write down.'],
  ['search', 'Talent discovery', 'Verified companies can search candidates who chose to be found, and their own applicants.'],
  ['layers', 'ATS check for any job', 'Paste a job description from anywhere. See a score, the missing keywords and what to change in each section.'],
  ['inbox', 'Applicants and interviews', 'Statuses, private notes, resumes and interview times in one place, shown in everyone’s own time zone.'],
];

const PRINCIPLES = [
  ['People decide', 'The AI cannot reject, shortlist or message anyone. Only a person can change the status of an application.'],
  ['Every answer has a source', 'A skill counts because of a line in the resume, and you can open that line.'],
  ['Unknown stays unknown', 'What was not found is called not found. The person may still have the skill; the text just does not say so.'],
  ['Being found is a choice', 'Nobody appears in talent search outside the jobs they applied for unless they turn it on.'],
];

/** The place of an item in its group: later ones follow a moment after. */
const order = (i: number) => ({ '--i': i }) as React.CSSProperties;

/** Where the pointer is over the opening, from -1 to 1. The panels follow it a little, the nearest one most. */
const lean = (e: React.PointerEvent<HTMLElement>) => {
  if (e.pointerType !== 'mouse') return;
  const box = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty('--lean-x', (((e.clientX - box.left) / box.width) * 2 - 1).toFixed(3));
  e.currentTarget.style.setProperty('--lean-y', (((e.clientY - box.top) / box.height) * 2 - 1).toFixed(3));
};

/** A soft light under the pointer on the cell it is over. */
const light = (e: React.PointerEvent<HTMLElement>) => {
  const cell = (e.target as Element).closest<HTMLElement>('.bento-cell, .case');
  if (!cell) return;
  const box = cell.getBoundingClientRect();
  cell.style.setProperty('--light-x', `${e.clientX - box.left}px`);
  cell.style.setProperty('--light-y', `${e.clientY - box.top}px`);
};

export const HomePage: React.FC = () => {
  useTitle('');
  const { user } = useAuth();
  const page = useScrollReveal<HTMLDivElement>();
  return (
    <div className="landing" ref={page}>
      <div className="night backdrop has-beams">
        <Beams kind="hero" />
        <section className="hero hero-opening wrap" onPointerMove={lean}>
          <div className="hero-text">
            <Link to="/product" className="pill"><Icon name="spark" size={16} />Resume and job intelligence, with evidence<Icon name="arrow" size={14} /></Link>
            <h1><span>Find the Right Opportunity.</span> <span>Discover the <span className="glow-word">Right Talent.</span></span></h1>
            <p className="lede">HireLens reads a resume beside a job and shows the line behind every match, so candidates and recruiters decide with the evidence in front of them.</p>
            <div className="row">
              {user ? (
                <Link to={roleHome(user.role)} className="btn btn-primary btn-lg">Go to your dashboard</Link>
              ) : (
                <>
                  <Link to="/register?role=candidate" className="btn btn-primary btn-lg">Find a job</Link>
                  <Link to="/register?role=company" className="btn btn-secondary btn-lg">Hire someone</Link>
                </>
              )}
            </div>
            <DemoEntry />
          </div>
          <HeroVisual />
        </section>
        <ul className="wrap capabilities" aria-label="What HireLens does">
          {CAPABILITIES.map(([icon, text], i) => <li key={text} data-reveal style={order(i)}><Icon name={icon} />{text}</li>)}
        </ul>

        <section className="wrap section workflow" id="how">
          <div className="workflow-text">
            <Statement eyebrow="How it works" before="Built to" glow="explain" after="every match" />
            <ol className="stepper">
              {STEPS.map(([title, text], i) => <li key={title} data-reveal style={order(i)}><h3>{title}</h3><p>{text}</p></li>)}
            </ol>
          </div>
          <LensDemo />
        </section>
      </div>

      <section className="wrap section" id="product">
        <Statement eyebrow="The product" before="The screens you" glow="work in" text="Real HireLens components with example data. Choose a screen to see what each person works with." />
        <ProductPreview />
      </section>

      <section className="wrap section" aria-labelledby="use-cases">
        <Statement id="use-cases" eyebrow="Use cases" before="One product," glow="three workspaces" />
        <div className="cases" onPointerMove={light}>
          {USE_CASES.map(({ id, icon, title, text, points, cta: [to, label] }, i) => (
            <section key={title} id={id} className="case" data-reveal style={order(i)} aria-label={`For ${title.toLowerCase()}`}>
              <div className="case-head"><h3>For {title.toLowerCase()}</h3><span className="icon-tile"><Icon name={icon} /></span></div>
              <p className="case-text">{text}</p>
              <ul>{points.map((p) => <li key={p}>{p}</li>)}</ul>
              <Link to={to} className="case-link">{label}<Icon name="arrow" size={16} /></Link>
            </section>
          ))}
        </div>
        <dl className="feature-list">
          {FEATURES.map(([icon, title, text], i) => <div key={title} data-reveal style={order(i % 3)}><dt><Icon name={icon} />{title}</dt><dd>{text}</dd></div>)}
        </dl>
      </section>

      <section className="night backdrop has-beams trust" id="responsible-ai" aria-labelledby="trust-title">
        <Beams />
        <div className="wrap section">
          <Statement id="trust-title" eyebrow="Trust and security" before="The AI reads." glow="People decide." text="Hiring changes lives, so the limits are part of the product." />
          <div className="bento" onPointerMove={light}>
            <div className="bento-cell bento-wide" data-reveal>
              <h3>Role-based access</h3>
              <p>Every request is checked against the account that sent it. Each role sees its own workspace.</p>
              <AccessMatrix />
            </div>
            <div className="bento-cell" data-reveal style={order(1)}>
              <h3>Resumes stay private</h3>
              <p>Files are never public. The candidate and the employers they apply to open them through signed links.</p>
              <p className="link-chip"><Icon name="lock" size={16} />Resume link<span>expires in 5 minutes</span></p>
            </div>
            {PRINCIPLES.map(([title, text], i) => <div key={title} className="bento-cell" data-reveal style={order(i % 3)}><h3>{title}</h3><p>{text}</p></div>)}
          </div>
          <p className="trust-more"><Link to="/product#ai">What the AI does, and does not do</Link></p>
        </div>
      </section>

      <Closing title="Start with one resume or one job." />
    </div>
  );
};
