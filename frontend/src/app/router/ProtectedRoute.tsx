import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../providers/AuthProvider';
import { ErrorState, LoadingState } from '../../components/ui/StateViews';
import type { UserRole } from '../../types/api';

export const ProtectedRoute: React.FC<{
  children: React.ReactNode;
  roles?: UserRole[];
}> = ({ children, roles }) => {
  const { user, isLoading, sessionError, farewell, refreshUser } = useAuth();
  const location = useLocation();

  if (isLoading) return <LoadingState message="Checking session..." />;
  if (!user && sessionError) return <ErrorState message={sessionError} onRetry={() => void refreshUser()} />;
  if (!user) {
    // After signing out, the next person should not land on this page.
    const state = farewell ? null : { from: location.pathname + location.search };
    return <Navigate to="/login" replace state={state} />;
  }
  if (roles && !roles.includes(user.role)) {
    return <Navigate to="/unauthorized" replace />;
  }

  return <>{children}</>;
};
