import {
  createContext,
  createElement,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { api } from "./api";
import { clearToken, getToken, setToken } from "./session";
import type { User } from "./types";

type AuthValue = {
  ready: boolean;
  user: User | null;
  signIn: (token: string, user: User) => Promise<void>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
};

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);

  async function refresh() {
    const token = await getToken();
    if (!token) {
      setUser(null);
      return;
    }
    try {
      const data = await api<{ user: User | null }>("/auth/me");
      setUser(data.user);
      if (!data.user) {
        await clearToken();
      }
    } catch {
      setUser(null);
    }
  }

  useEffect(() => {
    refresh().finally(() => setReady(true));
  }, []);

  const value = useMemo<AuthValue>(
    () => ({
      ready,
      user,
      signIn: async (token, next) => {
        await setToken(token);
        setUser(next);
      },
      signOut: async () => {
        try {
          await api("/auth/logout", { method: "POST" });
        } catch {
          // still clear local session
        }
        await clearToken();
        setUser(null);
      },
      refresh,
    }),
    [ready, user]
  );

  return createElement(AuthContext.Provider, { value }, children);
}

export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) {
    throw new Error("useAuth must be inside AuthProvider");
  }
  return value;
}
