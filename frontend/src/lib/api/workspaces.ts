import { apiFetch } from "@/lib/api/client";
import type { WorkspaceRole } from "@/types/roles";

export interface WorkspaceDetail {
  id: string;
  name: string;
  slug: string;
  type: "PERSONAL" | "ORGANIZATION" | "DEMO";
  description: string | null;
  my_role: WorkspaceRole;
  created_at: string;
  updated_at: string;
}

export interface WorkspaceListResponse {
  items: WorkspaceDetail[];
}

export interface WorkspaceMemberPublic {
  user_id: string;
  full_name: string;
  email: string;
  role: WorkspaceRole;
  joined_at: string;
}

export interface InvitationPublic {
  id: string;
  workspace_id: string;
  invited_email: string;
  role: "WORKSPACE_ADMIN" | "WORKSPACE_MEMBER";
  status: string;
  expires_at: string;
  accepted_at: string | null;
  created_at: string;
}

export interface InvitationCreateResponse {
  invitation: InvitationPublic;
  email_delivered: boolean;
  email_detail: string | null;
  dev_accept_token?: string | null;
}

export interface AuditLogPublic {
  id: string;
  workspace_id: string | null;
  actor_user_id: string | null;
  action: string;
  resource_type: string;
  resource_id: string | null;
  metadata: Record<string, unknown>;
  ip_address: string | null;
  request_id: string | null;
  created_at: string;
}

export interface AuditLogListResponse {
  items: AuditLogPublic[];
  pagination: {
    page: number;
    page_size: number;
    total: number;
  };
}

export async function listWorkspaces(): Promise<WorkspaceDetail[]> {
  const res = await apiFetch<WorkspaceListResponse>("/api/v1/workspaces");
  return res.items;
}

export async function createOrganizationWorkspace(payload: {
  name: string;
  description?: string;
}): Promise<WorkspaceDetail> {
  return apiFetch<WorkspaceDetail>("/api/v1/workspaces", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function getWorkspaceDetail(
  workspaceId: string
): Promise<WorkspaceDetail> {
  return apiFetch<WorkspaceDetail>(`/api/v1/workspaces/${workspaceId}`);
}

export async function updateWorkspace(
  workspaceId: string,
  payload: { name?: string; description?: string | null }
): Promise<WorkspaceDetail> {
  return apiFetch<WorkspaceDetail>(`/api/v1/workspaces/${workspaceId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function deleteWorkspace(
  workspaceId: string,
  confirmName: string
): Promise<void> {
  await apiFetch(`/api/v1/workspaces/${workspaceId}`, {
    method: "DELETE",
    body: JSON.stringify({ confirm_name: confirmName }),
  });
}

export async function listWorkspaceMembers(
  workspaceId: string
): Promise<WorkspaceMemberPublic[]> {
  const res = await apiFetch<{ items: WorkspaceMemberPublic[] }>(
    `/api/v1/workspaces/${workspaceId}/members`
  );
  return res.items;
}

export async function updateWorkspaceMemberRole(
  workspaceId: string,
  userId: string,
  role: "WORKSPACE_ADMIN" | "WORKSPACE_MEMBER"
): Promise<WorkspaceMemberPublic> {
  return apiFetch<WorkspaceMemberPublic>(
    `/api/v1/workspaces/${workspaceId}/members/${userId}`,
    {
      method: "PATCH",
      body: JSON.stringify({ role }),
    }
  );
}

export async function removeWorkspaceMember(
  workspaceId: string,
  userId: string
): Promise<void> {
  await apiFetch(`/api/v1/workspaces/${workspaceId}/members/${userId}`, {
    method: "DELETE",
  });
}

export async function listWorkspaceInvitations(
  workspaceId: string,
  status?: string
): Promise<InvitationPublic[]> {
  const query = status ? `?status=${encodeURIComponent(status)}` : "";
  const res = await apiFetch<{ items: InvitationPublic[] }>(
    `/api/v1/workspaces/${workspaceId}/invitations${query}`
  );
  return res.items;
}

export async function createWorkspaceInvitation(
  workspaceId: string,
  payload: {
    email: string;
    role: "WORKSPACE_ADMIN" | "WORKSPACE_MEMBER";
  }
): Promise<InvitationCreateResponse> {
  return apiFetch<InvitationCreateResponse>(
    `/api/v1/workspaces/${workspaceId}/invitations`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
}

export async function revokeWorkspaceInvitation(
  workspaceId: string,
  invitationId: string
): Promise<void> {
  await apiFetch(
    `/api/v1/workspaces/${workspaceId}/invitations/${invitationId}`,
    { method: "DELETE" }
  );
}

export async function acceptInvitation(token: string): Promise<{
  workspace: WorkspaceDetail;
  role: WorkspaceRole;
}> {
  return apiFetch(`/api/v1/invitations/accept`, {
    method: "POST",
    body: JSON.stringify({ token }),
  });
}

export async function rejectInvitation(token: string): Promise<{
  status: string;
}> {
  return apiFetch(`/api/v1/invitations/reject`, {
    method: "POST",
    body: JSON.stringify({ token }),
  });
}

export async function listWorkspaceAuditLogs(
  workspaceId: string,
  params?: { page?: number; page_size?: number; action?: string }
): Promise<AuditLogListResponse> {
  const search = new URLSearchParams();
  if (params?.page) search.set("page", String(params.page));
  if (params?.page_size) search.set("page_size", String(params.page_size));
  if (params?.action) search.set("action", params.action);
  const qs = search.toString() ? `?${search.toString()}` : "";
  return apiFetch<AuditLogListResponse>(
    `/api/v1/workspaces/${workspaceId}/audit-logs${qs}`
  );
}
