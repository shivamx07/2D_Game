import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest, setAuthTokens } from '../lib/api';
import type { AuthUser } from '../types';

interface SessionResponse {
  user: AuthUser | null;
  csrfToken: string;
  adminConfigured: boolean;
  adminEmailHint: string;
}

interface AuthMutationResponse {
  user: AuthUser;
  token: string;
  csrfToken: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  adminConfigured: boolean;
  adminEmailHint: string;
  refreshSession: () => Promise<void>;
  login: (email: string, password: string) => Promise<AuthUser>;
  register: (input: {
    fullName: string;
    email: string;
    password: string;
    confirmPassword: string;
  }) => Promise<AuthUser>;
  claimAdmin: (input: {
    fullName: string;
    email: string;
    password: string;
    confirmPassword: string;
  }) => Promise<AuthUser>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [adminConfigured, setAdminConfigured] = useState(true);
  const [adminEmailHint, setAdminEmailHint] = useState('admin@wayfare.in');

  const refreshSession = useCallback(async () => {
    try {
      const data = await apiRequest<SessionResponse>('/api/auth/session');
      setAuthTokens({ csrfToken: data.csrfToken });
      setUser(data.user);
      setAdminConfigured(data.adminConfigured);
      setAdminEmailHint(data.adminEmailHint || 'admin@wayfare.in');
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  const login = useCallback(async (email: string, password: string) => {
    const data = await apiRequest<AuthMutationResponse>('/api/auth/login', {
      method: 'POST',
      body: { email, password },
    });
    setAuthTokens({ sessionToken: data.token, csrfToken: data.csrfToken });
    setUser(data.user);
    return data.user;
  }, []);

  const register = useCallback(
    async (input: {
      fullName: string;
      email: string;
      password: string;
      confirmPassword: string;
    }) => {
      const data = await apiRequest<AuthMutationResponse>('/api/auth/register', {
        method: 'POST',
        body: input,
      });
      setAuthTokens({ sessionToken: data.token, csrfToken: data.csrfToken });
      setUser(data.user);
      return data.user;
    },
    [],
  );

  const claimAdmin = useCallback(
    async (input: {
      fullName: string;
      email: string;
      password: string;
      confirmPassword: string;
    }) => {
      const data = await apiRequest<AuthMutationResponse>('/api/auth/admin-setup', {
        method: 'POST',
        body: input,
      });
      setAuthTokens({ sessionToken: data.token, csrfToken: data.csrfToken });
      setUser(data.user);
      setAdminConfigured(true);
      return data.user;
    },
    [],
  );

  const logout = useCallback(async () => {
    try {
      const res = await apiRequest<{ ok: boolean; csrfToken: string }>('/api/auth/logout', {
        method: 'POST',
      });
      setAuthTokens({ sessionToken: null, csrfToken: res.csrfToken });
    } catch {
      setAuthTokens({ sessionToken: null });
    }
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        adminConfigured,
        adminEmailHint,
        refreshSession,
        login,
        register,
        claimAdmin,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
