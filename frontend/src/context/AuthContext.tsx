import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import { Platform } from "react-native";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { api, clearToken, getToken, setToken } from "@/src/api/client";

export type User = {
  user_id: string;
  email: string;
  name: string;
  picture?: string | null;
  role: "admin" | "user";
};

type AuthState = {
  user: User | null;
  loading: boolean;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    const token = await getToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const data = await api<{ user: User }>("/auth/me");
      setUser(data.user);
    } catch {
      await clearToken();
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const processSessionId = useCallback(async (sessionId: string) => {
    try {
      const data = await api<{ session_token: string; user: User }>(
        "/auth/google/session",
        { method: "POST", body: { session_id: sessionId }, auth: false },
      );
      await setToken(data.session_token);
      setUser(data.user);
    } catch (e) {
      console.warn("Auth exchange failed", e);
    } finally {
      setLoading(false);
    }
  }, []);

  const parseSessionId = (url: string | null): string | null => {
    if (!url) return null;
    try {
      const idx = url.indexOf("session_id=");
      if (idx === -1) return null;
      const tail = url.substring(idx + "session_id=".length);
      const end = tail.indexOf("&");
      return decodeURIComponent(end === -1 ? tail : tail.substring(0, end));
    } catch {
      return null;
    }
  };

  useEffect(() => {
    // Cold-start deep link handling (mobile)
    (async () => {
      if (Platform.OS !== "web") {
        const initial = await Linking.getInitialURL();
        const sid = parseSessionId(initial);
        if (sid) {
          await processSessionId(sid);
          return;
        }
      } else {
        const sid = parseSessionId(window.location.href);
        if (sid) {
          window.history.replaceState(null, "", window.location.pathname);
          await processSessionId(sid);
          return;
        }
      }
      await refresh();
    })();

    const sub = Linking.addEventListener("url", (e) => {
      const sid = parseSessionId(e.url);
      if (sid) processSessionId(sid);
    });
    return () => sub.remove();
  }, [processSessionId, refresh]);

  const signIn = useCallback(async () => {
    const redirectUrl =
      Platform.OS === "web"
        ? window.location.origin + "/"
        : Linking.createURL("auth");
    const authUrl = `https://auth.emergentagent.com/?redirect=${encodeURIComponent(redirectUrl)}`;
    if (Platform.OS === "web") {
      window.location.href = authUrl;
      return;
    }
    const result = await WebBrowser.openAuthSessionAsync(authUrl, redirectUrl);
    if (result.type === "success" && result.url) {
      const sid = parseSessionId(result.url);
      if (sid) await processSessionId(sid);
    }
  }, [processSessionId]);

  const signOut = useCallback(async () => {
    try {
      await api("/auth/logout", { method: "POST" });
    } catch {}
    await clearToken();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, signIn, signOut, refresh }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
