/**
 * tests/fixtures/routeAccess.json lists exactly the routes that exist and who may call each one.
 * tests/live/integrations.test.js then checks every guarded route against it, so a new route without an entry fails here.
 */
const fs = require('fs');
const path = require('path');
const routeAccess = require('../fixtures/routeAccess.json');

const root = path.join(__dirname, '../..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

test('the route access table matches the routes', () => {
  const app = read('src/app.js');
  const existing = [...app.matchAll(/app\.use\('\/api\/v1(\/\w+)', (\w+)\)/g)].flatMap(([, prefix, file]) =>
    [...read(`src/routes/${file}.js`).matchAll(/router\.(get|post|put|patch|delete)\(\s*'([^']*)'/g)].map(
      ([, method, route]) => `${method.toUpperCase()} ${prefix}${route === '/' ? '' : route}`
    )
  );
  const listed = routeAccess.map((r) => r.route);
  expect(existing.length).toBeGreaterThan(50);
  expect(listed.sort()).toEqual(existing.sort());
  expect(routeAccess.every((r) => r.access)).toBe(true);
});
