import { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { api, ApiRequestError } from "./api";
import { deriveKey } from "./crypto";
import type { SessionUser } from "../../shared/types";

interface AuthValue {
  user: SessionUser | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    api<{ user: SessionUser | null }>("/api/auth/me")
      .then((d) => alive && setUser(d.user))
      .catch(() => alive && setUser(null))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const passKey = await deriveKey(password, "acct");
    try {
      const d = await api<{ user: SessionUser }>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, passKey }),
      });
      setUser(d.user);
    } catch (e) {
      throw e instanceof ApiRequestError ? e : new Error("Sign-in failed.");
    }
  }, []);

  const register = useCallback(async (email: string, password: string) => {
    if (password.length < 8) throw new Error("Password must be at least 8 characters.");
    const passKey = await deriveKey(password, "acct");
    try {
      const d = await api<{ user: SessionUser }>("/api/auth/register", {
        method: "POST",
        body: JSON.stringify({ email, passKey }),
      });
      setUser(d.user);
    } catch (e) {
      throw e instanceof ApiRequestError ? e : new Error("Sign-up failed.");
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await api("/api/auth/logout", { method: "POST", body: JSON.stringify({}) });
    } finally {
      setUser(null);
    }
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
