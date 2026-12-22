import React, { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Icon } from '../../components/ui/Icon';
import { Message } from '../../components/ui/Controls';
import { Card } from '../../components/ui/Page';
import { toast } from '../../components/ui/Toasts';
import { errorText, plural } from '../../services/format';
import { modelProblem, rolesQuery } from '../ai/ModelAdvice';
import { askAdvice, type AtsInput } from './atsApi';
import { SECTION_LABEL } from './sections';

/** What stands in brackets is a question to the person, so it is made to stand out. */
const WithQuestions: React.FC<{ text: string }> = ({ text }) => (
  <>{text.split(/(\[[^\]]+\])/).map((part, i) => (part.startsWith('[') ? <mark key={i} className="ask-you">{part}</mark> : part))}</>
);

/** Section advice and better lines by a language model. Shows nothing where the server does not offer one. */
export const AtsAdvicePanel: React.FC<{ input: AtsInput }> = ({ input }) => {
  const [agreed, setAgreed] = useState(false);
  const offered = useQuery(rolesQuery).data?.data.llmAvailable === true;
  const request = useMutation({ mutationFn: () => askAdvice(input) });
  if (!offered) return null;

  const advice = request.data;
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast('Copied. Fill in the brackets before you use it.');
    } catch {
      toast('Your browser did not allow copying. Select the text instead.');
    }
  };

  return (
    <Card title="Improve it section by section" icon="spark" className="card-accent">
      <div className="stack">
        {advice?.status !== 'completed' && (
          <>
            <p className="ui">A language model reads your lines beside this job, says what to change in each section and writes stronger versions of your weakest lines.</p>
            <label className="check ui">
              <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
              <span>
                Send the lines about my work, my skills and this job description to a language model run by Groq. My name, email
                address and phone number are taken out first; names of employers and projects stay in.
              </span>
            </label>
            <div>
              <button type="button" className="btn btn-primary" disabled={!agreed || request.isPending} onClick={() => request.mutate()}>
                <Icon name="spark" size={16} />{request.isPending ? 'Reading your resume...' : 'Suggest improvements'}
              </button>
            </div>
          </>
        )}
        <div aria-live="polite" className="stack">
          {request.error && <Message value={{ ok: false, text: errorText(request.error) }} />}
          {advice && advice.status !== 'completed' && <Message value={{ ok: false, text: modelProblem(advice.reason) }} />}
          {advice?.status === 'completed' && (
            <>
              {advice.sections.length > 0 && (
                <ul className="ai-list">
                  {advice.sections.map((s) => (
                    <li key={s.section}><strong className="ui">{SECTION_LABEL[s.section]}</strong><p className="ui">{s.advice}</p></li>
                  ))}
                </ul>
              )}
              {advice.rewrites.length > 0 && (
                <section className="stack" aria-labelledby="better-lines">
                  <h3 id="better-lines" className="label-title">Stronger versions of your lines</h3>
                  {advice.rewrites.map((r) => (
                    <article key={r.before} className="rewrite" aria-label={r.context || SECTION_LABEL[r.section]}>
                      <p className="muted small">{r.context || SECTION_LABEL[r.section]}</p>
                      <p className="ui rewrite-before"><span className="sr-only">Before: </span>{r.before}</p>
                      <p className="rewrite-after"><span className="sr-only">After: </span><WithQuestions text={r.after} /></p>
                      <div className="ai-row rewrite-end">
                        <p className="muted small">
                          {r.reason}
                          {r.new_words.length > 0 && <> <strong>Check that this is true: {r.new_words.join(', ')}.</strong></>}
                        </p>
                        <button type="button" className="btn btn-quiet" aria-label={`Copy: ${r.after}`} onClick={() => void copy(r.after)}><Icon name="layers" size={16} />Copy</button>
                      </div>
                    </article>
                  ))}
                </section>
              )}
              {advice.extra_requirements.length > 0 && (
                <section>
                  <h3 className="label-title">The job also asks for</h3>
                  <ul className="ai-list">
                    {advice.extra_requirements.map((e) => (
                      <li key={e.name}>
                        <div className="ai-row">
                          <span>{e.name}</span>
                          <span className={`badge ${e.in_resume ? 'badge-success' : 'badge-warning'}`}>{e.in_resume ? 'In your resume' : 'Not in your resume'}</span>
                        </div>
                        <small className="muted">“{e.quote}”</small>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              <p className="muted small">
                Written by a language model and checked against your resume and the job.
                {advice.dropped_count > 0 && ` ${plural(advice.dropped_count, 'suggestion')} left out, because your resume or the job did not support ${advice.dropped_count === 1 ? 'it' : 'them'}.`}
                {' '}It can still be wrong, and it does not change your score.
              </p>
            </>
          )}
        </div>
      </div>
    </Card>
  );
};
