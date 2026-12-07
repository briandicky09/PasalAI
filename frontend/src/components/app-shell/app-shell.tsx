"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  BookOpen,
  Building2,
  ClipboardCheck,
  CreditCard,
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
import { PageTransition } from "@/components/ui/page-transition";
import { createOrganizationWorkspace } from "@/lib/api/workspaces";
import { resendVerificationEmail } from "@/lib/api/auth";
import {
  formatWorkspaceRole,
  formatWorkspaceType,
  GLOSSARY,
} from "@/lib/i18n/id";
import {
  drawerTransition,
  modalOverlayTransition,
} from "@/lib/motion/variants";
import { cn } from "@/lib/utils/cn";

const NAV_ITEMS = [
  { href: "/app", label: GLOSSARY.dashboard, icon: LayoutDashboard, exact: true },
  { href: "/app/documents", label: GLOSSARY.documentLibrary, icon: FileText, exact: false },
  { href: "/app/chat", label: GLOSSARY.aiAssistant, icon: MessageSquareText, exact: false },
  { href: "/app/regulations", label: "Pustaka Regulasi", icon: BookOpen, exact: false },
  { href: "/app/compliance", label: "Kepatuhan & SOP", icon: ClipboardCheck, exact: false },
  { href: "/app/workspace", label: "Ruang Kerja & Anggota", icon: Users, exact: false },
  { href: "/app/billing", label: "Paket & Tagihan", icon: CreditCard, exact: false },
  { href: "/app/settings", label: GLOSSARY.settings, icon: Settings, exact: false },
];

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
  const [resendingVerification, setResendingVerification] = React.useState(false);
  const [verificationNotice, setVerificationNotice] = React.useState<string | null>(null);

  async function handleResendVerification(): Promise<void> {
    if (!user?.email || resendingVerification) return;
    setResendingVerification(true);
    setVerificationNotice(null);
    try {
      const res = await resendVerificationEmail(user.email);
      setVerificationNotice(res.message);
    } catch {
      setVerificationNotice("Gagal mengirim ulang email verifikasi. Coba beberapa saat lagi.");
    } finally {
      setResendingVerification(false);
    }
  }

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
          : "Gagal membuat ruang kerja tim. Silakan coba lagi."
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
            Sedang menyiapkan ruang kerja kamu...
          </p>
        </div>
      </div>
    );
  }

  if (error && !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-brand-surface px-4">
        <div className="w-full max-w-md rounded-2xl border border-brand-border border-l-2 border-l-[#9F1239] bg-white p-6 text-center shadow-sm">
          <h1 className="text-base font-semibold text-brand-ink">
            Tidak Bisa Terhubung ke Server
          </h1>
          <p className="mt-2 break-words text-xs leading-relaxed text-brand-muted">
            {error}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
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
    <div className="flex h-full flex-col justify-between gap-6 overflow-y-auto bg-white px-4 py-5">
      <div className="space-y-6">
        <div className="flex items-center justify-between px-1">
          <Link href="/" aria-label="PasalAI Halaman Utama">
            <PasalAiLogo size="md" />
          </Link>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            className="rounded-lg p-1.5 text-brand-muted hover:bg-brand-surface lg:hidden"
            aria-label="Tutup menu samping"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="rounded-xl border border-brand-border bg-brand-surface/75 p-3">
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-brand-muted">
              Ruang Kerja Aktif
            </span>
            {activeWorkspace && (
              <Badge tone={activeWorkspace.type === "ORGANIZATION" ? "info" : "neutral"}>
                {formatWorkspaceRole(activeWorkspace.role)}
              </Badge>
            )}
          </div>

          <select
            aria-label="Pilih Ruang Kerja Aktif"
            value={activeWorkspaceId}
            onChange={(e) => setActiveWorkspaceId(e.target.value)}
            className="w-full rounded-lg border border-brand-border bg-white px-2.5 py-2 text-xs font-medium text-brand-ink focus:border-brand-blue focus:outline-none"
          >
            {workspaces.map((ws) => (
              <option key={ws.id} value={ws.id}>
                {ws.name} ({formatWorkspaceType(ws.type)})
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setCreateModalOpen(true)}
            className="mt-2.5 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-brand-border bg-white px-2.5 py-1.5 text-xs font-medium text-brand-navy transition-colors hover:bg-brand-surface"
          >
            <Plus className="h-3.5 w-3.5 text-brand-ink" />
            Buat Ruang Kerja
          </button>
        </div>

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
                  "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-[background-color,color] duration-150 ease-out",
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

          {(user?.platform_role === "PLATFORM_OPERATOR" ||
            user?.platform_role === "SUPER_ADMIN") && (
            <div className="pt-3">
              <div className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-wider text-brand-muted">
                Platform
              </div>
              <Link
                href="/ops"
                onClick={() => setMobileNavOpen(false)}
                className={cn(
                  "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-[background-color,color] duration-150 ease-out",
                  pathname.startsWith("/ops")
                    ? "bg-brand-navy text-white shadow-sm"
                    : "text-brand-muted hover:bg-brand-surface hover:text-brand-ink"
                )}
              >
                <Activity className="h-4 w-4 shrink-0" aria-hidden="true" />
                Operasional Platform
              </Link>
            </div>
          )}
        </nav>
      </div>

      <div className="space-y-3 border-t border-brand-border pt-4">
        <div className="rounded-xl border border-brand-border bg-brand-surface/60 p-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-navy text-xs font-semibold text-white">
              {(user?.full_name ?? "U").slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <p className="break-words text-xs font-semibold leading-snug text-brand-ink">
                {user?.full_name ?? "Pengguna"}
              </p>
              <p className="break-all text-[11px] leading-snug text-brand-muted">
                {user?.email ?? ""}
              </p>
            </div>
          </div>
          {activeWorkspace && (
            <div className="mt-2.5 flex items-center gap-1.5 text-[11px] text-brand-muted">
              {activeWorkspace.type === "ORGANIZATION" ? (
                <Building2 className="h-3.5 w-3.5 text-brand-muted" />
              ) : (
                <UserCheck className="h-3.5 w-3.5 text-brand-muted" />
              )}
              <span>Ruang Kerja {formatWorkspaceType(activeWorkspace.type)}</span>
            </div>
          )}
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={() => void logout()}
          className="w-full justify-start text-brand-muted hover:text-[#9F1239]"
        >
          <LogOut className="h-3.5 w-3.5" />
          Keluar
        </Button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-brand-surface text-brand-ink lg:flex">
      <aside className="hidden border-r border-brand-border bg-white lg:fixed lg:inset-y-0 lg:block lg:w-64">
        {sidebarContent}
      </aside>

      <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-brand-border bg-white px-3 sm:px-4 lg:hidden">
        <Link href="/app" aria-label="Beranda PasalAI" className="shrink-0">
          <PasalAiLogo size="sm" />
        </Link>
        <div className="flex min-w-0 items-center gap-2">
          {activeWorkspace && (
            <span
              data-allow-truncate="true"
              className="max-w-[110px] truncate rounded-md bg-brand-surface px-2 py-1 text-xs font-medium text-brand-ink sm:max-w-[180px]"
            >
              {activeWorkspace.name}
            </span>
          )}
          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            className="inline-flex min-h-[36px] min-w-[36px] shrink-0 items-center justify-center rounded-lg border border-brand-border p-1.5 text-brand-ink"
            aria-label="Buka menu navigasi"
          >
            <Menu className="h-5 w-5" />
          </button>
        </div>
      </header>

      <AnimatePresence>
        {mobileNavOpen && (
          <motion.div
            key="app-drawer-backdrop"
            variants={modalOverlayTransition}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="fixed inset-0 z-50 bg-brand-navy/40 lg:hidden"
            onClick={() => setMobileNavOpen(false)}
          />
        )}
        {mobileNavOpen && (
          <motion.aside
            key="app-drawer-panel"
            variants={drawerTransition}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] border-r border-brand-border bg-white shadow-xl lg:hidden"
          >
            {sidebarContent}
          </motion.aside>
        )}
      </AnimatePresence>

      <main className="min-w-0 flex-1 lg:pl-64">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {user && user.email_verified === false && (
            <div className="mb-4 flex flex-col justify-between gap-2 rounded-xl border border-brand-border border-l-2 border-l-[#8A6D3B] bg-white px-4 py-3 text-xs text-brand-ink sm:flex-row sm:items-center">
              <div className="min-w-0">
                <p className="font-medium">
                  Email akun Anda ({user.email}) belum terverifikasi.
                </p>
                {verificationNotice && (
                  <p className="mt-0.5 text-brand-muted">{verificationNotice}</p>
                )}
              </div>
              <Button
                size="sm"
                variant="secondary"
                loading={resendingVerification}
                onClick={() => void handleResendVerification()}
                className="shrink-0 self-start sm:self-auto"
              >
                Kirim Ulang Tautan
              </Button>
            </div>
          )}
          <PageTransition routeKey={pathname}>{children}</PageTransition>
        </div>
      </main>

      <Modal
        open={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        title="Buat Ruang Kerja Organisasi"
        description="Gunakan ruang kerja organisasi untuk berbagi dokumen bersama anggota tim dengan hak akses yang bisa kamu atur."
      >
        <form onSubmit={handleCreateOrgWorkspace} className="space-y-4">
          <Input
            id="org-ws-name"
            label="Nama Tim atau Organisasi"
            required
            minLength={2}
            value={newWsName}
            onChange={(e) => setNewWsName(e.target.value)}
            placeholder="Misal: Tim Legal & Kepatuhan"
          />
          <Textarea
            id="org-ws-desc"
            label="Keterangan (Opsional)"
            value={newWsDesc}
            onChange={(e) => setNewWsDesc(e.target.value)}
            placeholder="Kumpulan peraturan dan SOP operasional tim."
          />

          {createError && (
            <div className="rounded-lg border border-brand-border border-l-2 border-l-[#9F1239] bg-brand-surface px-3 py-2 text-xs text-brand-ink">
              {createError}
            </div>
          )}

          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <Button
              variant="secondary"
              onClick={() => setCreateModalOpen(false)}
            >
              Batal
            </Button>
            <Button type="submit" variant="dark" loading={creating}>
              Buat Ruang Kerja
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
