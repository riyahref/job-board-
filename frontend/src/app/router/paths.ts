import type { UserRole } from '../../types/api';

/** Where each role's pages live. The API calls recruiters "company". */
export const BASE: Record<UserRole, string> = { candidate: '/candidate', company: '/recruiter', admin: '/admin' };

export const roleHome = (role: UserRole) => `${BASE[role]}/dashboard`;

/** Where a job opens: inside the workspace for candidates, on the public site for everyone else. */
export const jobsBase = (role?: UserRole) => (role === 'candidate' ? '/candidate/jobs' : '/jobs');
