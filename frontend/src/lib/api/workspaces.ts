import { apiFetch } from "@/lib/api/client";

export interface WorkspaceDetail {
  id: string;
  name: string;
  slug: string;
  type: "PERSONAL" | "ORGANIZATION" | "DEMO";
  description: string | null;
  my_role: "WORKSPACE_OWNER" | "WORKSPACE_ADMIN" | "WORKSPACE_MEMBER";
  created_at: string;
  updated_at: string;
}

export interface WorkspaceListResponse {
  items: WorkspaceDetail[];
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
