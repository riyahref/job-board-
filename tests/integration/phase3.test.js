process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-key-for-phase3';
process.env.JWT_EXPIRES_IN = '1h';

const request = require('supertest');

jest.mock('../../src/config/redis', () => ({
  status: 'ready',
  get: jest.fn().mockResolvedValue(null),
  setex: jest.fn().mockResolvedValue('OK'),
  del: jest.fn().mockResolvedValue(1),
  incr: jest.fn().mockResolvedValue(1),
  pexpire: jest.fn().mockResolvedValue(1),
  pttl: jest.fn().mockResolvedValue(900000),
  decr: jest.fn().mockResolvedValue(0),
  scanStream: jest.fn(),
  on: jest.fn(),
  quit: jest.fn().mockResolvedValue('OK'),
}));

const mockQueueAdd = jest.fn().mockResolvedValue({ id: 'bull-job-1' });
jest.mock('../../src/queues/aiQueue', () => ({
  getAIQueue: () => ({ add: mockQueueAdd }),
  startAIWorker: jest.fn(),
  stopAIQueue: jest.fn(),
}));

jest.mock('../../src/models/User', () => ({
  findById: jest.fn(),
}));

jest.mock('../../src/models/Job', () => ({
  findById: jest.fn(),
}));

jest.mock('../../src/models/Application', () => ({
  findById: jest.fn(),
}));

jest.mock('../../src/models/ResumeAnalysis', () => ({
  findOne: jest.fn(),
  findOneAndUpdate: jest.fn(),
}));

jest.mock('../../src/models/JobAnalysis', () => ({
  findOne: jest.fn(),
  findOneAndUpdate: jest.fn(),
}));

jest.mock('../../src/models/JobMatch', () => ({
  findById: jest.fn(),
  findOne: jest.fn(),
}));

jest.mock('../../src/models/AIProcessingJob', () => ({
  findOneAndUpdate: jest.fn(),
}));

jest.mock('../../src/models/Company', () => ({
  findOne: jest.fn().mockResolvedValue({ _id: 'compOther' }),
}));

jest.mock('../../src/models/AuditEvent', () => ({
  create: jest.fn().mockResolvedValue({}),
}));

const app = require('../../src/app');
const User = require('../../src/models/User');
const Application = require('../../src/models/Application');
const ResumeAnalysis = require('../../src/models/ResumeAnalysis');
const JobMatch = require('../../src/models/JobMatch');
const AIProcessingJob = require('../../src/models/AIProcessingJob');
const { signToken } = require('../../src/utils/jwt');

describe('Phase 3 AI Integration & Authorization Tests', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('Candidate can queue resume analysis and duplicate active request is idempotent', async () => {
    const token = signToken('cand1', 'candidate');
    User.findById.mockImplementation(() => ({
      select: jest.fn().mockResolvedValue({
        _id: 'cand1',
        resumes: { id: () => ({ _id: 'res1', filename: 'cv.pdf' }) },
      }),
      then: (r) => r({ _id: 'cand1', role: 'candidate', isActive: true, passwordChangedAfter: () => false }),
    }));

    ResumeAnalysis.findOne.mockResolvedValueOnce(null);
    AIProcessingJob.findOneAndUpdate.mockResolvedValue({ _id: 'jobRec1', status: 'QUEUED' });
    ResumeAnalysis.findOneAndUpdate.mockResolvedValue({ _id: 'ana1', processingStatus: 'QUEUED' });

    const res1 = await request(app)
      .post('/api/v1/ai/resumes/res1/process')
      .set('Authorization', `Bearer ${token}`);
    expect(res1.status).toBe(202);
    expect(mockQueueAdd).toHaveBeenCalledTimes(1);

    ResumeAnalysis.findOne.mockResolvedValueOnce({ _id: 'ana1', processingStatus: 'PROCESSING' });
    const res2 = await request(app)
      .post('/api/v1/ai/resumes/res1/process')
      .set('Authorization', `Bearer ${token}`);
    expect(res2.status).toBe(202);
    expect(mockQueueAdd).toHaveBeenCalledTimes(1);
  });

  test('Recruiter cannot trigger candidate resume processing (403)', async () => {
    const token = signToken('rec1', 'company');
    User.findById.mockResolvedValue({
      _id: 'rec1',
      role: 'company',
      isActive: true, passwordChangedAfter: () => false,
    });

    const res = await request(app)
      .post('/api/v1/ai/resumes/res1/process')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(403);
  });

  test('Unrelated recruiter cannot view another company application AI match (403)', async () => {
    const token = signToken('otherRec', 'company');
    User.findById.mockResolvedValue({
      _id: 'otherRec',
      role: 'company',
      isActive: true, passwordChangedAfter: () => false,
    });
    Application.findById.mockReturnValue({
      populate: jest.fn().mockResolvedValue({
        _id: 'app1',
        candidate: { toString: () => 'cand1' },
        company: { user: { toString: () => 'ownerRec' } },
      }),
    });

    const res = await request(app)
      .get('/api/v1/ai/applications/app1/match')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(403);
  });

  test('Candidate cannot view another candidate match evaluation by matchId (403)', async () => {
    const token = signToken('candB', 'candidate');
    User.findById.mockResolvedValue({
      _id: 'candB',
      role: 'candidate',
      isActive: true, passwordChangedAfter: () => false,
    });
    JobMatch.findById.mockResolvedValue({
      _id: 'match1',
      candidateId: { toString: () => 'candA' },
      applicationId: null,
    });

    const res = await request(app)
      .get('/api/v1/ai/matches/match1')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(403);
  });
});
