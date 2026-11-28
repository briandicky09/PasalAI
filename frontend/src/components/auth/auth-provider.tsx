"use client";

import * as React from "react";
import { useRouter } from "next/navigation";

import {
  fetchMe,
  logoutAccount,
  logoutAllAccounts,
  type UserPublic,
  type WorkspaceRoleSummary,
} from "@/lib/api/auth";
import { ApiRequestError } from "@/lib/api/client";

const WORKSPACE_PREF_KEY = "pasalai_active_workspace_id";

interface AuthContextValue {
  user: UserPublic | null;
  workspaces: WorkspaceRoleSummary[];
  activeWorkspace: WorkspaceRoleSummary | null;
  activeWorkspaceId: string;
  loading: boolean;
  error: string | null;
  setActiveWorkspaceId: (id: string) => void;
  refreshSession: () => Promise<void>;
  logout: () => Promise<void>;
  logoutAll: () => Promise<void>;
}

const AuthContext = React.createContext<AuthContextValue | null>(null);

export function AuthProvider({
  children,
}: {
  children: React.ReactNode;
}): React.JSX.Element {
  const router = useRouter();
  const [user, setUser] = React.useState<UserPublic | null>(null);
  const [workspaces, setWorkspaces] = React.useState<WorkspaceRoleSummary[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceIdState] = React.useState("");
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const selectInitialWorkspace = React.useCallback(
    (list: WorkspaceRoleSummary[]) => {
      if (list.length === 0) {
        setActiveWorkspaceIdState("");
        return;
      }
      const saved =
        typeof window !== "undefined"
          ? window.sessionStorage.getItem(WORKSPACE_PREF_KEY)
          : null;
      const found = saved ? list.find((w) => w.id === saved) : null;
      const personal = list.find((w) => w.type === "PERSONAL");
      const chosen = found?.id ?? personal?.id ?? list[0].id;
      setActiveWorkspaceIdState(chosen);
      if (typeof window !== "undefined") {
        window.sessionStorage.setItem(WORKSPACE_PREF_KEY, chosen);
      }
    },
    []
  );

  const refreshSession = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const me = await fetchMe();
      setUser(me.user);
      setWorkspaces(me.workspaces);
      selectInitialWorkspace(me.workspaces);
    } catch (err) {
      if (err instanceof ApiRequestError && err.status === 401) {
        setUser(null);
        setWorkspaces([]);
        router.replace("/login");
      } else {
        setError(
          err instanceof Error
            ? err.message
            : "Gagal memuat akun kamu dari server. Silakan coba lagi."
        );
      }
    } finally {
      setLoading(false);
    }
  }, [router, selectInitialWorkspace]);

  React.useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  const setActiveWorkspaceId = React.useCallback((id: string) => {
    setActiveWorkspaceIdState(id);
    if (typeof window !== "undefined") {
      window.sessionStorage.setItem(WORKSPACE_PREF_KEY, id);
    }
  }, []);

  const logout = React.useCallback(async () => {
    try {
      await logoutAccount();
    } finally {
      if (typeof window !== "undefined") {
        window.sessionStorage.removeItem(WORKSPACE_PREF_KEY);
      }
      setUser(null);
      setWorkspaces([]);
      router.replace("/login");
    }
  }, [router]);

  const logoutAll = React.useCallback(async () => {
    try {
      await logoutAllAccounts();
    } finally {
      if (typeof window !== "undefined") {
        window.sessionStorage.removeItem(WORKSPACE_PREF_KEY);
      }
      setUser(null);
      setWorkspaces([]);
      router.replace("/login");
    }
  }, [router]);

  const activeWorkspace = React.useMemo(
    () => workspaces.find((w) => w.id === activeWorkspaceId) ?? null,
    [workspaces, activeWorkspaceId]
  );

  const value = React.useMemo<AuthContextValue>(
    () => ({
      user,
      workspaces,
      activeWorkspace,
      activeWorkspaceId,
      loading,
      error,
      setActiveWorkspaceId,
      refreshSession,
      logout,
      logoutAll,
    }),
    [
      user,
      workspaces,
      activeWorkspace,
      activeWorkspaceId,
      loading,
      error,
      setActiveWorkspaceId,
      refreshSession,
      logout,
      logoutAll,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = React.useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
