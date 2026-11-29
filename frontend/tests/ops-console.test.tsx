import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockAuth = {
  user: {
    id: "u-1",
    email: "user@example.com",
    full_name: "Andi Pengguna",
    platform_role: "USER",
    is_active: true,
    created_at: "2026-01-01T00:00:00Z",
  },
  workspaces: [
    {
      id: "ws-1",
      name: "Ruang Pribadi",
      slug: "ruang-pribadi",
      type: "PERSONAL" as const,
      role: "WORKSPACE_OWNER" as const,
    },
  ],
  activeWorkspace: {
    id: "ws-1",
    name: "Ruang Pribadi",
    slug: "ruang-pribadi",
    type: "PERSONAL" as const,
    role: "WORKSPACE_OWNER" as const,
  },
  activeWorkspaceId: "ws-1",
  loading: false,
  error: null,
  setActiveWorkspaceId: vi.fn(),
  refreshSession: vi.fn(),
  logout: vi.fn(),
  logoutAll: vi.fn(),
};

vi.mock("next/navigation", () => ({
  usePathname: () => "/ops",
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));

vi.mock("@/components/auth/auth-provider", () => ({
  useAuth: () => mockAuth,
}));

const mockFetchHealth = vi.fn();
const mockFetchJobs = vi.fn();

vi.mock("@/lib/api/ops", () => ({
  fetchOpsHealthSummary: (...args: unknown[]) => mockFetchHealth(...args),
  fetchOpsIngestionJobs: (...args: unknown[]) => mockFetchJobs(...args),
  retryOpsIngestionJob: vi.fn(),
}));

import { AppShell } from "@/components/app-shell/app-shell";
import { OpsShell } from "@/components/ops/ops-shell";
import OpsOverviewPage from "@/app/ops/page";
import OpsAdminPage from "@/app/ops/admin/page";

describe("Platform Operations & Role Boundary UI", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFetchHealth.mockResolvedValue({
      status_counts: { INDEXED: 4, FAILED: 1 },
      total_jobs: 5,
      services: [
        {
          key: "database",
          label: "Database",
          healthy: true,
          detail: "Terhubung",
        },
      ],
      ai_providers: {
        embedding_provider: "unconfigured",
        embedding_model: "BAAI/bge-m3",
        reranker_provider: "unconfigured",
        reranker_model: "BAAI/bge-reranker-v2-m3",
        llm_provider: "unconfigured",
        llm_model: "gpt-4o-mini",
        pricing_configured: false,
      },
    });
    mockFetchJobs.mockResolvedValue({
      items: [
        {
          id: "job-12345678-aaaa",
          workspace_id: "ws-12345678-bbbb",
          document_id: "doc-12345678-cccc",
          arq_job_id: null,
          status: "FAILED",
          attempt_count: 1,
          max_attempts: 3,
          error_code: "TIMEOUT",
          error_detail_internal: "Waktu tunggu habis.",
          metrics: {},
          started_at: null,
          finished_at: null,
          created_at: "2026-01-01T00:00:00Z",
          updated_at: "2026-01-01T00:00:00Z",
        },
      ],
      pagination: { page: 1, page_size: 30, total: 1 },
    });
  });

  it("hides Operasional Platform nav link and blocks OpsShell for regular USER", () => {
    mockAuth.user.platform_role = "USER";

    const { rerender } = render(
      <AppShell>
        <div>Konten Aplikasi</div>
      </AppShell>
    );
    expect(screen.queryByText("Operasional Platform")).not.toBeInTheDocument();

    rerender(
      <OpsShell>
        <div>Rahasia Ops</div>
      </OpsShell>
    );
    expect(
      screen.getByText("Akses Khusus Tim Operasional")
    ).toBeInTheDocument();
    expect(screen.queryByText("Rahasia Ops")).not.toBeInTheDocument();
  });

  it("shows Operator view without Admin tabs and renders retry queue for PLATFORM_OPERATOR", async () => {
    mockAuth.user.platform_role = "PLATFORM_OPERATOR";

    render(
      <OpsShell>
        <OpsOverviewPage />
      </OpsShell>
    );

    expect(screen.getByText("Kesehatan & Antrean")).toBeInTheDocument();
    expect(screen.queryByText("Admin Platform")).not.toBeInTheDocument();
    expect(screen.queryByText("Inspektur Pencarian")).not.toBeInTheDocument();
    expect(screen.queryByText("Evaluasi AI")).not.toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText("Ulangi Proses")).toBeInTheDocument();
    });
    expect(screen.getByText(/Batas Privasi Operator/i)).toBeInTheDocument();

    render(<OpsAdminPage />);
    expect(screen.getByText("Menu Khusus Admin Utama")).toBeInTheDocument();
  });

  it("shows all Platform Admin, Inspector, and Evaluation links for SUPER_ADMIN", () => {
    mockAuth.user.platform_role = "SUPER_ADMIN";

    render(
      <OpsShell>
        <div>Panel Admin Utama</div>
      </OpsShell>
    );

    expect(screen.getByText("Kesehatan & Antrean")).toBeInTheDocument();
    expect(screen.getByText("Admin Platform")).toBeInTheDocument();
    expect(screen.getByText("Inspektur Pencarian")).toBeInTheDocument();
    expect(screen.getByText("Evaluasi AI")).toBeInTheDocument();
  });
});
