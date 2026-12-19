import { test, expect } from '@playwright/test';
import { apiCall, TEST_PASSWORD, uniqueEmail } from '../helpers/api';

test.describe('Security, Isolation & AI Pipeline Live Verification', () => {
  test('enforces JWT revocation, role isolation, upload magic-bytes, and AI job analysis', async () => {
    // 1. Register Candidate A & Candidate B
    const candA = await apiCall('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name: 'Cand A', email: uniqueEmail('canda'), password: TEST_PASSWORD, role: 'candidate' }),
    });
    const candB = await apiCall('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name: 'Cand B', email: uniqueEmail('candb'), password: TEST_PASSWORD, role: 'candidate' }),
    });
    expect(candA.status).toBe(201);
    expect(candB.status).toBe(201);
    const tokenA = candA.body.data.token;
    const tokenB = candB.body.data.token;

    // 2. Candidate cannot access admin or recruiter endpoints
    const adminAttempt = await apiCall('/admin/overview', { method: 'GET' }, tokenA);
    expect(adminAttempt.status).toBe(403);

    // 3. Candidate mass-assignment of role is ignored
    const patchProf = await apiCall(
      '/candidates/profile',
      { method: 'PATCH', body: JSON.stringify({ name: 'Cand A Updated', role: 'admin' }) },
      tokenA
    );
    expect(patchProf.status).toBe(200);
    expect(patchProf.body.data.profile.role).toBe('candidate');

    // 4. Reject spoofed PDF magic bytes
    const fd = new FormData();
    fd.append('resume', new Blob(['NOT_A_PDF'], { type: 'application/pdf' }), 'spoof.pdf');
    const badUpload = await apiCall('/candidates/resumes', { method: 'POST', body: fd }, tokenA);
    expect(badUpload.status).toBe(400);

    // 5. Recruiter A creates company + job + runs live BullMQ AI analysis
    const recA = await apiCall('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name: 'Rec A', email: uniqueEmail('reca'), password: TEST_PASSWORD, role: 'company' }),
    });
    const recToken = recA.body.data.token;
    await apiCall(
      '/companies',
      {
        method: 'POST',
        body: JSON.stringify({ name: 'Sec Test Co', description: 'Security verification company.', industry: 'Technology' }),
      },
      recToken
    );

    // Recruiter cannot self-verify
    const meComp = await apiCall('/companies/me/profile', { method: 'GET' }, recToken);
    const selfVerify = await apiCall(`/companies/${meComp.body.data.company._id}/verify`, { method: 'PATCH' }, recToken);
    expect(selfVerify.status).toBe(403);

    const jobRes = await apiCall(
      '/jobs',
      {
        method: 'POST',
        body: JSON.stringify({
          title: 'AI Systems Engineer',
          description: 'Build Python FastAPI, Redis, and Docker pipelines for HireLens.',
          requirements: ['Python', 'FastAPI'],
          skills: ['python', 'fastapi', 'redis'],
          jobType: 'full-time',
          experienceLevel: 'senior',
          applicationDeadline: new Date(Date.now() + 86400_000 * 10).toISOString(),
        }),
      },
      recToken
    );
    expect(jobRes.status).toBe(201);
    const jobId = jobRes.body.data.job._id;

    // 6. Trigger BullMQ AI job analysis and poll for completion
    const qRes = await apiCall(`/ai/jobs/${jobId}/analyze`, { method: 'POST' }, recToken);
    expect([200, 202]).toContain(qRes.status);

    let completed = false;
    for (let i = 0; i < 15; i++) {
      await new Promise((r) => setTimeout(r, 400));
      const check = await apiCall(`/ai/jobs/${jobId}/analysis`, { method: 'GET' }, recToken);
      if (check.body?.data?.analysis?.analysisStatus === 'COMPLETED') {
        completed = true;
        break;
      }
    }
    expect(completed).toBe(true);

    // 7. Logout revokes token in Redis; reuse returns 401
    const logoutRes = await apiCall('/auth/logout', { method: 'POST' }, tokenB);
    expect(logoutRes.status).toBe(200);
    const reuseRes = await apiCall('/auth/me', { method: 'GET' }, tokenB);
    expect(reuseRes.status).toBe(401);
  });
});
