const { parseSender, sendRecruiterEmail } = require('../../src/utils/email');

test.each([
  ['HireLens <a@b.co>', { name: 'HireLens', email: 'a@b.co' }],
  ['"Hire Lens" <a@b.co>', { name: 'Hire Lens', email: 'a@b.co' }],
  ['<a@b.co>', { name: 'HireLens', email: 'a@b.co' }],
  [' a@b.co ', { name: 'HireLens', email: 'a@b.co' }],
])('the sender %s is split into a name and an address', (value, expected) => {
  expect(parseSender(value)).toEqual(expected);
});

test('nothing is sent to demo accounts, whose addresses cannot exist', () => {
  const fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: false, status: 400, json: async () => ({}), headers: new Map() });
  Object.assign(process.env, { BREVO_API_KEY: 'key', EMAIL_FROM: 'a@b.co' });
  const send = (email) => sendRecruiterEmail({ event: 'application', name: 'A', email, jobTitle: 'B' });
  send('recruiter@demo.hirelens.invalid');
  expect(fetchMock).not.toHaveBeenCalled();
  send('someone@example.com');
  expect(fetchMock).toHaveBeenCalledTimes(1);
  delete process.env.BREVO_API_KEY;
  delete process.env.EMAIL_FROM;
  fetchMock.mockRestore();
});
