import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MatchBreakdown, SkillProfilePanel } from '../features/ai/AiComponents';
import { CareerGapPage } from '../features/ai/CareerGapPage';
import { ModelAdvice, askFitExplanation } from '../features/ai/ModelAdvice';
import { SmartJobSearch } from '../features/ai/SmartJobSearch';
import { TalentSearchPage } from '../features/ai/TalentSearchPage';
import { analysisPollInterval, fetchMatch } from '../features/ai/aiApi';
import type { JobMatchResult, ResumeAnalysis } from '../types/api';

const dimension = { score: 60, weight: 0.5, applicable: true, matched: [], missing: [], evidence: [] };
const match: JobMatchResult = {
  _id: 'm1',
  evaluationStatus: 'scored',
  overallScore: 71.6,
  scoreVersion: '2',
  confidence: { level: 'medium', score: 0.7, factors: ['Experience dates could not be read.'] },
  dimensions: {
    required_skills: dimension,
    preferred_skills: { ...dimension, applicable: false },
    experience_relevance: dimension,
    project_relevance: dimension,
  },
  requirements: [
    {
      label: 'Python', kind: 'required', status: 'matched', demonstrated: true,
      evidence: [{ section: 'experience', text: 'Built Python services', matched_text: 'Python' }],
    },
    { label: 'Kafka', kind: 'required', status: 'missing', demonstrated: false, evidence: [], note: 'Not found in the resume.' },
  ],
  strengths: [], skillGaps: ['kafka'], recommendations: [], limitations: ['Not calibrated.'],
  explanation: '1 of 2 required skills found.', notice: 'Not a probability of being hired.', createdAt: '',
};

/** Answer fetch calls by path; a list is consumed in order, its last entry repeating. */
function mockApi(routes: Record<string, Array<[number, unknown]>>) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const path = String(input).replace('/api/v1', '');
    const key = Object.keys(routes).find((k) => path.startsWith(k));
    if (!key) throw new Error(`Unexpected request: ${path}`);
    const queue = routes[key];
    const [status, body] = queue.length > 1 ? queue.shift()! : queue[0];
    return new Response(JSON.stringify(body), { status });
  });
}
const ok = (data: unknown, meta?: unknown): [number, unknown] => [200, { success: true, data, meta }];
const page = (ui: React.ReactNode, url = '/') =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[url]}>{ui}</MemoryRouter>
    </QueryClientProvider>
  );

beforeEach(() => vi.restoreAllMocks());
afterEach(() => vi.useRealTimers());

describe('MatchBreakdown', () => {
  it('shows score, confidence, evidence, gaps and the notice', () => {
    render(<MatchBreakdown match={match} />);
    expect(screen.getByText('72/100')).toBeInTheDocument();
    expect(screen.getByText('medium confidence')).toBeInTheDocument();
    expect(screen.getByText(/Built Python services/)).toBeInTheDocument();
    expect(screen.getByText('Not found')).toBeInTheDocument();
    expect(screen.getByText('Not a probability of being hired.')).toBeInTheDocument();
    expect(screen.getAllByRole('progressbar')).toHaveLength(3); // the job has no preferred skills
  });

  it('never shows a number when there was not enough data', () => {
    render(<MatchBreakdown match={{ ...match, evaluationStatus: 'insufficient_data', overallScore: 0 }} />);
    expect(screen.getByText('Not enough information for a score')).toBeInTheDocument();
    expect(screen.queryByText(/\/100/)).not.toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });

  it('says when a result is outdated', () => {
    render(<MatchBreakdown match={{ ...match, isOutdated: true }} />);
    expect(screen.getByText(/Evaluate again to refresh/)).toBeInTheDocument();
  });
});

describe('SkillProfilePanel', () => {
  const base = { _id: 'a', resumeId: 'r', processingStatus: 'COMPLETED', parserVersion: '2', updatedAt: '' } as ResumeAnalysis;
  it('separates shown skills from listed ones', () => {
    const skill = (id: string, section: string) => ({
      id, name: id, category: 'language', technical: true, confidence: 0.9,
      evidence: [{ section, text: `${id} line`, matched_text: id }],
    });
    render(<SkillProfilePanel analysis={{ ...base, extractedData: { skill_profile: [skill('Go', 'project'), skill('Rust', 'skills')] } }} />);
    expect(screen.getByText('Shown in your experience or projects').parentElement).toHaveTextContent('Go');
    expect(screen.getByText('Mentioned, without an example').parentElement).toHaveTextContent('Rust');
  });
  it('asks for a new analysis when the stored one is old', () => {
    render(<SkillProfilePanel analysis={{ ...base, extractedData: {} }} />);
    expect(screen.getByText(/Analyze it again/)).toBeInTheDocument();
  });
});

describe('fetchMatch', () => {
  it('waits for processing and then returns the result', async () => {
    vi.useFakeTimers();
    mockApi({
      '/ai/matches': [[202, { success: true, data: { job: { _id: 'j1' } } }], ok({ match })],
      '/ai/processing/j1': [ok({ job: { status: 'PROCESSING' } }), ok({ job: { status: 'COMPLETED' } })],
    });
    const result = fetchMatch({ jobId: 'x' });
    await vi.runAllTimersAsync();
    expect((await result)._id).toBe('m1');
  });
  it('reports a failed evaluation', async () => {
    vi.useFakeTimers();
    mockApi({
      '/ai/matches': [[202, { success: true, data: { job: { _id: 'j1' } } }]],
      '/ai/processing/j1': [ok({ job: { status: 'FAILED' } })],
    });
    const outcome = fetchMatch({ jobId: 'x' }).catch((e: Error) => e.message);
    await vi.runAllTimersAsync();
    expect(await outcome).toMatch(/could not be completed/);
  });
  it('stops polling an analysis eventually', () => {
    expect(analysisPollInterval('QUEUED', 1)).toBe(1500);
    expect(analysisPollInterval('QUEUED', 12)).toBe(false);
    expect(analysisPollInterval('COMPLETED', 1)).toBe(false);
  });
});

describe('CareerGapPage', () => {
  const common = {
    '/ai/roles': [ok({ roles: [{ id: 'backend-developer', title: 'Backend Developer' }], notice: 'n' })] as Array<[number, unknown]>,
    '/candidates/resumes': [ok({ resumes: [] })] as Array<[number, unknown]>,
  };
  it('keeps evidence apart from recommendations', async () => {
    mockApi({
      ...common,
      '/ai/career-gap': [ok({
        analysis: {
          target: { type: 'role', title: 'Backend Developer', notice: 'Template, not statistics.' },
          evidence: [{ skill: 'SQL', kind: 'required', demonstrated: true, evidence: [] }],
          gaps: [{ skill: 'Docker', kind: 'preferred', type: 'not_found', recommendation: { action: 'Use Docker in a project.', reason: 'The target prefers Docker.' } }],
          summary: 'Your resume shows 1 of 1.', limitations: [],
        },
      })],
    });
    page(<CareerGapPage />, '/candidate/career?role=backend-developer');
    expect(await screen.findByText('Use Docker in a project.')).toBeInTheDocument();
    expect(screen.getByText('What your resume shows').parentElement).not.toHaveTextContent('Docker');
    expect(screen.getByText('Template, not statistics.')).toBeInTheDocument();
  });
  it('sends people without an analyzed resume to the resumes page', async () => {
    mockApi({ ...common, '/ai/career-gap': [[409, { message: 'Analyze this resume before running a gap analysis.' }]] });
    page(<CareerGapPage />, '/candidate/career?role=backend-developer');
    expect(await screen.findByRole('link', { name: 'Go to Resumes' })).toHaveAttribute('href', '/candidate/resume');
  });
});

describe('ModelAdvice', () => {
  const roles = (llmAvailable: boolean) => [ok({ roles: [], notice: '', llmAvailable })] as Array<[number, unknown]>;
  const box = <ModelAdvice title="Why" intro="Intro" action="Explain" ask={() => askFitExplanation('m1')} />;
  const answer = (explanation: object) => ({
    '/ai/roles': roles(true),
    '/ai/matches/m1/explanation': [ok({ explanation: { points: [], ...explanation } })] as Array<[number, unknown]>,
  });
  const agreeAndAsk = async () => {
    expect(await screen.findByRole('button', { name: 'Explain' })).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox', { name: /run by Groq/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Explain' }));
  };

  it('sends nothing before the person agrees, then shows the answer and where it came from', async () => {
    const fetchMock = mockApi(answer({ status: 'completed', points: [{ skill: 'Kafka', sentence: 'Your resume does not mention Kafka.' }] }));
    page(box);
    await screen.findByText('Intro');
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('explanation'))).toBe(false);
    await agreeAndAsk();
    expect(await screen.findByText('Your resume does not mention Kafka.')).toBeInTheDocument();
    expect(screen.getByText(/can be wrong/)).toBeInTheDocument();
    const call = fetchMock.mock.calls.find(([url]) => String(url).includes('explanation'))!;
    expect(JSON.parse(call[1]!.body as string)).toEqual({ consent: true });
  });

  it('says why there is no answer', async () => {
    mockApi(answer({ status: 'failed', reason: 'daily_limit' }));
    page(box);
    await agreeAndAsk();
    expect(await screen.findByText(/daily allowance/)).toBeInTheDocument();
  });

  it('shows nothing where no model is offered', async () => {
    const fetchMock = mockApi({ '/ai/roles': roles(false) });
    const { container } = page(box);
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });
});

describe('searches', () => {
  it('smart job search says when results are only close in meaning', async () => {
    mockApi({ '/jobs/smart-search': [ok({ mode: 'meaning', understanding: { requirements: [] }, results: [] })] });
    page(<SmartJobSearch />);
    fireEvent.change(screen.getByLabelText('Describe the job you want'), { target: { value: 'stop hackers' } });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    expect(await screen.findByText(/closest in meaning/)).toBeInTheDocument();
  });

  it('talent search explains results and the applicant-only limit', async () => {
    const fetchMock = mockApi({
      '/jobs/my/posted': [ok({ jobs: [] })],
      '/talent/search': [ok({
        understanding: { requirements: [{ label: 'Python', kind: 'required' }] },
        canSearchDiscoverable: false, notice: 'Relevance to this search only.',
        candidates: [{
          relationship: 'applicant', name: 'Asha', headline: null, relevance: 90,
          requirements: [{ label: 'Python', kind: 'required', status: 'implied', via: ['FastAPI'], demonstrated: true, evidence: [] }],
          applications: [{ _id: 'a1', status: 'pending', jobId: 'j', jobTitle: 'Backend' }],
        }],
      }, { total: 1, page: 1, limit: 10, totalPages: 1 })],
    });
    page(<TalentSearchPage />);
    expect(screen.getByRole('button', { name: 'Search' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Describe the skills you need'), { target: { value: 'python' } });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    expect(await screen.findByText('Asha')).toBeInTheDocument();
    expect(screen.getByText('Through FastAPI')).toBeInTheDocument();
    expect(screen.getByText(/Only your applicants are included/)).toBeInTheDocument();
    const call = fetchMock.mock.calls.find(([url]) => String(url).includes('/talent/search'))!;
    expect(JSON.parse(call[1]!.body as string)).toMatchObject({ query: 'python', scope: 'all', page: 1 });
  });

  it('talent search says when some resumes were not searched', async () => {
    mockApi({
      '/jobs/my/posted': [ok({ jobs: [] })],
      '/talent/search': [ok(
        { understanding: { requirements: [], filters: {}, textTerms: [] }, candidates: [], canSearchDiscoverable: true, notice: '' },
        { total: 0, page: 1, limit: 10, totalPages: 0, truncated: false, notSearchable: 2 }
      )],
    });
    page(<TalentSearchPage />);
    fireEvent.change(screen.getByLabelText('Describe the skills you need'), { target: { value: 'python' } });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    expect(await screen.findByText(/2 resumes were not searched/)).toBeInTheDocument();
  });

  it('smart job search shows errors and allows a retry', async () => {
    mockApi({ '/jobs/smart-search': [[503, { message: 'Search is down.' }], ok({ mode: 'keyword', understanding: null, results: [] })] });
    page(<SmartJobSearch />);
    fireEvent.change(screen.getByLabelText('Describe the job you want'), { target: { value: 'go' } });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(screen.getByText('No jobs found')).toBeInTheDocument());
  });
});
