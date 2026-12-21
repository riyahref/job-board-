/** The readiness probe of the AI service. fetch is mocked: this proves the logic, not that Render can reach it. */
const SECRET = 's'.repeat(40);

const load = (url) => {
  process.env.AI_SERVICE_URL = url;
  process.env.AI_INTERNAL_SECRET = SECRET;
  let client;
  jest.isolateModules(() => {
    client = require('../../src/services/aiClient');
  });
  return client;
};

const answer = (status) => Promise.resolve({ ok: status >= 200 && status < 300, status, json: async () => ({}) });

beforeEach(() => {
  global.fetch = jest.fn();
});
afterEach(() => {
  delete process.env.AI_SERVICE_URL;
  delete process.env.AI_INTERNAL_SECRET;
});

test('asks an authenticated endpoint, and a trailing slash in AI_SERVICE_URL does not double the slash', async () => {
  const { checkAIService } = load('https://ai.example.com/');
  fetch.mockReturnValue(answer(200));

  await expect(checkAIService(0)).resolves.toBe('ready');
  const [url, options] = fetch.mock.calls[0];
  expect(url).toBe('https://ai.example.com/api/v1/gap/roles');
  expect(options.headers['X-Internal-Secret']).toBe(SECRET);
  expect(options.signal).toBeDefined();
});

test('the AI calls themselves use the normalised address too', async () => {
  const { listRolesViaAI } = load('https://ai.example.com//');
  fetch.mockReturnValue(Promise.resolve({ ok: true, status: 200, json: async () => ({ roles: [] }) }));
  await listRolesViaAI();
  expect(fetch.mock.calls[0][0]).toBe('https://ai.example.com/api/v1/gap/roles');
});

test.each([
  [401, 'unauthorized'],
  [403, 'unauthorized'],
  [500, 'error'],
  [502, 'error'],
])('an answer of %i is reported as %s', async (status, expected) => {
  const { checkAIService } = load('https://ai.example.com');
  fetch.mockReturnValue(answer(status));
  await expect(checkAIService(0)).resolves.toBe(expected);
});

test('no answer, such as a timeout, is unreachable and does not throw', async () => {
  const { checkAIService } = load('https://ai.example.com');
  fetch.mockRejectedValue(Object.assign(new Error('timeout'), { name: 'TimeoutError' }));
  await expect(checkAIService(0)).resolves.toBe('unreachable');
});

test('the result is reused for 15 seconds, so the public endpoint cannot be used to flood the AI service', async () => {
  const { checkAIService } = load('https://ai.example.com');
  fetch.mockReturnValue(answer(200));

  await Promise.all([checkAIService(1000), checkAIService(1000), checkAIService(15999)]);
  expect(fetch).toHaveBeenCalledTimes(1);

  await checkAIService(16000);
  expect(fetch).toHaveBeenCalledTimes(2);
});
