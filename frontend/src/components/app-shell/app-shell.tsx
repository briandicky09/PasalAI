"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Building2,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareText,
  Plus,
  Settings,
  UserCheck,
  Users,
  X,
} from "lucide-react";

import { useAuth } from "@/components/auth/auth-provider";
import { PasalAiLogo } from "@/components/brand/pasalai-logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { createOrganizationWorkspace } from "@/lib/api/workspaces";
import { cn } from "@/lib/utils/cn";

const NAV_ITEMS = [
  { href: "/app", label: "Ringkasan", icon: LayoutDashboard, exact: true },
  { href: "/app/documents", label: "Dokumen PDF", icon: FileText, exact: false },
  { href: "/app/chat", label: "Asisten AI", icon: MessageSquareText, exact: false },
  { href: "/app/workspace", label: "Workspace & Tim", icon: Users, exact: false },
  { href: "/app/settings", label: "Pengaturan Akun", icon: Settings, exact: false },
];

const ROLE_LABELS: Record<string, string> = {
  WORKSPACE_OWNER: "Owner",
  WORKSPACE_ADMIN: "Admin",
  WORKSPACE_MEMBER: "Member",
};

export function AppShell({
  children,
}: {
  children: React.ReactNode;
}): React.JSX.Element {
  const pathname = usePathname();
  const {
    user,
    workspaces,
    activeWorkspace,
    activeWorkspaceId,
    loading,
    error,
    setActiveWorkspaceId,
    refreshSession,
    logout,
  } = useAuth();

  const [mobileNavOpen, setMobileNavOpen] = React.useState(false);
  const [createModalOpen, setCreateModalOpen] = React.useState(false);
  const [newWsName, setNewWsName] = React.useState("");
  const [newWsDesc, setNewWsDesc] = React.useState("");
  const [creating, setCreating] = React.useState(false);
  const [createError, setCreateError] = React.useState<string | null>(null);

  async function handleCreateOrgWorkspace(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!newWsName.trim()) {
      return;
    }
    setCreateError(null);
    setCreating(true);
    try {
      const created = await createOrganizationWorkspace({
        name: newWsName.trim(),
        description: newWsDesc.trim() || undefined,
      });
      await refreshSession();
      setActiveWorkspaceId(created.id);
      setNewWsName("");
      setNewWsDesc("");
      setCreateModalOpen(false);
    } catch (err) {
      setCreateError(
        err instanceof Error
          ? err.message
          : "Gagal membuat workspace organisasi."
      );
    } finally {
      setCreating(false);
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-brand-surface px-4">
        <div className="rounded-2xl border border-brand-border bg-white px-8 py-6 text-center shadow-sm">
          <PasalAiLogo size="md" className="mx-auto" />
          <p className="mt-3 text-sm text-brand-muted">
            Memuat workspace dan sesi aman PasalAI...
          </p>
        </div>
      </div>
    );
  }

  if (error && !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-brand-surface px-4">
        <div className="max-w-md rounded-2xl border border-rose-200 bg-white p-6 text-center shadow-sm">
          <h1 className="text-base font-semibold text-brand-ink">
            Tidak Dapat Menghubungi Server
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-brand-muted">
            {error}
          </p>
          <div className="mt-4 flex justify-center gap-2">
            <Button variant="dark" onClick={() => void refreshSession()}>
              Coba Lagi
            </Button>
            <Link
              href="/login"
              className="inline-flex items-center rounded-lg border border-brand-border px-4 py-2 text-sm font-medium text-brand-ink"
            >
              Ke Halaman Masuk
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-white px-4 py-5">
      <div className="space-y-6">
        <div className="flex items-center justify-between px-1">
          <Link href="/" aria-label="PasalAI Beranda">
            <PasalAiLogo size="md" />
          </Link>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            className="rounded-lg p-1.5 text-brand-muted hover:bg-brand-surface lg:hidden"
            aria-label="Tutup sidebar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Workspace Switcher */}
        <div className="rounded-xl border border-brand-border bg-brand-surface/75 p-3">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-brand-muted">
              Workspace Aktif
            </span>
            {activeWorkspace && (
              <Badge tone={activeWorkspace.type === "ORGANIZATION" ? "info" : "neutral"}>
                {ROLE_LABELS[activeWorkspace.role] ?? activeWorkspace.role}
              </Badge>
            )}
          </div>

          <select
            aria-label="Pilih Workspace Aktif"
            value={activeWorkspaceId}
            onChange={(e) => setActiveWorkspaceId(e.target.value)}
            className="w-full rounded-lg border border-brand-border bg-white px-2.5 py-2 text-xs font-medium text-brand-ink focus:border-brand-blue focus:outline-none"
          >
            {workspaces.map((ws) => (
              <option key={ws.id} value={ws.id}>
                {ws.name} ({ws.type === "PERSONAL" ? "Personal" : "Organisasi"})
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setCreateModalOpen(true)}
            className="mt-2.5 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-brand-border bg-white px-2.5 py-1.5 text-xs font-medium text-brand-navy transition-colors hover:bg-brand-surface"
          >
            <Plus className="h-3.5 w-3.5 text-brand-blue" />
            Buat Workspace Organisasi
          </button>
        </div>

        {/* Navigation */}
        <nav className="space-y-1" aria-label="Navigasi aplikasi">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = item.exact
              ? pathname === item.href
              : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileNavOpen(false)}
                className={cn(
                  "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                  active
                    ? "bg-brand-navy text-white shadow-sm"
                    : "text-brand-muted hover:bg-brand-surface hover:text-brand-ink"
                )}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Bottom User Card */}
      <div className="space-y-3 border-t border-brand-border pt-4">
        <div className="rounded-xl border border-brand-border bg-brand-surface/60 p-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-navy text-xs font-semibold text-white">
              {(user?.full_name ?? "U").slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-brand-ink">
                {user?.full_name ?? "Pengguna"}
              </p>
              <p className="truncate text-[11px] text-brand-muted">
                {user?.email ?? ""}
              </p>
            </div>
          </div>
          {activeWorkspace && (
            <div className="mt-2.5 flex items-center gap-1.5 text-[11px] text-brand-muted">
              {activeWorkspace.type === "ORGANIZATION" ? (
                <Building2 className="h-3.5 w-3.5 text-brand-blue" />
              ) : (
                <UserCheck className="h-3.5 w-3.5 text-brand-blue" />
              )}
              <span>
                {activeWorkspace.type === "ORGANIZATION"
                  ? "Mode Organisasi"
                  : "Mode Personal"}
              </span>
            </div>
          )}
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={() => void logout()}
          className="w-full justify-start text-brand-muted hover:text-rose-700"
        >
          <LogOut className="h-3.5 w-3.5" />
          Keluar dari Sesi
        </Button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-brand-surface text-brand-ink lg:flex">
      {/* Desktop Sidebar */}
      <aside className="hidden border-r border-brand-border bg-white lg:fixed lg:inset-y-0 lg:block lg:w-64">
        {sidebarContent}
      </aside>

      {/* Mobile Header */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-brand-border bg-white px-4 lg:hidden">
        <Link href="/app" aria-label="Dashboard PasalAI">
          <PasalAiLogo size="sm" />
        </Link>
        <div className="flex items-center gap-2">
          {activeWorkspace && (
            <span className="max-w-[140px] truncate rounded-md bg-brand-surface px-2 py-1 text-xs font-medium text-brand-ink">
              {activeWorkspace.name}
            </span>
          )}
          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            className="rounded-lg border border-brand-border p-1.5 text-brand-ink"
            aria-label="Buka navigasi"
          >
            <Menu className="h-5 w-5" />
          </button>
        </div>
      </header>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-brand-navy/40"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] border-r border-brand-border bg-white shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <main className="min-w-0 flex-1 lg:pl-64">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </div>
      </main>

      {/* Create Organization Workspace Modal */}
      <Modal
        open={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        title="Buat Workspace Organisasi"
        description="Workspace organisasi memisahkan dokumen dan mengizinkan kolaborasi tim dengan peran Owner, Admin, dan Member."
      >
        <form onSubmit={handleCreateOrgWorkspace} className="space-y-4">
          <Input
            id="org-ws-name"
            label="Nama Organisasi atau Divisi"
            required
            minLength={2}
            value={newWsName}
            onChange={(e) => setNewWsName(e.target.value)}
            placeholder="Misal: Divisi Legal & Kepatuhan"
          />
          <Textarea
            id="org-ws-desc"
            label="Deskripsi (Opsional)"
            value={newWsDesc}
            onChange={(e) => setNewWsDesc(e.target.value)}
            placeholder="Ruang kerja khusus peraturan dan SOP operasional perusahaan."
          />

          {createError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
              {createError}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="secondary"
              onClick={() => setCreateModalOpen(false)}
            >
              Batal
            </Button>
            <Button type="submit" variant="dark" loading={creating}>
              Buat Workspace
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
