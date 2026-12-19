# Frontend Architecture — HireLens

**Date:** 2026-12-19

- **Directory Structure (`frontend/src/`):**
  - `app/layouts/AppLayout.tsx`, `app/providers/AuthProvider.tsx`, `app/router/ProtectedRoute.tsx`
  - `components/ui/StateViews.tsx` (`LoadingState`, `EmptyState`, `ErrorState`, `StatusBadge`, `ErrorBoundary`)
  - `features/` (`auth`, `jobs`, `candidate`, `recruiter`, `interviews`, `notifications`, `admin`)
  - `services/api/client.ts` (centralized typed `apiRequest` with Bearer JWT & 401 handler)
  - `types/api.ts`, `styles/tokens.css` (responsive desktop/tablet/mobile CSS tokens)
