/**
 * Browser tests. They write to and empty the database and Redis they are given: use throwaway ones, never .env.
 *
 * 1. MongoDB on 127.0.0.1:27117 and Redis on 127.0.0.1:6479, both empty.
 * 2. AI service:  cd ai-service && AI_INTERNAL_SECRET=dev-internal-secret LLM_PROVIDER=deterministic \
 *                   python -m uvicorn app.main:app --port 18000
 * 3. API, with every setting given so that nothing comes from .env. Files and email go to local stand-ins
 *    that the specs start on ports 15099 and 15025:
 *      NODE_ENV=development PORT=15000 MONGO_URI=mongodb://127.0.0.1:27117/hirelens_live_test \
 *      REDIS_URL= REDIS_HOST=127.0.0.1 REDIS_PORT=6479 REDIS_PASSWORD= \
 *      AI_SERVICE_URL=http://127.0.0.1:18000 AI_INTERNAL_SECRET=dev-internal-secret AI_WORKER_MODE= \
 *      JWT_SECRET=e2e-only-secret JWT_EXPIRES_IN=1d CLIENT_URL=http://127.0.0.1:15173 \
 *      CLOUDINARY_URL='cloudinary://none:none@none?upload_prefix=http://127.0.0.1:15099' \
 *      CLOUDINARY_CLOUD_NAME=none CLOUDINARY_API_KEY=none CLOUDINARY_API_SECRET=none \
 *      RESEND_API_KEY=test-key RESEND_API_URL=http://127.0.0.1:15025 EMAIL_FROM=test@hirelens.test node server.js
 * 4. Frontend:  cd frontend && API_PROXY_TARGET=http://127.0.0.1:15000 npx vite --host 127.0.0.1 --port 15173 --strictPort
 * 5. E2E_BASE_URL=http://127.0.0.1:15173 E2E_API_URL=http://127.0.0.1:15000/api/v1 \
 *    E2E_SEED_MONGO_URI=mongodb://127.0.0.1:27117/hirelens_live_test \
 *    npx playwright test -c tests/e2e/playwright.config.ts <folder>/
 *    Run one folder at a time and flush Redis between them: ten registrations per address are allowed in 15 minutes.
 *
 * layout/ opens every route at five widths. E2E_SHOTS=<folder> saves pictures; E2E_AXE=<path to axe.min.js> also
 * runs axe-core, installed outside the repository.
 */
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  timeout: 45_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: process.env.E2E_BASE_URL || 'http://127.0.0.1:3000',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
});
