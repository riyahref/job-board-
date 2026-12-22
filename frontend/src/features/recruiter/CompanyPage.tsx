import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '../../services/api/client';
import { LoadingState, ErrorState, StatusBadge } from '../../components/ui/StateViews';
import { ConfirmButton, Message } from '../../components/ui/Controls';
import { Card, Note, PageHeader } from '../../components/ui/Page';
import { toast } from '../../components/ui/Toasts';
import { errorText } from '../../services/format';
import type { Company } from '../../types/api';
import { useMyCompany } from './queries';

const INDUSTRIES = ['Technology', 'Finance', 'Healthcare', 'Education', 'Retail', 'Manufacturing', 'Consulting', 'Media', 'Other'];
const SIZES = ['1-10', '11-50', '51-200', '201-500', '501-1000', '1000+'];

const CompanyForm: React.FC<{ company: Company | null }> = ({ company }) => {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    name: company?.name || '',
    description: company?.description || '',
    industry: company?.industry || 'Technology',
    size: company?.size || '',
    website: company?.website || '',
    city: company?.location?.city || '',
    state: company?.location?.state || '',
    country: company?.location?.country ?? 'India',
  });
  const field = (name: keyof typeof form) => ({
    value: form[name],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
      setForm({ ...form, [name]: e.target.value }),
  });

  const save = useMutation({
    mutationFn: () => {
      const { city, state, country, size, ...rest } = form;
      const body = JSON.stringify({ ...rest, ...(size ? { size } : {}), location: { city, state, country } });
      return company
        ? apiRequest(`/companies/${company._id}`, { method: 'PATCH', body })
        : apiRequest('/companies', { method: 'POST', body });
    },
    onSuccess: () => {
      toast('Company profile saved.');
      void qc.invalidateQueries({ queryKey: ['my-company'] });
    },
  });
  const remove = useMutation({
    mutationFn: () => apiRequest(`/companies/${company?._id}`, { method: 'DELETE' }),
    onSuccess: async () => {
      toast('The company was deleted.');
      await qc.invalidateQueries();
      navigate('/recruiter/dashboard');
    },
  });

  return (
    <div className="narrow">
      <PageHeader
        title="Company Profile"
        guide="company"
        description="What candidates read next to your jobs."
        actions={company && <StatusBadge status={company.isVerified ? 'approved' : company.verificationStatus || 'pending'} />}
      />
      <div className="stack">
        {company?.verificationStatus === 'rejected' && (
          <Note tone="bad">
            Verification was refused. {company.verificationReason && <>Reason: {company.verificationReason}<br /></>} Correct your profile and save it to be reviewed again.
          </Note>
        )}
        {company && !company.isVerified && company.verificationStatus !== 'rejected' && (
          <Note>An administrator will check your company. You can post jobs meanwhile. Searching beyond your own applicants starts after that.</Note>
        )}
        {company?.isVerified && <Note>Changing the company name needs a new verification.</Note>}
        <div className="card">
          <form className="stack" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
            {(save.error || remove.error) && <Message value={{ ok: false, text: errorText(save.error || remove.error) }} />}
            <label>Company Name<input className="input" required minLength={2} maxLength={100} {...field('name')} /></label>
            <label>Description (min 20 chars)<textarea className="textarea" required minLength={20} maxLength={2000} rows={4} {...field('description')} /></label>
            <div className="grid-2">
              <label>Industry<select className="select" {...field('industry')}>{INDUSTRIES.map((i) => <option key={i}>{i}</option>)}</select></label>
              <label>
                Number of employees
                <select className="select" {...field('size')}>
                  {!company?.size && <option value="">Not given</option>}
                  {SIZES.map((s) => <option key={s}>{s}</option>)}
                </select>
              </label>
            </div>
            <label>Website<input className="input" {...field('website')} /></label>
            <div className="grid-3">
              <label>City<input className="input" maxLength={100} {...field('city')} /></label>
              <label>State<input className="input" maxLength={100} {...field('state')} /></label>
              <label>Country<input className="input" maxLength={100} {...field('country')} /></label>
            </div>
            <div>
              <button type="submit" className="btn btn-primary" disabled={save.isPending}>
                {save.isPending ? 'Saving...' : company ? 'Update Company' : 'Create Company'}
              </button>
            </div>
          </form>
        </div>
        {company && (
          <Card title="Delete company" className="card-danger">
            <p className="ui gap-below">This closes all jobs and ends your access to their applicants.</p>
            <ConfirmButton label="Delete company" question="Delete this company and close its jobs?" disabled={remove.isPending} onConfirm={() => remove.mutate()} />
          </Card>
        )}
      </div>
    </div>
  );
};

export const RecruiterCompanyPage: React.FC = () => {
  const { data, isLoading, error, refetch } = useMyCompany();
  if (isLoading) return <LoadingState />;
  if (error) return <ErrorState message={errorText(error)} onRetry={() => void refetch()} />;
  return <CompanyForm company={data ?? null} />;
};
