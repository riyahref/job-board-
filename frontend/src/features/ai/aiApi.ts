import { apiRequest } from '../../services/api/client';
import type { JobMatchResult } from '../../types/api';

// The API limits requests, so polling backs off and gives up after about 40 seconds.
const POLL_DELAYS_MS = [1000, 1500, 2000, 3000, 4000, 6000, 10000, 12000];

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitForProcessing(jobRecordId: string) {
  for (const delay of POLL_DELAYS_MS) {
    await wait(delay);
    const { data } = await apiRequest<{ job: { status: string } }>(`/ai/processing/${jobRecordId}`);
    if (data.job.status === 'COMPLETED') return;
    if (data.job.status === 'FAILED') {
      throw new Error('The evaluation could not be completed. The resume may not be readable.');
    }
  }
  throw new Error('This is taking longer than usual. Please try again in a minute.');
}

interface MatchResponse {
  match?: JobMatchResult;
  job?: { _id: string };
}

/** Get a current evaluation, waiting for it to be calculated when necessary. */
export async function fetchMatch(body: { jobId?: string; resumeId?: string; applicationId?: string }) {
  const post = () =>
    apiRequest<MatchResponse>('/ai/matches', { method: 'POST', body: JSON.stringify(body) });

  const first = await post();
  if (first.data.match) return first.data.match;
  if (first.data.job) await waitForProcessing(first.data.job._id);
  const second = await post();
  if (second.data.match) return second.data.match;
  throw new Error('The evaluation is not ready yet. Please try again in a minute.');
}

const IN_FLIGHT = ['QUEUED', 'PROCESSING', 'RETRYING'];

/** Interval for useQuery: poll while processing, slower each time, then stop. */
export const analysisPollInterval = (status: string | undefined, fetches: number) =>
  status && IN_FLIGHT.includes(status) && fetches < 12 ? Math.min(1500 * fetches, 10000) : false;
