import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '../../services/api/client';
import { LoadingState, ErrorState } from '../../components/ui/StateViews';
import { Message } from '../../components/ui/Controls';
import { errorText, splitList } from '../../services/format';
import type { EducationItem, ExperienceItem, UserProfile } from '../../types/api';

const EMPTY_EDUCATION: EducationItem = { institution: '', degree: '', field: '', startYear: null, endYear: null };
const EMPTY_EXPERIENCE: ExperienceItem = { company: '', title: '', startDate: null, endDate: null, isCurrent: false, description: '' };

/** Rows that can be added, changed and removed. */
function Entries<T extends object>({ title, noun, items, empty, onChange, children }: {
  title: string;
  noun: string;
  items: T[];
  empty: T;
  onChange: (items: T[]) => void;
  children: (item: T, set: (change: Partial<T>) => void) => React.ReactNode;
}) {
  return (
    <fieldset className="stack" style={{ border: '1px solid var(--border)', borderRadius: 8 }}>
      <legend>{title}</legend>
      {items.map((item, i) => (
        <div key={i} className="ai-panel" role="group" aria-label={`${noun} ${i + 1}`}>
          {children(item, (change) => onChange(items.map((x, j) => (j === i ? { ...x, ...change } : x))))}
          <button type="button" className="btn btn-secondary" onClick={() => onChange(items.filter((_, j) => j !== i))}>
            Remove this {noun.toLowerCase()}
          </button>
        </div>
      ))}
      <button type="button" className="btn btn-secondary" onClick={() => onChange([...items, empty])}>Add {noun.toLowerCase()}</button>
    </fieldset>
  );
}

const yearOrNull = (text: string) => (text ? Number(text) : null);

const ProfileForm: React.FC<{ profile: UserProfile }> = ({ profile }) => {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    name: profile.name || '',
    headline: profile.headline || '',
    phone: profile.phone || '',
    bio: profile.bio || '',
    skills: (profile.skills || []).join(', '),
    city: profile.location?.city || '',
    state: profile.location?.state || '',
    country: profile.location?.country || '',
    portfolio: profile.links?.portfolio || '',
    linkedin: profile.links?.linkedin || '',
    github: profile.links?.github || '',
  });
  const [education, setEducation] = useState<EducationItem[]>(profile.education || []);
  const [experience, setExperience] = useState<ExperienceItem[]>(profile.experience || []);

  const field = (name: keyof typeof form) => ({
    className: 'input',
    value: form[name],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [name]: e.target.value }),
  });

  const mutation = useMutation({
    mutationFn: () => {
      const { city, state, country, portfolio, linkedin, github, skills, ...rest } = form;
      return apiRequest('/candidates/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          ...rest,
          skills: splitList(skills, ','),
          location: { city, state, country },
          links: { portfolio, linkedin, github },
          education,
          experience,
        }),
      });
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['candidate-profile'] }),
  });

  return (
    <div className="card">
      <h1>Candidate Profile</h1>
      <Message
        value={
          mutation.isSuccess ? { ok: true, text: 'Profile updated successfully.' }
            : mutation.error ? { ok: false, text: errorText(mutation.error) } : null
        }
      />
      <form className="stack" onSubmit={(e) => { e.preventDefault(); mutation.mutate(); }}>
        <label>Full Name<input {...field('name')} required minLength={2} maxLength={50} /></label>
        <label>Headline<input {...field('headline')} maxLength={120} /></label>
        <label>Phone<input {...field('phone')} type="tel" maxLength={30} /></label>
        <div className="grid-3">
          <label>City<input {...field('city')} maxLength={100} /></label>
          <label>State<input {...field('state')} maxLength={100} /></label>
          <label>Country<input {...field('country')} maxLength={100} /></label>
        </div>
        <label>Skills (comma separated)<input {...field('skills')} /></label>
        <label>
          Summary / Bio
          <textarea className="textarea" rows={4} maxLength={500} value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} />
        </label>
        <label>Portfolio URL<input {...field('portfolio')} /></label>
        <label>LinkedIn URL<input {...field('linkedin')} /></label>
        <label>GitHub URL<input {...field('github')} /></label>

        <Entries title="Experience" noun="Position" items={experience} empty={EMPTY_EXPERIENCE} onChange={setExperience}>
          {(x, set) => (
            <>
              <div className="grid-2">
                <label>Job title<input className="input" required maxLength={150} value={x.title} onChange={(e) => set({ title: e.target.value })} /></label>
                <label>Employer<input className="input" required maxLength={150} value={x.company} onChange={(e) => set({ company: e.target.value })} /></label>
                <label>From<input className="input" type="date" value={x.startDate?.slice(0, 10) || ''} onChange={(e) => set({ startDate: e.target.value || null })} /></label>
                <label>To<input className="input" type="date" disabled={x.isCurrent} value={(!x.isCurrent && x.endDate?.slice(0, 10)) || ''} onChange={(e) => set({ endDate: e.target.value || null })} /></label>
              </div>
              <label className="row"><input type="checkbox" checked={Boolean(x.isCurrent)} onChange={(e) => set({ isCurrent: e.target.checked })} /> I work here now</label>
              <label>What you did<textarea className="textarea" rows={2} maxLength={1000} value={x.description || ''} onChange={(e) => set({ description: e.target.value })} /></label>
            </>
          )}
        </Entries>

        <Entries title="Education" noun="Course" items={education} empty={EMPTY_EDUCATION} onChange={setEducation}>
          {(x, set) => (
            <div className="grid-2">
              <label>School or university<input className="input" required maxLength={150} value={x.institution} onChange={(e) => set({ institution: e.target.value })} /></label>
              <label>Degree<input className="input" required maxLength={150} value={x.degree} onChange={(e) => set({ degree: e.target.value })} /></label>
              <label>Subject<input className="input" maxLength={150} value={x.field || ''} onChange={(e) => set({ field: e.target.value })} /></label>
              <div className="grid-2">
                <label>From year<input className="input" type="number" min={1950} max={2100} value={x.startYear ?? ''} onChange={(e) => set({ startYear: yearOrNull(e.target.value) })} /></label>
                <label>To year<input className="input" type="number" min={1950} max={2100} value={x.endYear ?? ''} onChange={(e) => set({ endYear: yearOrNull(e.target.value) })} /></label>
              </div>
            </div>
          )}
        </Entries>

        <button className="btn btn-primary" type="submit" disabled={mutation.isPending}>
          {mutation.isPending ? 'Saving...' : 'Save Profile'}
        </button>
      </form>
    </div>
  );
};

export const CandidateProfilePage: React.FC = () => {
  const queryClient = useQueryClient();
  const { data, isLoading, error } = useQuery({
    queryKey: ['candidate-profile'],
    queryFn: () => apiRequest<{ profile: UserProfile }>('/candidates/profile'),
  });
  const discoverMut = useMutation({
    mutationFn: (isDiscoverable: boolean) =>
      apiRequest('/candidates/discoverability', { method: 'PATCH', body: JSON.stringify({ isDiscoverable }) }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['candidate-profile'] }),
  });

  if (isLoading) return <LoadingState />;
  if (error || !data) return <ErrorState message={errorText(error)} />;
  const { profile } = data.data;

  return (
    <div className="stack" style={{ maxWidth: 700 }}>
      <section className="card">
        <h2 style={{ marginTop: 0 }}>Be found by employers</h2>
        <label className="row">
          <input
            type="checkbox"
            checked={Boolean(profile.talentDiscovery?.isDiscoverable)}
            disabled={discoverMut.isPending}
            onChange={(e) => discoverMut.mutate(e.target.checked)}
          />
          Let verified companies find me by skill
        </label>
        <small className="ai-muted">
          They see your name, headline and skills from your default resume. They do not see your contact details or the
          resume itself. You can turn this off at any time.
        </small>
        {discoverMut.error && <Message value={{ ok: false, text: errorText(discoverMut.error) }} />}
      </section>
      <ProfileForm profile={profile} />
    </div>
  );
};
