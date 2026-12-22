import React, { lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './app/providers/AuthProvider';
import { AccountLayout } from './app/layouts/AccountLayout';
import { PublicLayout } from './app/layouts/PublicLayout';
import { WorkspaceLayout } from './app/layouts/WorkspaceLayout';
import { ProtectedRoute } from './app/router/ProtectedRoute';
import { BASE } from './app/router/paths';
import { ErrorBoundary, LoadingState } from './components/ui/StateViews';
import { Toasts } from './components/ui/Toasts';
import type { UserRole } from './types/api';

/** A page loaded when it is first opened, so that visitors do not download the workspaces. */
function page<M, K extends keyof M>(load: () => Promise<M>, name: K) {
  return lazy(async () => ({ default: (await load())[name] as React.ComponentType }));
}

const marketing = () => import('./features/marketing/MarketingPages');
const HomePage = page(() => import('./features/marketing/HomePage'), 'HomePage');
const ProductPage = page(marketing, 'ProductPage');
const AboutPage = page(marketing, 'AboutPage');

const auth = () => import('./features/auth/AuthPages');
const LoginPage = page(auth, 'LoginPage');
const RegisterPage = page(auth, 'RegisterPage');
const UnauthorizedPage = page(auth, 'UnauthorizedPage');
const NotFoundPage = page(auth, 'NotFoundPage');
const account = () => import('./features/auth/AccountPages');
const ForgotPasswordPage = page(account, 'ForgotPasswordPage');
const ResetPasswordPage = page(account, 'ResetPasswordPage');
const VerifyEmailPage = page(account, 'VerifyEmailPage');
const SettingsPage = page(account, 'SettingsPage');

const JobsListPage = page(() => import('./features/jobs/JobsListPage'), 'JobsListPage');
const JobDetailPage = page(() => import('./features/jobs/JobDetailPage'), 'JobDetailPage');
const InterviewsPage = page(() => import('./features/interviews/InterviewsPage'), 'InterviewsPage');
const NotificationsPage = page(() => import('./features/notifications/NotificationsPage'), 'NotificationsPage');

const CandidateDashboardPage = page(() => import('./features/candidate/DashboardPage'), 'CandidateDashboardPage');
const SavedJobsPage = page(() => import('./features/candidate/SavedJobsPage'), 'SavedJobsPage');
const ResumePage = page(() => import('./features/candidate/ResumePages'), 'ResumePage');
const ResumeAnalysisPage = page(() => import('./features/candidate/ResumePages'), 'ResumeAnalysisPage');
const CandidateApplicationsPage = page(() => import('./features/candidate/ApplicationPages'), 'CandidateApplicationsPage');
const CandidateApplicationPage = page(() => import('./features/candidate/ApplicationPages'), 'CandidateApplicationPage');
const CandidateProfilePage = page(() => import('./features/candidate/ProfilePage'), 'CandidateProfilePage');
const AtsCheckPage = page(() => import('./features/ats/AtsCheckPage'), 'AtsCheckPage');
const CareerGapPage = page(() => import('./features/ai/CareerGapPage'), 'CareerGapPage');

const RecruiterDashboardPage = page(() => import('./features/recruiter/DashboardPage'), 'RecruiterDashboardPage');
const RecruiterCompanyPage = page(() => import('./features/recruiter/CompanyPage'), 'RecruiterCompanyPage');
const recruiterJobs = () => import('./features/recruiter/JobPages');
const RecruiterJobsPage = page(recruiterJobs, 'RecruiterJobsPage');
const NewJobPage = page(recruiterJobs, 'NewJobPage');
const RecruiterJobPage = page(recruiterJobs, 'RecruiterJobPage');
const EditJobPage = page(recruiterJobs, 'EditJobPage');
const applicants = () => import('./features/recruiter/ApplicantPages');
const RecruiterApplicantsPage = page(applicants, 'RecruiterApplicantsPage');
const RecruiterApplicantPage = page(applicants, 'RecruiterApplicantPage');
const TalentSearchPage = page(() => import('./features/ai/TalentSearchPage'), 'TalentSearchPage');

const admin = () => import('./features/admin/AdminPages');
const AdminDashboardPage = page(admin, 'AdminDashboardPage');
const AdminVerificationsPage = page(admin, 'AdminVerificationsPage');
const AdminUsersPage = page(admin, 'AdminUsersPage');
const AdminJobsModerationPage = page(admin, 'AdminJobsModerationPage');
const AdminAuditLogPage = page(admin, 'AdminAuditLogPage');

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

/** Pages for everyone: in the workspace for people who are signed in, on the public site otherwise. */
const SharedLayout: React.FC = () => {
  const { user, isLoading } = useAuth();
  if (isLoading) return <div className="night wrap page"><LoadingState message="Checking session..." /></div>;
  return user ? <WorkspaceLayout /> : <PublicLayout padded />;
};

const Workspace: React.FC<{ role: UserRole }> = ({ role }) => (
  <ProtectedRoute roles={[role]}><WorkspaceLayout /></ProtectedRoute>
);

/** Candidates read jobs in their workspace. */
const JobsEntry: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const { pathname, search } = useLocation();
  return user?.role === 'candidate' ? <Navigate to={`/candidate${pathname}${search}`} replace /> : <>{children}</>;
};

/** Addresses from before the workspaces were separated. Emails and bookmarks may still use them. */
const Moved: React.FC<{ to: string }> = ({ to }) => <Navigate to={to + useLocation().search} replace />;
const MovedToWorkspace: React.FC<{ page: string }> = ({ page: name }) => {
  const { user } = useAuth();
  return <ProtectedRoute><Moved to={user ? `${BASE[user.role]}/${name}` : '/login'} /></ProtectedRoute>;
};

const common = (
  <>
    <Route path="notifications" element={<NotificationsPage />} />
    <Route path="settings" element={<SettingsPage />} />
    <Route path="*" element={<NotFoundPage />} />
  </>
);

export const App: React.FC = () => (
  <ErrorBoundary>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route element={<PublicLayout />}>
              <Route path="/" element={<HomePage />} />
              <Route path="/product" element={<ProductPage />} />
              <Route path="/about" element={<AboutPage />} />
            </Route>

            <Route element={<AccountLayout />}>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />
            </Route>

            <Route element={<SharedLayout />}>
              <Route path="/jobs" element={<JobsEntry><JobsListPage /></JobsEntry>} />
              <Route path="/jobs/:jobId" element={<JobsEntry><JobDetailPage /></JobsEntry>} />
              <Route path="/verify-email" element={<VerifyEmailPage />} />
              <Route path="/unauthorized" element={<UnauthorizedPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Route>

            <Route path="/candidate" element={<Workspace role="candidate" />}>
              <Route index element={<Navigate to="dashboard" replace />} />
              <Route path="dashboard" element={<CandidateDashboardPage />} />
              <Route path="jobs" element={<JobsListPage />} />
              <Route path="jobs/:jobId" element={<JobDetailPage />} />
              <Route path="saved-jobs" element={<SavedJobsPage />} />
              <Route path="resume" element={<ResumePage />} />
              <Route path="resume/analysis" element={<ResumeAnalysisPage />} />
              <Route path="career" element={<CareerGapPage />} />
              <Route path="ats" element={<AtsCheckPage />} />
              <Route path="interviews" element={<Moved to="/candidate/applications" />} />
              <Route path="applications" element={<CandidateApplicationsPage />} />
              <Route path="applications/:applicationId" element={<CandidateApplicationPage />} />
              <Route path="profile" element={<CandidateProfilePage />} />
              <Route path="resumes" element={<Moved to="/candidate/resume" />} />
              {common}
            </Route>

            <Route path="/recruiter" element={<Workspace role="company" />}>
              <Route index element={<Navigate to="dashboard" replace />} />
              <Route path="dashboard" element={<RecruiterDashboardPage />} />
              <Route path="jobs" element={<RecruiterJobsPage />} />
              <Route path="jobs/new" element={<NewJobPage />} />
              <Route path="jobs/:jobId" element={<RecruiterJobPage />} />
              <Route path="jobs/:jobId/edit" element={<EditJobPage />} />
              <Route path="applicants" element={<RecruiterApplicantsPage />} />
              <Route path="applicants/:applicationId" element={<RecruiterApplicantPage />} />
              <Route path="interviews" element={<InterviewsPage />} />
              <Route path="talent" element={<TalentSearchPage />} />
              <Route path="company" element={<RecruiterCompanyPage />} />
              {common}
            </Route>

            <Route path="/admin" element={<Workspace role="admin" />}>
              <Route index element={<Navigate to="dashboard" replace />} />
              <Route path="dashboard" element={<AdminDashboardPage />} />
              <Route path="users" element={<AdminUsersPage />} />
              <Route path="companies" element={<AdminVerificationsPage />} />
              <Route path="jobs" element={<AdminJobsModerationPage />} />
              <Route path="interviews" element={<InterviewsPage />} />
              <Route path="audit-logs" element={<AdminAuditLogPage />} />
              <Route path="verifications" element={<Moved to="/admin/companies" />} />
              <Route path="audit" element={<Moved to="/admin/audit-logs" />} />
              {common}
            </Route>

            <Route path="/interviews" element={<MovedToWorkspace page="interviews" />} />
            <Route path="/notifications" element={<MovedToWorkspace page="notifications" />} />
            <Route path="/settings" element={<MovedToWorkspace page="settings" />} />
          </Routes>
          <Toasts />
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  </ErrorBoundary>
);

export default App;
