import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from './app/providers/AuthProvider';
import { AppLayout } from './app/layouts/AppLayout';
import { ProtectedRoute } from './app/router/ProtectedRoute';
import { ErrorBoundary } from './components/ui/StateViews';
import { LoginPage, RegisterPage, UnauthorizedPage, NotFoundPage } from './features/auth/AuthPages';
import { ForgotPasswordPage, ResetPasswordPage, SettingsPage, VerifyEmailPage } from './features/auth/AccountPages';
import { JobsListPage, JobDetailPage } from './features/jobs/JobsPages';
import {
  CandidateDashboardPage,
  CandidateResumesPage,
  CandidateApplicationsPage,
} from './features/candidate/CandidatePages';
import { CandidateProfilePage } from './features/candidate/ProfilePage';
import {
  RecruiterDashboardPage,
  RecruiterCompanyPage,
  RecruiterJobsPage,
  RecruiterApplicantsPage,
} from './features/recruiter/RecruiterPages';
import { CareerGapPage } from './features/ai/CareerGapPage';
import { TalentSearchPage } from './features/ai/TalentSearchPage';
import { InterviewsPage } from './features/interviews/InterviewsPage';
import { NotificationsPage } from './features/notifications/NotificationsPage';
import {
  AdminDashboardPage,
  AdminVerificationsPage,
  AdminUsersPage,
  AdminJobsModerationPage,
  AdminAuditLogPage,
} from './features/admin/AdminPages';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

export const App: React.FC = () => (
  <ErrorBoundary>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route element={<AppLayout />}>
              <Route path="/" element={<Navigate to="/jobs" replace />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />
              <Route path="/verify-email" element={<VerifyEmailPage />} />
              <Route path="/unauthorized" element={<UnauthorizedPage />} />
              <Route path="/jobs" element={<JobsListPage />} />
              <Route path="/jobs/:id" element={<JobDetailPage />} />

              <Route path="/candidate/dashboard" element={<ProtectedRoute roles={['candidate']}><CandidateDashboardPage /></ProtectedRoute>} />
              <Route path="/candidate/profile" element={<ProtectedRoute roles={['candidate']}><CandidateProfilePage /></ProtectedRoute>} />
              <Route path="/candidate/resumes" element={<ProtectedRoute roles={['candidate']}><CandidateResumesPage /></ProtectedRoute>} />
              <Route path="/candidate/applications" element={<ProtectedRoute roles={['candidate']}><CandidateApplicationsPage /></ProtectedRoute>} />
              <Route path="/candidate/career" element={<ProtectedRoute roles={['candidate']}><CareerGapPage /></ProtectedRoute>} />

              <Route path="/recruiter/dashboard" element={<ProtectedRoute roles={['company', 'admin']}><RecruiterDashboardPage /></ProtectedRoute>} />
              <Route path="/recruiter/company" element={<ProtectedRoute roles={['company', 'admin']}><RecruiterCompanyPage /></ProtectedRoute>} />
              <Route path="/recruiter/jobs" element={<ProtectedRoute roles={['company', 'admin']}><RecruiterJobsPage /></ProtectedRoute>} />
              <Route path="/recruiter/applicants" element={<ProtectedRoute roles={['company', 'admin']}><RecruiterApplicantsPage /></ProtectedRoute>} />
              <Route path="/recruiter/talent" element={<ProtectedRoute roles={['company']}><TalentSearchPage /></ProtectedRoute>} />

              <Route path="/interviews" element={<ProtectedRoute><InterviewsPage /></ProtectedRoute>} />
              <Route path="/settings" element={<ProtectedRoute><SettingsPage /></ProtectedRoute>} />
              <Route path="/notifications" element={<ProtectedRoute><NotificationsPage /></ProtectedRoute>} />

              <Route path="/admin/dashboard" element={<ProtectedRoute roles={['admin']}><AdminDashboardPage /></ProtectedRoute>} />
              <Route path="/admin/verifications" element={<ProtectedRoute roles={['admin']}><AdminVerificationsPage /></ProtectedRoute>} />
              <Route path="/admin/users" element={<ProtectedRoute roles={['admin']}><AdminUsersPage /></ProtectedRoute>} />
              <Route path="/admin/jobs" element={<ProtectedRoute roles={['admin']}><AdminJobsModerationPage /></ProtectedRoute>} />
              <Route path="/admin/audit" element={<ProtectedRoute roles={['admin']}><AdminAuditLogPage /></ProtectedRoute>} />

              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  </ErrorBoundary>
);

export default App;
