import React from 'react';
import { MaybeLink } from '../../components/ui/Controls';
import { StatusBadge } from '../../components/ui/StateViews';
import { dateTime } from '../../services/format';
import type { Interview } from '../../types/api';

const KIND = { video: 'Video call', phone: 'Phone call', onsite: 'On site' } as const;

/** What an interview is, when and where. `who` is the other side: the applicant or the company. */
export const InterviewRow: React.FC<{ interview: Interview; who?: string; heading?: 'h2' | 'h3' }> = ({
  interview: iv, who, heading: Heading = 'h3',
}) => (
  <div>
    <div className="ai-row">
      <Heading className="record-title">{iv.job?.title || 'Job no longer available'}</Heading>
      <StatusBadge status={iv.status} />
    </div>
    <p className="ui">{[who, KIND[iv.type]].filter(Boolean).join(' · ')}</p>
    <p className="ui">{dateTime(iv.scheduledAt)} <span className="muted">your time</span></p>
    {iv.locationOrLink && <p className="ui one-line"><MaybeLink text={iv.locationOrLink} /></p>}
    {iv.status === 'cancelled' && iv.cancellationReason && <p className="muted ui">Reason: {iv.cancellationReason}</p>}
  </div>
);
