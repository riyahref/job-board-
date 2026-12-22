import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AtsCheckPage } from '../features/ats/AtsCheckPage';

const JOB = 'Backend Engineer. Requirements: Node.js, MongoDB and Kubernetes.';
const report = {
  status: 'scored', score: 62, band: 'fair', summary: '2 of 3 required keywords found.', job_title: 'Backend Engineer',
  parts: [{ key: 'keywords', label: 'Keywords from the job', points: 33, out_of: 50, note: '2 of 3' }],
  keywords: [
    { label: 'Node.js', kind: 'required', status: 'matched', demonstrated: true, evidence: [] },
    { label: 'Kubernetes', kind: 'required', status: 'missing', demonstrated: false, evidence: [] },
  ],
  checks: [{ label: 'Length', status: 'warn', detail: 'Four pages.', section: 'layout' }],
  fixes: [{ section: 'skills', priority: 'high', title: 'Name these if you have used them: Kubernetes', detail: 'Required.', gain: 14.2 }],
  warnings: [], notice: 'An estimate made by fixed rules.',
};
const advice = {
  status: 'completed', sections: [{ section: 'skills', advice: 'Put Node.js first.' }], extra_requirements: [], dropped_count: 2,
  rewrites: [{ section: 'experience', context: 'Developer, Orbit', before: 'Worked on APIs', after: 'Built the APIs [for which product?]', reason: 'Clearer', new_words: ['public'] }],
};

function open({ llmAvailable = true, resumes = [{ _id: 'r1', filename: 'me.pdf', isDefault: true }] as unknown[], ats = [200, { success: true, data: { report } }] as [number, unknown] } = {}) {
  const sent: Array<[string, FormData]> = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const path = String(input).replace('/api/v1', '');
    if (init?.body instanceof FormData) sent.push([path, init.body]);
    const [status, body] = path === '/ai/ats' ? ats
      : path === '/ai/ats/advice' ? [200, { success: true, data: { advice } }]
        : path === '/ai/roles' ? [200, { success: true, data: { roles: [], notice: '', llmAvailable } }]
          : [200, { success: true, data: { resumes } }];
    return new Response(JSON.stringify(body), { status: status as number });
  });
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter><AtsCheckPage /></MemoryRouter>
    </QueryClientProvider>
  );
  return sent;
}
const paste = (text = JOB) => fireEvent.change(screen.getByLabelText('Job description'), { target: { value: text } });
const button = (name: string) => screen.getByRole('button', { name });

afterEach(() => vi.restoreAllMocks());

describe('AtsCheckPage', () => {
  it('checks a saved resume and says what to change', async () => {
    const sent = open();
    await screen.findByRole('option', { name: /me\.pdf/ });
    expect(button('Check my resume')).toBeDisabled();
    paste();
    fireEvent.click(button('Check my resume'));
    expect(await screen.findByText('Fair match')).toBeInTheDocument();
    expect(screen.getByText(/Name these if you have used them/)).toBeInTheDocument();
    expect(screen.getByText('up to +14')).toBeInTheDocument();
    expect(sent[0][1].get('resumeId')).toBe('r1');
    expect(sent[0][1].get('jobDescription')).toBe(JOB);
  });

  it('asks the model only after consent, about the resume and job that were checked', async () => {
    const sent = open();
    await screen.findByRole('option', { name: /me\.pdf/ });
    paste();
    fireEvent.click(button('Check my resume'));
    const ask = await screen.findByRole('button', { name: 'Suggest improvements' });
    expect(ask).toBeDisabled();
    paste('Something else that was typed after the check was already made.');
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(ask);
    expect(await screen.findByText('[for which product?]')).toBeInTheDocument();
    expect(screen.getByText(/Check that this is true: public/)).toBeInTheDocument();
    expect(screen.getByText(/2 suggestions left out/)).toBeInTheDocument();
    const [path, body] = sent[1];
    expect([path, body.get('consent'), body.get('jobDescription')]).toEqual(['/ai/ats/advice', 'true', JOB]);
  });

  it('offers no model where the server has none', async () => {
    open({ llmAvailable: false });
    await screen.findByRole('option', { name: /me\.pdf/ });
    paste();
    fireEvent.click(button('Check my resume'));
    await screen.findByText('Fair match');
    expect(screen.queryByText('Improve it section by section')).toBeNull();
  });

  it('takes a PDF from someone without saved resumes, and nothing else', async () => {
    const sent = open({ resumes: [], ats: [422, { success: false, message: 'This PDF is protected with a password.' }] });
    paste();
    const input = await screen.findByLabelText('PDF resume');
    fireEvent.change(input, { target: { files: [new File(['x'], 'photo.png', { type: 'image/png' })] } });
    expect(await screen.findByText('Only PDF files can be uploaded.')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('PDF resume'), { target: { files: [new File(['%PDF-'], 'cv.pdf', { type: 'application/pdf' })] } });
    fireEvent.click(button('Check my resume'));
    expect(await screen.findByText('This PDF is protected with a password.')).toBeInTheDocument();
    expect((sent[0][1].get('resume') as File).name).toBe('cv.pdf');
  });
});
