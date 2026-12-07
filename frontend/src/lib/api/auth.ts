import { apiFetch, setCsrfToken } from "@/lib/api/client";

export interface UserPublic {
  id: string;
  email: string;
  full_name: string;
  platform_role: string;
  is_active: boolean;
  email_verified?: boolean;
  email_verified_at?: string | null;
  created_at: string;
}

export interface WorkspaceRoleSummary {
  id: string;
  name: string;
  slug: string;
  type: "PERSONAL" | "ORGANIZATION" | "DEMO";
  role: "WORKSPACE_OWNER" | "WORKSPACE_ADMIN" | "WORKSPACE_MEMBER";
}

export interface AuthResponse {
  user: UserPublic;
  workspaces: WorkspaceRoleSummary[];
  csrf_token: string;
}

export interface RegisterResponse {
  user: UserPublic;
  personal_workspace: WorkspaceRoleSummary;
  csrf_token: string;
}

export interface StatusMessageResponse {
  status: string;
  message: string;
}

export interface SessionItemPublic {
  id: string;
  user_agent: string | null;
  ip_address: string | null;
  expires_at: string;
  last_seen_at: string;
  created_at: string;
  is_current: boolean;
}

export async function registerAccount(payload: {
  full_name: string;
  email: string;
  password: string;
}): Promise<RegisterResponse> {
  const data = await apiFetch<RegisterResponse>("/api/v1/auth/register", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  setCsrfToken(data.csrf_token);
  return data;
}

export async function loginAccount(payload: {
  email: string;
  password: string;
}): Promise<AuthResponse> {
  const data = await apiFetch<AuthResponse>("/api/v1/auth/login", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  setCsrfToken(data.csrf_token);
  return data;
}

export async function fetchMe(): Promise<AuthResponse> {
  const data = await apiFetch<AuthResponse>("/api/v1/auth/me");
  setCsrfToken(data.csrf_token);
  return data;
}

export async function logoutAccount(): Promise<void> {
  await apiFetch("/api/v1/auth/logout", {
    method: "POST",
    body: JSON.stringify({}),
  });
  setCsrfToken(null);
}

export async function logoutAllAccounts(): Promise<StatusMessageResponse> {
  const res = await apiFetch<StatusMessageResponse>("/api/v1/auth/logout-all", {
    method: "POST",
    body: JSON.stringify({}),
  });
  setCsrfToken(null);
  return res;
}

export async function forgotPassword(
  email: string
): Promise<StatusMessageResponse> {
  return apiFetch<StatusMessageResponse>("/api/v1/auth/forgot-password", {
    method: "POST",
    body: JSON.stringify({ email }),
  });
}

export async function resetPassword(payload: {
  token: string;
  new_password: string;
}): Promise<StatusMessageResponse> {
  return apiFetch<StatusMessageResponse>("/api/v1/auth/reset-password", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function verifyEmail(
  token: string
): Promise<{ user: UserPublic }> {
  return apiFetch<{ user: UserPublic }>("/api/v1/auth/verify-email", {
    method: "POST",
    body: JSON.stringify({ token }),
  });
}

export async function resendVerificationEmail(
  email: string
): Promise<StatusMessageResponse> {
  return apiFetch<StatusMessageResponse>("/api/v1/auth/resend-verification", {
    method: "POST",
    body: JSON.stringify({ email }),
  });
}

export async function updateProfile(payload: {
  full_name: string;
}): Promise<{ user: UserPublic }> {
  return apiFetch<{ user: UserPublic }>("/api/v1/auth/profile", {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function changePassword(payload: {
  current_password: string;
  new_password: string;
}): Promise<StatusMessageResponse> {
  return apiFetch<StatusMessageResponse>("/api/v1/auth/change-password", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function listSessions(): Promise<SessionItemPublic[]> {
  const res = await apiFetch<{ items: SessionItemPublic[] }>(
    "/api/v1/auth/sessions"
  );
  return res.items;
}

export async function revokeSession(sessionId: string): Promise<void> {
  await apiFetch(`/api/v1/auth/sessions/${sessionId}`, {
    method: "DELETE",
  });
}

export async function deleteAccount(
  password: string
): Promise<StatusMessageResponse> {
  const res = await apiFetch<StatusMessageResponse>("/api/v1/auth/account/delete", {
    method: "POST",
    body: JSON.stringify({ password }),
  });
  setCsrfToken(null);
  return res;
}
