process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-key-for-integration';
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

jest.mock('../../src/models/User', () => ({
  findById: jest.fn(),
  findOne: jest.fn(),
  create: jest.fn(),
}));

jest.mock('../../src/models/Company', () => ({
  find: jest.fn(),
  findOne: jest.fn(),
  findById: jest.fn(),
  findOneAndUpdate: jest.fn(),
  countDocuments: jest.fn(),
  create: jest.fn(),
}));

jest.mock('../../src/models/Job', () => ({
  find: jest.fn(),
  findById: jest.fn(),
  findByIdAndUpdate: jest.fn(),
  updateMany: jest.fn(),
  countDocuments: jest.fn(),
  create: jest.fn(),
}));

jest.mock('../../src/models/Application', () => ({
  find: jest.fn(),
  findOne: jest.fn(),
  findById: jest.fn(),
  create: jest.fn(),
}));

const app = require('../../src/app');
const redis = require('../../src/config/redis');
const User = require('../../src/models/User');
const Company = require('../../src/models/Company');
const Application = require('../../src/models/Application');
const { signToken } = require('../../src/utils/jwt');

describe('Phase 1 Integration & Regression Tests', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    redis.status = 'ready';
    redis.get.mockResolvedValue(null);
  });

  test('GET /health returns 200', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });

  test('POST /api/v1/auth/logout returns single 200 response and revokes token in Redis', async () => {
    const token = signToken('user123', 'candidate');
    const res = await request(app)
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(redis.setex).toHaveBeenCalledTimes(1);
  });

  test('Revoked JWT is rejected by protect middleware with 401', async () => {
    const token = signToken('user123', 'candidate');
    redis.get.mockResolvedValueOnce('1');

    const res = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(401);
    expect(res.body.message).toMatch(/revoked/i);
  });

  test('GET /api/v1/applications/:id enforces company ownership correctly', async () => {
    const ownerToken = signToken('ownerUser1', 'company');
    const otherToken = signToken('otherUser2', 'company');

    User.findById.mockResolvedValue({
      _id: 'ownerUser1',
      role: 'company',
      isActive: true, passwordChangedAfter: () => false,
    });

    const mockAppDoc = {
      _id: 'app1',
      candidate: { _id: 'cand1', toString: () => 'cand1' },
      company: { _id: 'comp1', user: { toString: () => 'ownerUser1' } },
    };

    const populateResult = {
      select: jest.fn().mockResolvedValue(mockAppDoc),
      then: (resolve) => resolve(mockAppDoc),
    };

    Application.findById.mockReturnValue({
      populate: jest.fn().mockReturnValue({
        populate: jest.fn().mockReturnValue({
          populate: jest.fn().mockReturnValue(populateResult),
        }),
      }),
    });

    // Both recruiters have a company, so only ownership decides.
    Company.findOne.mockResolvedValue({ _id: 'anyCompany' });

    const ownerRes = await request(app)
      .get('/api/v1/applications/app1')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(ownerRes.status).toBe(200);

    User.findById.mockResolvedValue({
      _id: 'otherUser2',
      role: 'company',
      isActive: true, passwordChangedAfter: () => false,
    });

    const otherRes = await request(app)
      .get('/api/v1/applications/app1')
      .set('Authorization', `Bearer ${otherToken}`);
    expect(otherRes.status).toBe(403);
  });

  test('PATCH /api/v1/companies/:id/verify allows admin and rejects non-admin', async () => {
    const candidateToken = signToken('cand1', 'candidate');
    User.findById.mockResolvedValue({
      _id: 'cand1',
      role: 'candidate',
      isActive: true, passwordChangedAfter: () => false,
    });

    const forbiddenRes = await request(app)
      .patch('/api/v1/companies/comp1/verify')
      .set('Authorization', `Bearer ${candidateToken}`);
    expect(forbiddenRes.status).toBe(403);

    const adminToken = signToken('admin1', 'admin');
    User.findById.mockResolvedValue({
      _id: 'admin1',
      role: 'admin',
      isActive: true, passwordChangedAfter: () => false,
    });
    Company.findOneAndUpdate.mockResolvedValue({ _id: 'comp1', isVerified: true });

    const okRes = await request(app)
      .patch('/api/v1/companies/comp1/verify')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(okRes.status).toBe(200);
    expect(okRes.body.data.company.isVerified).toBe(true);
  });

  test('GET /api/v1/companies does not expose user.email', async () => {
    const populateMock = jest.fn().mockReturnValue({
      sort: jest.fn().mockReturnValue({
        skip: jest.fn().mockReturnValue({
          limit: jest.fn().mockResolvedValue([{ _id: 'comp1', name: 'Acme', user: { name: 'Alice' } }]),
        }),
      }),
    });
    Company.find.mockReturnValue({ select: jest.fn().mockReturnValue({ populate: populateMock }) });
    Company.countDocuments.mockResolvedValue(1);

    const res = await request(app).get('/api/v1/companies');
    expect(res.status).toBe(200);
    expect(populateMock).toHaveBeenCalledWith('user', 'name');
  });

  test('POST /api/v1/applications/job/:id rejects spoofed PDF magic bytes', async () => {
    const candToken = signToken('cand1', 'candidate');
    User.findById.mockResolvedValue({
      _id: 'cand1',
      role: 'candidate',
      isActive: true, passwordChangedAfter: () => false,
    });

    const res = await request(app)
      .post('/api/v1/applications/job/job1')
      .set('Authorization', `Bearer ${candToken}`)
      .attach('resume', Buffer.from('NOT_A_PDF_CONTENT'), {
        filename: 'fake.pdf',
        contentType: 'application/pdf',
      });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/Invalid PDF/i);
  });

  test('protect fails closed (503) when Redis is not ready or lookup fails', async () => {
    const token = signToken('user123', 'candidate');

    redis.status = 'reconnecting';
    const resNotReady = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(resNotReady.status).toBe(503);

    redis.status = 'ready';
    redis.get.mockRejectedValueOnce(new Error('Redis timeout'));
    const resErr = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(resErr.status).toBe(503);
  });

  test('protect rejects JWT missing jti claim with 401', async () => {
    const jwt = require('jsonwebtoken');
    const tokenNoJti = jwt.sign(
      { userId: 'user123', role: 'candidate' },
      process.env.JWT_SECRET,
      { expiresIn: '1h' }
    );

    const res = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${tokenNoJti}`);
    expect(res.status).toBe(401);
  });

  test('authLimiter returns 429 when Redis rate limit is exceeded', async () => {
    redis.incr.mockResolvedValueOnce(1).mockResolvedValueOnce(11);
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'a@b.com', password: 'password123' });
    expect(res.status).toBe(429);
  });
});
