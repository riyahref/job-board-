import React, { useId, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { apiRequest } from '../../services/api/client';
import { errorText } from '../../services/format';
import { Message } from '../../components/ui/Controls';

export const rolesQuery = {
  queryKey: ['ai-roles'],
  queryFn: () =>
    apiRequest<{ roles: { id: string; title: string }[]; notice: string; llmAvailable?: boolean }>('/ai/roles'),
  staleTime: 5 * 60_000,
};

interface ModelAnswer {
  status: 'completed' | 'failed' | 'skipped';
  reason?: string | null;
  summary?: string | null;
  points: Array<{ skill: string; text: string }>;
}

const FAILURES: Record<string, string> = {
  daily_limit: 'The free daily allowance for the language model is used up. Try again tomorrow.',
  minute_limit: 'Many people are asking right now. Try again in a minute.',
  busy: 'Many people are asking right now. Try again in a minute.',
  cooling_down: 'The language model is taking a short break after errors. Try again in a few minutes.',
  rate_limited: 'Many people are asking right now. Try again in a minute.',
  nothing_verified: 'The answer named things the comparison did not find, so none of it is shown.',
  no_gaps: 'There are no gaps to advise on.',
};

export const modelProblem = (reason?: string | null) =>
  (reason && FAILURES[reason]) || 'The language model gave no usable answer. Try again later.';

/**
 * An answer worded by an outside language model. The person agrees each time, after reading what is sent.
 * Shows nothing where the server does not offer a model. Give it a `key` that changes with what is asked about.
 */
export const ModelAdvice: React.FC<{ title: string; intro: string; action: string; ask: () => Promise<ModelAnswer>; className?: string }> = ({
  title, intro, action, ask, className = '',
}) => {
  const [agreed, setAgreed] = useState(false);
  const titleId = useId();
  const offered = useQuery(rolesQuery).data?.data.llmAvailable === true;
  const request = useMutation({ mutationFn: ask });
  if (!offered) return null;

  const answer = request.data;
  return (
    <section className={`stack stack-tight ${className}`} aria-labelledby={titleId}>
      <h3 id={titleId}>{title}</h3>
      {answer?.status !== 'completed' && (
        <>
          <p className="ui">{intro}</p>
          <label className="check ui">
            <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
            <span>
              Send the job or role title, these skill names and whether each was found to a language model run by Groq.
              Your name, contact details and the text of your resume are not sent.
            </span>
          </label>
          <div>
            <button type="button" className="btn btn-secondary" disabled={!agreed || request.isPending} onClick={() => request.mutate()}>
              {request.isPending ? 'Writing...' : action}
            </button>
          </div>
        </>
      )}
      <div aria-live="polite" className="stack stack-tight">
        {request.error && <Message value={{ ok: false, text: errorText(request.error) }} />}
        {answer && answer.status !== 'completed' && (
          <Message value={{ ok: false, text: modelProblem(answer.reason) }} />
        )}
        {answer?.status === 'completed' && (
          <>
            {answer.summary && <p className="ui">{answer.summary}</p>}
            <ul className="ai-list">
              {answer.points.map((p) => <li key={p.skill}><strong className="ui">{p.skill}</strong><p className="ui">{p.text}</p></li>)}
            </ul>
            <p className="muted small">Worded by a language model from the comparison above. It does not change the estimate and can be wrong.</p>
          </>
        )}
      </div>
    </section>
  );
};

type Raw = { status: ModelAnswer['status']; reason?: string | null };
const post = <T,>(path: string, body: object) =>
  apiRequest<T>(path, { method: 'POST', body: JSON.stringify({ ...body, consent: true }) });

export async function askCareerAdvice(target: { jobId?: string; role?: string; resumeId?: string }): Promise<ModelAnswer> {
  const { data } = await post<{ advice: Raw & { summary?: string | null; steps: Array<{ skill: string; advice: string }> } }>('/ai/career-advice', target);
  const { steps, ...advice } = data.advice;
  return { ...advice, points: steps.map((s) => ({ skill: s.skill, text: s.advice })) };
}

export async function askFitExplanation(matchId: string): Promise<ModelAnswer> {
  const { data } = await post<{ explanation: Raw & { points: Array<{ skill: string; sentence: string }> } }>(`/ai/matches/${matchId}/explanation`, {});
  const { points, ...explanation } = data.explanation;
  return { ...explanation, points: points.map((p) => ({ skill: p.skill, text: p.sentence })) };
}
