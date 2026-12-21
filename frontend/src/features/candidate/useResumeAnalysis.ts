import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest, ApiError } from '../../services/api/client';
import type { ResumeAnalysis, ResumeItem } from '../../types/api';
import { analysisPollInterval } from '../ai/aiApi';

export const useResumes = () =>
  useQuery({
    queryKey: ['candidate-resumes'],
    queryFn: () => apiRequest<{ resumes: ResumeItem[] }>('/candidates/resumes'),
  });

/** The analysis of one resume: null when it was never analyzed. Keeps asking while it is being made. */
export const useResumeAnalysis = (resumeId: string | null | undefined) =>
  useQuery({
    queryKey: ['resume-analysis', resumeId],
    queryFn: () =>
      apiRequest<{ analysis: ResumeAnalysis }>(`/ai/resumes/${resumeId}/analysis`)
        .then((r) => r.data.analysis as ResumeAnalysis | null)
        .catch((err) => {
          if (err instanceof ApiError && err.status === 404) return null;
          throw err;
        }),
    enabled: Boolean(resumeId),
    retry: false,
    refetchInterval: (q) => analysisPollInterval(q.state.data?.processingStatus, q.state.dataUpdateCount),
  });

export function useAnalyze(onStarted?: (resumeId: string) => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiRequest(`/ai/resumes/${id}/process`, { method: 'POST' }),
    onSuccess: async (_res, id) => {
      onStarted?.(id);
      // Starts the count of polls again, so that a second attempt is followed like the first.
      await queryClient.resetQueries({ queryKey: ['resume-analysis', id] });
      void queryClient.invalidateQueries({ queryKey: ['recommended-jobs'] });
      void queryClient.invalidateQueries({ queryKey: ['career-gap'] });
    },
  });
}

/** Skills a resume shows in use, and those it only names. */
export function skillSummary(analysis: ResumeAnalysis) {
  const skills = analysis.extractedData?.skill_profile || [];
  const shown = skills.filter((s) => s.evidence.some((e) => e.section === 'experience' || e.section === 'project'));
  return { skills, shown, listed: skills.filter((s) => !shown.includes(s)) };
}
