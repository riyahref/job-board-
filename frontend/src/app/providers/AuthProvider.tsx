import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { apiRequest, ApiError, getStoredToken, setStoredToken, registerUnauthorizedHandler, TOKEN_KEY } from '../../services/api/client';
import { clearToasts } from '../../components/ui/Toasts';
import { forgetSavedJobs } from '../../features/jobs/savedJobs';
import { errorText } from '../../services/format';
import type { UserProfile, UserRole } from '../../types/api';

interface Session {
  token: string;
  user: UserProfile;
}

export type DemoRole = Extract<UserRole, 'candidate' | 'company'>;

interface AuthContextValue {
  user: UserProfile | null;
  isLoading: boolean;
  /** Why the session could not be checked. The user may still be signed in. */
  sessionError: string;
  /** Set when the user chose to leave, with what to tell them on the sign-in page. */
  farewell: { notice: string } | null;
  login: (email: string, password: string) => Promise<UserProfile>;
  /** Opens a shared demo account. The server signs in; there is no password. */
  openDemo: (role: DemoRole) => Promise<UserProfile>;
  register: (name: string, email: string, password: string, role: Extract<UserRole, 'candidate' | 'company'>) => Promise<UserProfile>;
  /** Always signs out here, even when the server cannot end the session. */
  logout: () => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  deleteAccount: (password: string) => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(Boolean(getStoredToken()));
  const [sessionError, setSessionError] = useState('');
  const [farewell, setFarewell] = useState<AuthContextValue['farewell']>(null);

  const clearSession = useCallback(() => {
    setStoredToken(null);
    setUser(null);
    clearToasts();
    queryClient.clear(); // The next person on this browser must not see this one's data.
  }, [queryClient]);

  const startSession = ({ token, user: next }: Session) => {
    queryClient.clear();
    setStoredToken(token);
    setSessionError('');
    setFarewell(null);
    setUser(next);
    return next;
  };

  const refreshUser = useCallback(async () => {
    if (!getStoredToken()) {
      setUser(null);
      setIsLoading(false);
      return;
    }
    try {
      const res = await apiRequest<{ user: UserProfile }>('/auth/me');
      setUser(res.data.user);
      setSessionError('');
    } catch (err) {
      // Only a refusal ends the session. A server that is briefly away must not sign people out.
      if (err instanceof ApiError && [401, 403, 404].includes(err.status)) clearSession();
      else setSessionError(errorText(err));
    } finally {
      setIsLoading(false);
    }
  }, [clearSession]);

  useEffect(() => {
    registerUnauthorizedHandler(clearSession);
    void refreshUser();
  }, [clearSession, refreshUser]);

  // Signing in or out in another tab changes the token for this one too. Without this, one person's
  // pages would stay on screen while requests are already sent as the other.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== TOKEN_KEY || e.oldValue === e.newValue) return;
      setUser(null);
      clearToasts();
      queryClient.clear();
      setIsLoading(Boolean(e.newValue));
      void refreshUser();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [queryClient, refreshUser]);

  const post = async (path: string, body: unknown, method = 'POST') =>
    (await apiRequest<Session>(path, { method, body: JSON.stringify(body) })).data;

  const value: AuthContextValue = {
    user,
    isLoading,
    sessionError,
    farewell,
    refreshUser,
    login: async (email, password) => startSession(await post('/auth/login', { email, password })),
    openDemo: async (role) => startSession(await post('/auth/demo', { role })),
    register: async (name, email, password, role) =>
      startSession(await post('/auth/register', { name, email, password, role })),
    logout: async () => {
      let notice = '';
      try {
        await apiRequest('/auth/logout', { method: 'POST' });
      } catch {
        notice = 'You are signed out on this device, but the server could not end the session. It expires by itself.';
      }
      setFarewell({ notice });
      clearSession();
    },
    changePassword: async (currentPassword, newPassword) => {
      startSession(await post('/auth/password', { currentPassword, newPassword }, 'PATCH'));
    },
    deleteAccount: async (password) => {
      await post('/auth/account', { password }, 'DELETE');
      if (user) forgetSavedJobs(user._id);
      setFarewell({ notice: 'Your account was deleted.' });
      clearSession();
    },
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = (): AuthContextValue => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
};
