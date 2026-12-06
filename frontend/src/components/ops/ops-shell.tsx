"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  ArrowLeft,
  BarChart3,
  Lock,
  LogOut,
  Menu,
  SearchCheck,
  ShieldCheck,
  X,
} from "lucide-react";

import { useAuth } from "@/components/auth/auth-provider";
import { PasalAiLogo } from "@/components/brand/pasalai-logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageTransition } from "@/components/ui/page-transition";
import { formatPlatformRole } from "@/lib/i18n/id";
import {
  drawerTransition,
  modalOverlayTransition,
} from "@/lib/motion/variants";
import { cn } from "@/lib/utils/cn";

const OPS_NAV_ITEMS = [
  {
    href: "/ops",
    label: "Kesehatan & Antrean",
    icon: Activity,
    exact: true,
    superAdminOnly: false,
  },
  {
    href: "/ops/admin",
    label: "Admin Platform",
    icon: ShieldCheck,
    exact: false,
    superAdminOnly: true,
  },
  {
    href: "/ops/inspector",
    label: "Inspektur Pencarian",
    icon: SearchCheck,
    exact: false,
    superAdminOnly: true,
  },
  {
    href: "/ops/evaluation",
    label: "Evaluasi AI",
    icon: BarChart3,
    exact: false,
    superAdminOnly: true,
  },
];

export function OpsShell({
  children,
}: {
  children: React.ReactNode;
}): React.JSX.Element {
  const pathname = usePathname();
  const { user, loading, error, refreshSession, logout } = useAuth();
  const [mobileNavOpen, setMobileNavOpen] = React.useState(false);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-brand-surface px-4">
        <div className="rounded-2xl border border-brand-border bg-white px-8 py-6 text-center shadow-sm">
          <PasalAiLogo size="md" className="mx-auto" />
          <p className="mt-3 text-sm text-brand-muted">
            Memeriksa hak akses operasional platform...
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
            Gagal Terhubung ke Server
          </h1>
          <p className="mt-2 break-words text-xs leading-relaxed text-brand-muted">
            {error}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <Button variant="dark" onClick={() => void refreshSession()}>
              Coba Lagi
            </Button>
            <Link
              href="/app"
              className="inline-flex items-center rounded-lg border border-brand-border px-4 py-2 text-sm font-medium text-brand-ink"
            >
              Kembali ke Aplikasi
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const isOperator = user?.platform_role === "PLATFORM_OPERATOR";
  const isSuperAdmin = user?.platform_role === "SUPER_ADMIN";
  const hasOpsAccess = isOperator || isSuperAdmin;

  if (!hasOpsAccess) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-brand-surface px-4">
        <div className="w-full max-w-md rounded-2xl border border-brand-border bg-white p-6 text-center shadow-sm sm:p-7">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full border border-brand-border bg-brand-surface">
            <Lock className="h-5 w-5 text-brand-navy" />
          </div>
          <h1 className="mt-4 text-base font-semibold text-brand-ink">
            Akses Khusus Tim Operasional
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-brand-muted">
            Halaman ini hanya dapat dibuka oleh akun Operator Layanan atau Admin
            Utama platform. Akun Anda saat ini terdaftar sebagai{" "}
            <strong className="text-brand-ink">
              {formatPlatformRole(user?.platform_role ?? "USER")}
            </strong>
            .
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Link
              href="/app"
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand-navy px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#1E355E]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Kembali ke Ruang Kerja
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const visibleNav = OPS_NAV_ITEMS.filter(
    (item) => !item.superAdminOnly || isSuperAdmin
  );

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
          <p className="text-[11px] font-semibold uppercase tracking-wider text-brand-muted">
            Pusat Operasional
          </p>
          <div className="mt-2 flex items-center justify-between gap-2">
            <Badge tone="info">
              {formatPlatformRole(user?.platform_role ?? "")}
            </Badge>
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-brand-muted">
            {isSuperAdmin
              ? "Akses penuh ke manajemen pengguna, penggunaan AI, inspeksi pencarian, dan evaluasi."
              : "Pemantauan kesehatan layanan dan antrean proses dokumen tanpa melihat isi file pribadi."}
          </p>
        </div>

        <nav className="space-y-1" aria-label="Navigasi operasional platform">
          {visibleNav.map((item) => {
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
        </nav>

        <div className="border-t border-brand-border pt-4">
          <Link
            href="/app"
            onClick={() => setMobileNavOpen(false)}
            className="flex items-center gap-2 rounded-lg border border-brand-border bg-white px-3 py-2 text-xs font-medium text-brand-navy transition-colors hover:bg-brand-surface"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Kembali ke Aplikasi Utama
          </Link>
        </div>
      </div>

      <div className="space-y-3 border-t border-brand-border pt-4">
        <div className="min-w-0 rounded-xl border border-brand-border bg-brand-surface/60 p-3">
          <p className="break-words text-xs font-semibold leading-snug text-brand-ink">
            {user?.full_name ?? "Pengelola"}
          </p>
          <p className="mt-0.5 break-all text-[11px] leading-snug text-brand-muted">
            {user?.email ?? ""}
          </p>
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
        <Link href="/ops" aria-label="Pusat Operasional PasalAI" className="shrink-0">
          <PasalAiLogo size="sm" />
        </Link>
        <div className="flex min-w-0 items-center gap-2">
          <Badge
            tone="info"
            data-allow-truncate="true"
            className="max-w-[125px] truncate whitespace-nowrap sm:max-w-none sm:whitespace-normal"
          >
            {formatPlatformRole(user?.platform_role ?? "")}
          </Badge>
          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            className="inline-flex min-h-[36px] min-w-[36px] shrink-0 items-center justify-center rounded-lg border border-brand-border p-1.5 text-brand-ink"
            aria-label="Buka menu operasional"
          >
            <Menu className="h-5 w-5" />
          </button>
        </div>
      </header>

      <AnimatePresence>
        {mobileNavOpen && (
          <motion.div
            key="ops-drawer-backdrop"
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
            key="ops-drawer-panel"
            variants={drawerTransition}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] border-r border-brand-border bg-white shadow-xl lg:hidden"
            aria-label="Menu navigasi operasional mobile"
          >
            {sidebarContent}
          </motion.aside>
        )}
      </AnimatePresence>

      <main className="min-w-0 flex-1 lg:pl-64">
        <PageTransition
          routeKey={pathname}
          className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8"
        >
          {children}
        </PageTransition>
      </main>
    </div>
  );
}
