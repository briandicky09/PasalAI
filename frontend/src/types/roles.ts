export type PlatformRole = "USER" | "PLATFORM_OPERATOR" | "SUPER_ADMIN";

export type WorkspaceRole =
  | "WORKSPACE_OWNER"
  | "WORKSPACE_ADMIN"
  | "WORKSPACE_MEMBER";

export type WorkspaceType = "PERSONAL" | "ORGANIZATION" | "DEMO";

export type DocumentStatus =
  | "QUEUED"
  | "PARSING"
  | "CHUNKING"
  | "EMBEDDING"
  | "INDEXED"
  | "FAILED";
