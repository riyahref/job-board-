/**
 * Checks a deployed HireLens from the outside. It reads only, apart from opening one demo session.
 *
 *   node scripts/check-deploy.js https://<website> https://<api>
 *
 * A sleeping free server may need a minute to answer the first request.
 */
const [site, api] = process.argv.slice(2).map((a) => a.replace(/\/+$/, ''));
if (![site, api].every((a) => /^https?:\/\/[^/]+$/.test(a || ''))) {
  console.error('Usage: node scripts/check-deploy.js https://<website> https://<api>');
  process.exit(1);
}

const get = (url, options = {}) => fetch(url, { signal: AbortSignal.timeout(90_000), ...options });
let failed = 0;
const check = async (name, run) => {
  try {
    const problem = await run();
    if (problem) throw new Error(problem);
    console.log(`ok    ${name}`);
  } catch (err) {
    failed += 1;
    console.log(`FAIL  ${name}: ${err.message}`);
  }
};

(async () => {
  await check('the API is awake', async () => (await get(`${api}/health`)).status !== 200 && 'no answer from /health');
  await check('MongoDB, Redis and the AI service are ready', async () => {
    const { dependencies } = await (await get(`${api}/api/readyz`)).json();
    const missing = Object.entries(dependencies).filter(([, state]) => state !== 'ready');
    return missing.map((m) => m.join(' is ')).join(', ');
  });
  await check('the API lets this website in (CLIENT_URL)', async () => {
    const allowed = (await get(`${api}/health`, { headers: { Origin: site } })).headers.get('access-control-allow-origin');
    return allowed !== site && `it allows ${allowed}`;
  });
  await check('the API does not run in development mode', async () => {
    const body = await (await get(`${api}/api/v1/nothing-here`)).text();
    return /"stack"/.test(body) && 'errors show a stack trace';
  });

  let page = '';
  await check('the website opens', async () => {
    const res = await get(site);
    page = await res.text();
    return !(res.ok && page.includes('id="root"')) && `status ${res.status}`;
  });
  await check('refreshing an inner page works', async () => {
    const res = await get(`${site}/candidate/dashboard`);
    return !(res.ok && (await res.text()).includes('id="root"')) && `status ${res.status}`;
  });
  await check('the website sends its security headers and may call this API', async () => {
    const { headers } = await get(site);
    const policy = headers.get('content-security-policy') || '';
    if (headers.get('x-frame-options') !== 'DENY') return 'X-Frame-Options is missing';
    return !policy.includes(api) && 'connect-src does not name the API (frontend/vercel.json)';
  });
  await check('the website was built for this API (VITE_API_BASE_URL)', async () => {
    const script = page.match(/src="(\/assets\/[^"]+\.js)"/)?.[1];
    const files = [script, ...[...page.matchAll(/href="(\/assets\/[^"]+\.js)"/g)].map((m) => m[1])].filter(Boolean);
    const code = await Promise.all(files.map(async (f) => (await get(site + f)).text()));
    return !code.some((c) => c.includes(`${api}/api/v1`)) && 'its address is not in the website';
  });

  for (const role of ['candidate', 'company']) {
    await check(`the demo opens as ${role}`, async () => {
      const res = await get(`${api}/api/v1/auth/demo`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role }),
      });
      return res.status !== 200 && `${(await res.json()).message} (DEMO_MODE and npm run demo:seed)`;
    });
  }
  await check('there are jobs to look at', async () => {
    const { meta } = await (await get(`${api}/api/v1/jobs?limit=1`)).json();
    return !meta?.total && 'the list is empty';
  });

  console.log(failed ? `\n${failed} to fix.` : '\nEverything answers.');
  process.exitCode = failed ? 1 : 0;
})();
