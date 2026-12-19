# Dependency Compatibility Assessment — Phase 3.4

**Date:** 2026-12-19

| Dependency | Installed | Target | Breaking? | Used In | Decision |
|---|---|---|---|---|---|
| `cloudinary` | `1.41.3` | `2.x` | Yes (major) | `src/config/cloudinary.js`, `src/middleware/upload.js` | **Defer** — requires regression verification of `upload_stream`, `destroy`, and signed `url` options against live Cloudinary account. |
| `nodemailer` | `9.0.1` | `10.x` | Yes (major) | `src/utils/email.js` | **Defer** — mitigated HTML injection in `sendStatusUpdateEmail` via `escapeHtml()` in Phase 3.4; major upgrade scheduled separately. |
| `react-router-dom` | `6.28.0` | `7.x` | Yes (major) | `frontend/src/App.tsx`, pages | **Defer** — SPA does not use SSR `deserializeErrors()`; v7 migration scheduled separately. |
