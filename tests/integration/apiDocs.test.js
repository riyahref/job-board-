/** The API reference lists exactly the routes that exist. */
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '../..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

test('docs/product-completion/API.md matches the routes', () => {
  const app = read('src/app.js');
  const existing = [...app.matchAll(/app\.use\('\/api\/v1(\/\w+)', (\w+)\)/g)].flatMap(([, prefix, file]) =>
    [...read(`src/routes/${file}.js`).matchAll(/router\.(get|post|put|patch|delete)\(\s*'([^']*)'/g)].map(
      ([, method, route]) => `${method.toUpperCase()} ${prefix}${route === '/' ? '' : route}`
    )
  );
  const documented = [...read('docs/product-completion/API.md').matchAll(/^\| `([A-Z]+ \/[^`]*)`/gm)].map((m) => m[1]);
  expect(existing.length).toBeGreaterThan(50);
  expect(documented.sort()).toEqual(existing.sort());
});
