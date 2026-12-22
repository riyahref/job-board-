import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Icon } from '../../components/ui/Icon';
import { useAuth } from '../../app/providers/AuthProvider';
import { Card, Journey, Kpis, Spotlight } from '../../components/ui/Page';
import { EmptyState, ErrorState, LoadingState, StatusBadge } from '../../components/ui/StateViews';
import { apiRequest } from '../../services/api/client';
import { errorText, shortDate } from '../../services/format';
import type { Application, SkillProfileItem, UserProfile } from '../../types/api';
import { RecommendedJobs } from '../ai/RecommendedJobs';
import { useSavedJobs } from '../jobs/savedJobs';
import { InterviewRow } from '../interviews/InterviewRow';
import { upcomingOf, useInterviews } from '../interviews/useInterviews';
import { skillSummary, useResumeAnalysis } from './useResumeAnalysis';

const PROFILE_PARTS: Array<[string, (p: UserProfile) => unknown, string]> = [
  ['a headline', (p) => p.headline, '/candidate/profile'],
  ['your city', (p) => p.location?.city, '/candidate/profile'],
  ['a summary', (p) => p.bio, '/candidate/profile'],
  ['your skills', (p) => p.skills?.length, '/candidate/profile'],
  ['your experience', (p) => p.experience?.length, '/candidate/profile'],
  ['your education', (p) => p.education?.length, '/candidate/profile'],
  ['a resume', (p) => p.resumes?.length, '/candidate/resume'],
];

const Completeness: React.FC<{ profile: UserProfile }> = ({ profile }) => {
  const missing = PROFILE_PARTS.filter(([, read]) => !read(profile));
  const done = PROFILE_PARTS.length - missing.length;
  return (
    <Card title="Your details" icon="user">
      <p className="ui">{done} of {PROFILE_PARTS.length} parts filled in</p>
      <div className="ai-bar" aria-hidden="true"><span style={{ width: `${(done / PROFILE_PARTS.length) * 100}%` }} /></div>
      {missing.length === 0 ? (
        <p className="muted ui">Nothing is missing. Employers you apply to see all of it.</p>
      ) : (
        <p className="ui">
          Still to add:{' '}
          {missing.map(([label, , to], i) => <React.Fragment key={label}>{i > 0 && ', '}<Link to={to}>{label}</Link></React.Fragment>)}
        </p>
      )}
    </Card>
  );
};

const SkillChips: React.FC<{ title: string; skills: SkillProfileItem[]; found?: boolean }> = ({ title, skills, found }) =>
  skills.length === 0 ? null : (
    <div className="stack stack-tight">
      <h3>{title}</h3>
      <ul className="chips">
        {skills.slice(0, 8).map((s) => <li key={s.id} className={`chip ${found ? 'chip-found' : ''}`}>{s.name}</li>)}
        {skills.length > 8 && <li className="chip muted">{skills.length - 8} more</li>}
      </ul>
    </div>
  );

const ResumeInsight: React.FC<{ resumeId: string }> = ({ resumeId }) => {
  const { data: analysis, isLoading, error, refetch } = useResumeAnalysis(resumeId);
  const status = analysis?.processingStatus;
  const { shown, listed } = analysis ? skillSummary(analysis) : { shown: [], listed: [] };
  return (
    <Card
      title="What your resume shows"
      icon="spark"
      className="card-accent"
      action={status === 'COMPLETED' && <Link to={`/candidate/resume/analysis?resumeId=${resumeId}`}>Full analysis</Link>}
    >
      {isLoading && <LoadingState rows={1} />}
      {error && <ErrorState message={errorText(error)} onRetry={() => void refetch()} />}
      {analysis === null && <p className="ui">HireLens has not read your default resume yet. You decide when it does.</p>}
      {status === 'FAILED' && (
        <p className="ui">Your default resume could not be read. <Link to="/candidate/resume">Try again or replace it</Link></p>
      )}
      {status && !['COMPLETED', 'FAILED'].includes(status) && (
        <p className="ui" role="status">Your resume is being read. This usually takes a few seconds.</p>
      )}
      {status === 'COMPLETED' && (
        <div className="stack">
          <SkillChips title="Backed by your work" skills={shown} found />
          <SkillChips title="Named, without an example" skills={listed} />
          {listed.length > 0 && <p className="muted small">A line about where you used these makes them easier to believe.</p>}
          {shown.length + listed.length === 0 && <p className="ui">No skills were recognized in it.</p>}
          <p className="ui"><Link to="/candidate/career">Compare with a target role</Link></p>
        </div>
      )}
    </Card>
  );
};

export const CandidateDashboardPage: React.FC = () => {
  const { user } = useAuth();
  const profileQ = useQuery({
    queryKey: ['candidate-profile'],
    queryFn: () => apiRequest<{ profile: UserProfile }>('/candidates/profile'),
  });
  const appsQ = useQuery({
    queryKey: ['my-applications', 'recent'],
    queryFn: () => apiRequest<{ applications: Application[] }>('/applications/my?limit=5'),
  });
  const interviewsQ = useInterviews();

  const profile = profileQ.data?.data.profile;
  const apps = appsQ.data?.data.applications || [];
  const interviews = upcomingOf(interviewsQ.data?.data.interviews || []);
  const resume = profile?.resumes?.find((r) => r.isDefault) || profile?.resumes?.[0];
  const analysisQ = useResumeAnalysis(resume?._id);
  const saved = useSavedJobs(user?._id || '').ids.length;
  const filled = profile ? PROFILE_PARTS.filter(([, read]) => read(profile)).length : 0;
  const known = (ready: boolean, value: React.ReactNode) => (ready ? value : '–');

  return (
    <>
      <Spotlight
        eyebrow="Candidate workspace"
        title="Welcome back,"
        glow={profile?.name || user?.name}
        description={apps.length > 0 ? 'Here is where your applications stand and what to do next.' : 'HireLens reads your resume beside a job and shows what fits, what is missing and why.'}
        actions={<><Link to="/candidate/ats" className="btn btn-secondary"><Icon name="spark" size={16} />Check my resume</Link><Link to="/candidate/jobs" className="btn btn-primary"><Icon name="search" size={16} />Browse jobs</Link></>}
      >
        <Kpis items={[
          { label: 'Applications', icon: 'inbox', value: known(Boolean(appsQ.data), appsQ.data?.meta?.total ?? apps.length), to: '/candidate/applications', link: 'Follow them' },
          { label: 'Interviews to come', icon: 'calendar', value: known(Boolean(interviewsQ.data), interviews.length), to: '/candidate/applications', link: 'See your applications' },
          { label: 'Saved jobs', icon: 'bookmark', value: saved, to: '/candidate/saved-jobs', link: saved ? 'Read them again' : 'Find some' },
          { label: 'Profile', icon: 'user', value: known(Boolean(profile), `${filled}/${PROFILE_PARTS.length}`), to: '/candidate/profile', link: filled === PROFILE_PARTS.length ? 'Read it' : 'Complete it' },
        ]} />
      </Spotlight>
      {profile && appsQ.data && !(resume && analysisQ.isLoading) && (
        <Journey
          title="Your way to a first interview"
          steps={[
            { title: 'Upload your resume', text: 'A PDF. It stays private until you apply with it.', to: '/candidate/resume', isDone: Boolean(resume) },
            { title: 'Let HireLens read it', text: 'It finds your skills and the lines that prove them.', to: '/candidate/resume', isDone: analysisQ.data?.processingStatus === 'COMPLETED' },
            { title: 'Complete your profile', text: `${filled} of ${PROFILE_PARTS.length} parts are filled in.`, to: '/candidate/profile', isDone: filled === PROFILE_PARTS.length },
            { title: 'Apply for a job', text: 'Compare it with your resume first, then send it.', to: '/candidate/jobs', isDone: apps.length > 0 },
          ]}
        />
      )}
      <div className="split">
        <div className="stack">
          {profileQ.isLoading && <LoadingState message="Loading your dashboard..." />}
          {profileQ.error && <ErrorState message={errorText(profileQ.error)} onRetry={() => void profileQ.refetch()} />}
          {resume && <RecommendedJobs />}
          {profile && !resume && (
            <EmptyState
              icon="file"
              title="Start with your resume"
              description="Upload a PDF to apply with it and to see how it compares with open jobs."
              action={<Link to="/candidate/resume" className="btn btn-secondary"><Icon name="upload" size={16} />Upload a PDF</Link>}
            />
          )}

          <Card title="Recent applications" icon="inbox" action={apps.length > 0 && <Link to="/candidate/applications">See all {appsQ.data?.meta?.total}</Link>}>
            {appsQ.isLoading && <LoadingState rows={2} />}
            {appsQ.error && <ErrorState message={errorText(appsQ.error)} onRetry={() => void appsQ.refetch()} />}
            {appsQ.data && apps.length === 0 && (
              <p className="ui">You have not applied for a job yet. <Link to="/candidate/jobs">Find one that fits</Link></p>
            )}
            <ul className="list">
              {apps.map((app) => (
                <li key={app._id} className="ai-row">
                  <div>
                    <h3 className="record-title"><Link to={`/candidate/applications/${app._id}`}>{app.job?.title || 'Job no longer available'}</Link></h3>
                    <p className="muted ui">{app.company?.name} · Applied {shortDate(app.createdAt)}</p>
                  </div>
                  <StatusBadge status={app.status} />
                </li>
              ))}
            </ul>
          </Card>
        </div>

        <div className="stack">
          <Card title="What is next" icon="calendar" action={interviews.length > 2 && <Link to="/candidate/applications">See all</Link>}>
            {interviewsQ.isLoading && <LoadingState rows={1} />}
            {interviewsQ.error && <ErrorState message={errorText(interviewsQ.error)} onRetry={() => void interviewsQ.refetch()} />}
            {interviewsQ.data && interviews.length === 0 && (
              <p className="muted ui">No interviews planned. Employers schedule them, and you are told when they do.</p>
            )}
            <ul className="list">
              {interviews.slice(0, 2).map((iv) => <li key={iv._id}><InterviewRow interview={iv} who={iv.company?.name} /></li>)}
            </ul>
          </Card>
          {resume && <ResumeInsight resumeId={resume._id} />}
          {profile && <Completeness profile={profile} />}
        </div>
      </div>
    </>
  );
};
