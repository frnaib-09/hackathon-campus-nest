"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api, tokenStore } from "@/lib/api";
import { getDeviceId } from "@/lib/device";

const AuthContext = createContext(null);

export const ROLE_LABEL = { admin: "Administrator", teacher: "Teacher", student: "Student" };

export default function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  // false until we've checked localStorage + /me, so the navbar doesn't flash "Sign in" for signed-in users.
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const session = tokenStore.get() ? api.get("/auth/me").then(({ data }) => data.user) : Promise.resolve(null);
    session
      .then((u) => !cancelled && setUser(u))
      .catch((err) => {
        // 401: token expired. 403: account not approved / rejected (the server already revoked the token).
        if ([401, 403].includes(err?.response?.status)) tokenStore.clear();
      })
      .finally(() => !cancelled && setReady(true));
    return () => {
      cancelled = true;
    };
  }, []);

  const authenticate = useCallback(async (role, mode, payload) => {
    // The device ID binds a student account to this browser (anti-proxy attendance).
    const { data } = await api.post(`/auth/${role}/${mode}`, { ...payload, device_id: getDeviceId() });
    // New sign-ups get no token: an admin must approve the account first.
    if (data.pending || !data.token) return { pending: true, message: data.message, user: data.user };
    tokenStore.set(data.token);
    setUser(data.user);
    return data.user;
  }, []);

  const signOut = useCallback(async () => {
    try {
      await api.post("/auth/logout");
    } catch {
      // Token may already be invalid; signing out locally is what matters.
    }
    tokenStore.clear();
    setUser(null);
  }, []);

  const value = useMemo(() => ({ user, ready, authenticate, signOut, setUser }), [user, ready, authenticate, signOut]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
