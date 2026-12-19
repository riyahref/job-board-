# Running the tests

The live and browser tests **write to and empty the database and Redis they are given**. Use throwaway ones, never those in `.env`. They need no real Cloudinary or email account: small local servers on ports 15099 and 15025 take their place.

## Quick checks

```bash
npm test && npm run lint
cd frontend && npm run typecheck && npm test      # Node 22.12 or newer
cd ai-service && python -m pytest -q
cd ai-service && python -m evaluation.run_eval    # synthetic data
```

## Live tests

```bash
docker run -d --rm --name test-mongo -p 127.0.0.1:27117:27017 mongo:7
docker run -d --rm --name test-redis -p 127.0.0.1:6479:6379 redis:7-alpine
cd ai-service && AI_INTERNAL_SECRET=dev-internal-secret python -m uvicorn app.main:app --port 18000   # second terminal

export LIVE_MONGO_URI=mongodb://127.0.0.1:27117/hirelens_live_test LIVE_REDIS_PORT=6479 LIVE_AI_URL=http://127.0.0.1:18000
npm run test:live
```

## Browser tests

Start the API (terminal 3) and the frontend (terminal 4) against the same services. Every setting is given here so that nothing is taken from `.env`.

```bash
NODE_ENV=development PORT=15000 MONGO_URI=mongodb://127.0.0.1:27117/hirelens_live_test \
REDIS_URL= REDIS_HOST=127.0.0.1 REDIS_PORT=6479 REDIS_PASSWORD= \
AI_SERVICE_URL=http://127.0.0.1:18000 AI_INTERNAL_SECRET=dev-internal-secret AI_WORKER_MODE= \
JWT_SECRET=e2e-only-secret JWT_EXPIRES_IN=1d CLIENT_URL=http://127.0.0.1:15173 \
CLOUDINARY_URL='cloudinary://none:none@none?upload_prefix=http://127.0.0.1:15099' \
CLOUDINARY_CLOUD_NAME=none CLOUDINARY_API_KEY=none CLOUDINARY_API_SECRET=none \
EMAIL_HOST=127.0.0.1 EMAIL_PORT=15025 EMAIL_USER= EMAIL_PASS= EMAIL_FROM=test@hirelens.local node server.js

cd frontend && API_PROXY_TARGET=http://127.0.0.1:15000 npx vite --host 127.0.0.1 --port 15173 --strictPort
```

```bash
export E2E_BASE_URL=http://127.0.0.1:15173 E2E_API_URL=http://127.0.0.1:15000/api/v1
export E2E_SEED_MONGO_URI=mongodb://127.0.0.1:27117/hirelens_live_test
for spec in candidate/ recruiter/ security/ ai/ product/; do
  docker exec test-redis redis-cli flushall   # ten registrations per address are allowed in 15 minutes
  npx playwright test -c tests/e2e/playwright.config.ts $spec
done
```
