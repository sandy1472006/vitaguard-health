import { onAuthStateChanged } from 'firebase/auth';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { auth, signInWithGooglePopup, signOutFirebase } from '../lib/firebase';

export interface AuthUser {
  id: number;
  uid: string;
  email: string;
  role: 'patient' | 'doctor' | 'admin';
  fullName: string;
  phoneNumber?: string | null;
  status: string;
  patientId?: number | null;
  doctorId?: number | null;
  doctorApprovalStatus?: string | null;
}

export interface RealtimeEvent {
  type: string;
  payload: unknown;
  receivedAt: number;
}

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  loading: boolean;
  wsConnected: boolean;
  lastEvent: RealtimeEvent | null;
  setSession: (token: string | null, user: AuthUser | null) => void;
  apiFetch: (input: string, init?: RequestInit) => Promise<Response>;
  refreshMe: () => Promise<AuthUser | null>;
  signInGoogle: () => Promise<string>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [wsConnected, setWsConnected] = useState(false);
  const [lastEvent, setLastEvent] = useState<RealtimeEvent | null>(null);
  const tokenRef = useRef<string | null>(null);

  const setSession = useCallback((nextToken: string | null, nextUser: AuthUser | null) => {
    tokenRef.current = nextToken;
    setToken(nextToken);
    setUser(nextUser);
  }, []);

  const getActiveBearerToken = useCallback(async (): Promise<string | null> => {
    if (tokenRef.current) return tokenRef.current;
    await auth.authStateReady();
    if (auth.currentUser) {
      const idToken = await auth.currentUser.getIdToken();
      tokenRef.current = idToken;
      setToken(idToken);
      return idToken;
    }
    return null;
  }, []);

  const apiFetch = useCallback(
    async (input: string, init: RequestInit = {}) => {
      const activeToken = await getActiveBearerToken();
      const headers = new Headers(init.headers);
      if (activeToken) {
        headers.set('Authorization', `Bearer ${activeToken}`);
      }
      if (typeof init.body === 'string' && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      return fetch(input, { ...init, headers });
    },
    [getActiveBearerToken],
  );

  const refreshMe = useCallback(async (): Promise<AuthUser | null> => {
    const activeToken = await getActiveBearerToken();
    if (!activeToken) {
      setUser(null);
      return null;
    }
    try {
      const res = await fetch('/api/auth/me', {
        headers: { Authorization: `Bearer ${activeToken}` },
      });
      if (!res.ok) {
        return null;
      }
      const data = (await res.json()) as { user: AuthUser };
      setUser(data.user);
      return data.user;
    } catch {
      return null;
    }
  }, [getActiveBearerToken]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser && !tokenRef.current) {
        try {
          const idToken = await fbUser.getIdToken();
          tokenRef.current = idToken;
          setToken(idToken);
          await refreshMe();
        } catch {
          // Wait for explicit portal onboarding if user hasn't registered profile yet
        }
      }
      setLoading(false);
    });
    return () => unsub();
  }, [refreshMe]);

  // Real-time WebSocket connection for authenticated users
  useEffect(() => {
    if (!user || !token) {
      setWsConnected(false);
      return;
    }

    let ws: WebSocket | null = null;
    let cancelled = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = async () => {
      try {
        const activeToken = (await getActiveBearerToken()) ?? token;
        if (cancelled || !activeToken) return;
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const url = `${protocol}//${window.location.host}/ws?token=${encodeURIComponent(activeToken)}`;
        ws = new WebSocket(url);

        ws.onopen = () => {
          if (!cancelled) setWsConnected(true);
        };

        ws.onmessage = (event) => {
          try {
            const parsed = JSON.parse(event.data as string) as { type: string; payload: unknown };
            setLastEvent({
              type: parsed.type,
              payload: parsed.payload,
              receivedAt: Date.now(),
            });
          } catch {
            // Ignore malformed socket frames
          }
        };

        ws.onclose = () => {
          if (!cancelled) {
            setWsConnected(false);
            reconnectTimer = setTimeout(connect, 4000);
          }
        };

        ws.onerror = () => {
          ws?.close();
        };
      } catch {
        // Ignore transient ws failure
      }
    };

    connect();

    return () => {
      cancelled = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      ws?.close();
      setWsConnected(false);
    };
  }, [user, token, getActiveBearerToken]);

  const signInGoogle = useCallback(async () => {
    const result = await signInWithGooglePopup();
    const idToken = await result.user.getIdToken();
    tokenRef.current = idToken;
    setToken(idToken);
    return idToken;
  }, []);

  const logout = useCallback(async () => {
    tokenRef.current = null;
    setToken(null);
    setUser(null);
    try {
      await signOutFirebase();
    } catch {
      // Ignore Firebase signOut if local session
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        wsConnected,
        lastEvent,
        setSession,
        apiFetch,
        refreshMe,
        signInGoogle,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
