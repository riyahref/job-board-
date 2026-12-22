const { parseSender } = require('../../src/utils/email');

test.each([
  ['HireLens <a@b.co>', { name: 'HireLens', email: 'a@b.co' }],
  ['"Hire Lens" <a@b.co>', { name: 'Hire Lens', email: 'a@b.co' }],
  ['<a@b.co>', { name: 'HireLens', email: 'a@b.co' }],
  [' a@b.co ', { name: 'HireLens', email: 'a@b.co' }],
])('the sender %s is split into a name and an address', (value, expected) => {
  expect(parseSender(value)).toEqual(expected);
});
