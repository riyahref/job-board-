/** The contract of /health and /api/readyz. Dependencies are mocked: this is not a check of the deployed services. */
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-key-for-readiness';
process.env.JWT_EXPIRES_IN = '1h';

const request = require('supertest');
const mongoose = require('mongoose');

jest.mock('../../src/config/redis', () => ({ status: 'ready', on: jest.fn(), quit: jest.fn() }));

const mockCheckAIService = jest.fn();
jest.mock('../../src/services/aiClient', () => ({
  ...jest.requireActual('../../src/services/aiClient'),
  checkAIService: (...args) => mockCheckAIService(...args),
}));

const app = require('../../src/app');
const redis = require('../../src/config/redis');

// The getter of readyState reads this field. Setting it directly emits no connection events.
const setMongoState = (state) => { mongoose.connection._readyState = state; };
beforeEach(() => {
  setMongoState(1);
  redis.status = 'ready';
  mockCheckAIService.mockResolvedValue('ready');
});
afterEach(() => setMongoState(0));

test('/health answers without asking any dependency', async () => {
  setMongoState(0);
  const res = await request(app).get('/health');
  expect(res.status).toBe(200);
  expect(mockCheckAIService).not.toHaveBeenCalled();
});

test('ready when MongoDB and Redis are, with the AI service reported', async () => {
  const res = await request(app).get('/api/readyz');
  expect(res.status).toBe(200);
  expect(res.body).toEqual({
    success: true,
    dependencies: { mongodb: 'ready', redis: 'ready', ai_service: 'ready' },
  });
});

test.each(['unreachable', 'unauthorized', 'error'])(
  'an AI service that is %s is reported, but the API stays ready',
  async (state) => {
    mockCheckAIService.mockResolvedValue(state);
    const res = await request(app).get('/api/readyz');
    expect(res.status).toBe(200);
    expect(res.body.dependencies.ai_service).toBe(state);
  }
);

test('not ready without MongoDB', async () => {
  setMongoState(0);
  const res = await request(app).get('/api/readyz');
  expect(res.status).toBe(503);
  expect(res.body.success).toBe(false);
  expect(res.body.dependencies.mongodb).toBe('not_ready');
});

test('not ready without Redis', async () => {
  redis.status = 'reconnecting';
  const res = await request(app).get('/api/readyz');
  expect(res.status).toBe(503);
  expect(res.body.dependencies.redis).toBe('not_ready');
});

test('the root is an honest 404, not a fake success', async () => {
  const res = await request(app).get('/');
  expect(res.status).toBe(404);
  expect(res.body).toEqual({ success: false, message: 'Route / not found' });
});
