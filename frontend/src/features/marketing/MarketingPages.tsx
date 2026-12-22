import React from 'react';
import { Icon, type IconName } from '../../components/ui/Icon';
import { useScrollReveal } from '../../components/ui/motion';
import { useTitle } from '../../components/ui/Page';
import '../../styles/marketing.css';
import { Beams } from '../../components/ui/Beams';
import { AccessMatrix, Closing, Statement } from './parts';
import { ProductPreview } from './ProductPreview';

const Definitions: React.FC<{ items: Array<[IconName, string, string]> }> = ({ items }) => (
  <dl className="feature-list">{items.map(([icon, title, text]) => <div key={title} data-reveal><dt><Icon name={icon} />{title}</dt><dd>{text}</dd></div>)}</dl>
);

/** The night opening of a page for visitors that is not the home page. */
const PageHero: React.FC<{ eyebrow: string; before: string; glow: string; lede: string }> = ({ eyebrow, before, glow, lede }) => (
  <div className="night backdrop has-beams">
    <Beams />
    <section className="hero hero-opening hero-short wrap">
      <div className="hero-text">
        <span className="eyebrow">{eyebrow}</span>
        <h1>{before} <span className="glow-word">{glow}</span></h1>
        <p className="lede">{lede}</p>
      </div>
    </section>
  </div>
);

/** Statements in a grid of night cells. */
const Bento: React.FC<{ items: Array<[string, string]>; children?: React.ReactNode }> = ({ items, children }) => (
  <div className="bento">
    {children}
    {items.map(([title, text], i) => <div key={title} className="bento-cell" data-reveal style={{ '--i': i % 3 } as React.CSSProperties}><h3>{title}</h3><p>{text}</p></div>)}
  </div>
);

export const ProductPage: React.FC = () => {
  useTitle('Product');
  const page = useScrollReveal<HTMLDivElement>();
  return (
    <div className="landing" ref={page}>
      <PageHero eyebrow="Product" before="A resume and a job," glow="read side by side." lede="One place for finding a job, applying, reviewing applicants and planning interviews." />

      <section className="wrap section">
        <Statement before="The screens you" glow="work in" text="Real HireLens components with example data." />
        <ProductPreview />
      </section>

      <section className="wrap section">
        <div className="two-up">
          <div>
            <Statement eyebrow="Candidates" before="What candidates" glow="can do" />
            <Definitions items={[
              ['search', 'Search', 'Filter by title, skill, city, job type, level, salary and remote work, or describe the job in a sentence.'],
              ['spark', 'Compare', 'Evaluate a resume against a job before applying, and see what it shows, names or leaves out.'],
              ['path', 'Improve', 'Compare with a target role and get suggestions for what to learn or to write down.'],
              ['inbox', 'Apply and follow', 'Send a saved resume or a new PDF. Each change of status is dated, and you can withdraw.'],
            ]} />
          </div>
          <div>
            <Statement eyebrow="Recruiters" before="What recruiters" glow="can do" />
            <Definitions items={[
              ['briefcase', 'Post', 'Write a job as a draft, publish it, and pause or close it at any time.'],
              ['eye', 'Review', 'Open the resume, the cover letter and the evidence. Set the status and keep private notes.'],
              ['users', 'Discover', 'Search your applicants by skill. Verified companies also reach candidates who chose to be found.'],
              ['calendar', 'Meet', 'Plan video, phone or on-site interviews. Candidates are told about every change.'],
            ]} />
          </div>
        </div>
      </section>

      <section className="night backdrop has-beams trust" id="ai" aria-labelledby="ai-title">
        <Beams />
        <div className="wrap section">
          <Statement id="ai-title" eyebrow="Responsible AI" before="What the AI does," glow="and does not do" text="It is decision support. It reads text and shows its work." />
          <Bento items={[
            ['It reads', 'Text is taken from the PDF, and skills, positions and projects are recognized in it by fixed rules.'],
            ['It compares', 'Each requirement of the job is looked up in the resume. Related skills are shown as related, not as a match.'],
            ['It estimates', 'The score sums up what was found. It is not the probability of being hired, and it comes with a level of confidence.'],
            ['It does not decide', 'It cannot reject, shortlist or contact anyone. Applications change only when a person changes them.'],
            ['It makes mistakes', 'It can miss a skill written in an unusual way or misread a layout. Read the resume before you decide.'],
            ['It does not know people', 'It compares texts. How well someone works is not written in either of them.'],
          ]} />
        </div>
      </section>

      <Closing title="Try it with your own resume." />
    </div>
  );
};

export const AboutPage: React.FC = () => {
  useTitle('About');
  const page = useScrollReveal<HTMLDivElement>();
  return (
    <div className="landing" ref={page}>
      <PageHero eyebrow="About" before="Hiring should be" glow="possible to explain." lede="A number alone helps nobody. HireLens shows what it is made of." />

      <section className="wrap section about">
        <span className="eyebrow">Why HireLens exists</span>
        <p>
          Candidates often send an application and never learn how it was read. Recruiters often face more resumes than they can
          read well. Tools that rank people quietly make both problems worse.
        </p>
        <p>
          HireLens takes the other way. It reads the resume and the job, puts the matching lines next to each other and says
          what it could not find. The candidate sees this before applying, and the recruiter sees it while reviewing.
        </p>
        <p className="about-end">What happens next is up to them.</p>
      </section>

      <section className="night backdrop has-beams trust" id="privacy" aria-labelledby="privacy-title">
        <Beams />
        <div className="wrap section">
          <Statement id="privacy-title" eyebrow="Privacy" before="How data" glow="is handled" text="What the product does today, in plain words." />
          <Bento items={[
            ['Resumes', 'Stored privately. A link to open one works for a few minutes. The candidate, the employers they applied to and HireLens administrators can ask for it.'],
            ['Analysis', 'A saved resume is analyzed when its owner asks. A resume sent with an application is analyzed for that employer. Fixed rules do this inside HireLens. A language model run by Groq reads job posts, and gets a candidate’s skill names only when they agree. The ATS check can also send lines of a resume, without name and contact details, after a separate question each time.'],
            ['Talent search', 'Off until a candidate turns it on. Companies then see a name, a headline and skills, not contact details or the file.'],
            ['Recruiter notes', 'Only the company that wrote them and administrators can read them.'],
            ['Deleting', 'Candidates can withdraw an application, delete a resume or delete their whole account in the product.'],
            ['Company checks', 'Administrators verify companies. A company without the “Verified” mark has not been checked yet.'],
          ]}>
            <div className="bento-cell bento-full" data-reveal>
              <h3>Who can do what</h3>
              <p>Every request is checked against the role of the account that sent it.</p>
              <AccessMatrix />
            </div>
          </Bento>
        </div>
      </section>
    </div>
  );
};
