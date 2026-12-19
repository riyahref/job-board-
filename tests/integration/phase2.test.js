process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-key-for-phase2';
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
  findByIdAndUpdate: jest.fn(),
  find: jest.fn(),
  countDocuments: jest.fn(),
}));

jest.mock('../../src/models/Company', () => ({
  find: jest.fn(),
  findOne: jest.fn(),
  findById: jest.fn(),
  findOneAndUpdate: jest.fn(),
  countDocuments: jest.fn(),
}));

jest.mock('../../src/models/Job', () => ({
  find: jest.fn(),
  findById: jest.fn(),
  findByIdAndUpdate: jest.fn(),
  countDocuments: jest.fn(),
}));

jest.mock('../../src/models/Application', () => ({
  findById: jest.fn(),
  countDocuments: jest.fn(),
}));

jest.mock('../../src/models/Notification', () => ({
  find: jest.fn(),
  findOneAndUpdate: jest.fn(),
  updateMany: jest.fn(),
  countDocuments: jest.fn(),
  create: jest.fn(),
}));

jest.mock('../../src/models/AuditEvent', () => ({
  find: jest.fn(),
  countDocuments: jest.fn(),
  create: jest.fn(),
}));

const app = require('../../src/app');
const User = require('../../src/models/User');
const Application = require('../../src/models/Application');
const Notification = require('../../src/models/Notification');
const { signToken } = require('../../src/utils/jwt');

describe('Phase 2 Authorization & Feature Tests', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('Candidate cannot access admin overview (403)', async () => {
    const token = signToken('cand1', 'candidate');
    User.findById.mockResolvedValue({
      _id: 'cand1',
      role: 'candidate',
      isActive: true, passwordChangedAfter: () => false,
    });

    const res = await request(app)
      .get('/api/v1/admin/overview')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(403);
  });

  test('Recruiter cannot access candidate profile routes (403)', async () => {
    const token = signToken('rec1', 'company');
    User.findById.mockResolvedValue({
      _id: 'rec1',
      role: 'company',
      isActive: true, passwordChangedAfter: () => false,
    });

    const res = await request(app)
      .get('/api/v1/candidates/profile')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(403);
  });

  test('Candidate cannot add internal recruiter notes (403)', async () => {
    const token = signToken('cand1', 'candidate');
    User.findById.mockResolvedValue({
      _id: 'cand1',
      role: 'candidate',
      isActive: true, passwordChangedAfter: () => false,
    });

    const res = await request(app)
      .post('/api/v1/applications/app1/notes')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: 'Trying to inject note' });

    expect(res.status).toBe(403);
  });

  test('Candidate cannot view recruiter notes via GET /applications/:id', async () => {
    const token = signToken('cand1', 'candidate');
    User.findById.mockResolvedValue({
      _id: 'cand1',
      role: 'candidate',
      isActive: true, passwordChangedAfter: () => false,
    });

    const selectMock = jest.fn();
    const mockDoc = {
      _id: 'app1',
      candidate: { _id: 'cand1', toString: () => 'cand1' },
      company: { _id: 'comp1', user: { toString: () => 'rec1' } },
      status: 'pending',
    };
    const pop3 = { select: selectMock, then: (r) => r(mockDoc) };
    Application.findById.mockReturnValue({
      populate: jest.fn().mockReturnValue({
        populate: jest.fn().mockReturnValue({
          populate: jest.fn().mockReturnValue(pop3),
        }),
      }),
    });

    const res = await request(app)
      .get('/api/v1/applications/app1')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(selectMock).not.toHaveBeenCalled();
  });

  test('Candidate profile PATCH ignores protected role field', async () => {
    const token = signToken('cand1', 'candidate');
    User.findById.mockResolvedValue({
      _id: 'cand1',
      role: 'candidate',
      isActive: true, passwordChangedAfter: () => false,
    });
    User.findByIdAndUpdate.mockReturnValue({
      select: jest.fn().mockResolvedValue({ _id: 'cand1', name: 'Updated', role: 'candidate' }),
    });

    const res = await request(app)
      .patch('/api/v1/candidates/profile')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Updated', role: 'admin', isActive: false });

    expect(res.status).toBe(200);
    const updateArg = User.findByIdAndUpdate.mock.calls[0][1];
    expect(updateArg.role).toBeUndefined();
    expect(updateArg.isActive).toBeUndefined();
    expect(updateArg.name).toBe('Updated');
  });

  test('Notifications list scopes strictly to authenticated user', async () => {
    const token = signToken('user1', 'candidate');
    User.findById.mockResolvedValue({
      _id: 'user1',
      role: 'candidate',
      isActive: true, passwordChangedAfter: () => false,
    });
    Notification.find.mockReturnValue({
      sort: jest.fn().mockReturnValue({
        skip: jest.fn().mockReturnValue({
          limit: jest.fn().mockResolvedValue([]),
        }),
      }),
    });
    Notification.countDocuments.mockResolvedValue(0);

    const res = await request(app)
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(Notification.find).toHaveBeenCalledWith({ user: 'user1' });
  });
});
