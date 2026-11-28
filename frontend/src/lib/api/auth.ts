import { apiFetch, setCsrfToken } from "@/lib/api/client";

export interface UserPublic {
  id: string;
  email: string;
  full_name: string;
  platform_role: string;
  is_active: boolean;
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
