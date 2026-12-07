"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, KeyRound, Laptop, LogOut, Trash2, User } from "lucide-react";

import { useAuth } from "@/components/auth/auth-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Skeleton } from "@/components/ui/skeleton";
import {
  changePassword,
  deleteAccount,
  listSessions,
  revokeSession,
  updateProfile,
  type SessionItemPublic,
} from "@/lib/api/auth";
import { formatPlatformRole } from "@/lib/i18n/id";

export default function AccountSettingsPage(): React.JSX.Element {
  const router = useRouter();
  const { user, refreshSession, logoutAll } = useAuth();

  const [fullName, setFullName] = React.useState(user?.full_name ?? "");
  const [savingProfile, setSavingProfile] = React.useState(false);

  const [currentPassword, setCurrentPassword] = React.useState("");
  const [newPassword, setNewPassword] = React.useState("");
  const [savingPassword, setSavingPassword] = React.useState(false);

  const [sessions, setSessions] = React.useState<SessionItemPublic[]>([]);
  const [loadingSessions, setLoadingSessions] = React.useState(true);

  const [deleteModalOpen, setDeleteModalOpen] = React.useState(false);
  const [deletePassword, setDeletePassword] = React.useState("");
  const [deletingAccount, setDeletingAccount] = React.useState(false);

  const [notice, setNotice] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (user?.full_name) {
      setFullName(user.full_name);
    }
  }, [user?.full_name]);

  const loadSessions = React.useCallback(async () => {
    setLoadingSessions(true);
    try {
      const list = await listSessions();
      setSessions(list);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal memuat daftar perangkat yang sedang masuk."
      );
    } finally {
      setLoadingSessions(false);
    }
  }, []);

  React.useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  async function handleUpdateProfile(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!fullName.trim()) return;
    setSavingProfile(true);
    setError(null);
    setNotice(null);
    try {
      await updateProfile({ full_name: fullName.trim() });
      await refreshSession();
      setNotice("Profil kamu berhasil disimpan.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal menyimpan profil kamu."
      );
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setSavingPassword(true);
    setError(null);
    setNotice(null);
    try {
      const res = await changePassword({
        current_password: currentPassword,
        new_password: newPassword,
      });
      setCurrentPassword("");
      setNewPassword("");
      setNotice(res.message || "Kata sandi berhasil diganti.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal mengganti kata sandi. Pastikan kata sandi saat ini sudah benar."
      );
    } finally {
      setSavingPassword(false);
    }
  }

  async function handleRevokeSession(sessionId: string): Promise<void> {
    setError(null);
    try {
      await revokeSession(sessionId);
      setNotice("Perangkat berhasil dikeluarkan dari akun kamu.");
      await loadSessions();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal mengeluarkan perangkat."
      );
    }
  }

  async function handleConfirmDeleteAccount(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!deletePassword || deletingAccount) return;
    setDeletingAccount(true);
    setError(null);
    try {
      await deleteAccount(deletePassword);
      setDeleteModalOpen(false);
      router.replace("/");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal menghapus akun. Pastikan kata sandi benar."
      );
    } finally {
      setDeletingAccount(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="border-b border-brand-border pb-5">
        <h1 className="font-serif text-2xl font-normal tracking-tight text-brand-ink sm:text-3xl">
          Pengaturan Akun
        </h1>
        <p className="mt-1 text-sm text-brand-muted">
          Ubah nama profil, ganti kata sandi, dan lihat perangkat mana saja yang
          sedang masuk ke akun kamu.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-brand-border border-l-2 border-l-[#9F1239] bg-brand-surface px-4 py-3 text-xs text-brand-ink"
        >
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-brand-border border-l-2 border-l-brand-navy bg-brand-surface px-4 py-3 text-xs text-brand-ink">
          {notice}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-4 sm:p-6">
          <div className="flex items-center gap-2 border-b border-brand-border pb-3">
            <User className="h-4 w-4 text-brand-muted" />
            <h2 className="text-sm font-semibold text-brand-ink">Profil Kamu</h2>
          </div>

          <form onSubmit={handleUpdateProfile} className="mt-4 space-y-4">
            <Input
              id="profile-email"
              label="Email Akun"
              value={user?.email ?? ""}
              disabled
            />
            <Input
              id="profile-fullname"
              label="Nama Lengkap"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              minLength={2}
              required
            />
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <span className="break-words text-xs text-brand-muted">
                Jenis Akun: {formatPlatformRole(user?.platform_role ?? "USER")}
              </span>
              <Button type="submit" variant="dark" loading={savingProfile}>
                Simpan Profil
              </Button>
            </div>
          </form>
        </Card>

        <Card className="p-4 sm:p-6">
          <div className="flex items-center gap-2 border-b border-brand-border pb-3">
            <KeyRound className="h-4 w-4 text-brand-muted" />
            <h2 className="text-sm font-semibold text-brand-ink">
              Ubah Kata Sandi
            </h2>
          </div>

          <form onSubmit={handleChangePassword} className="mt-4 space-y-4">
            <Input
              id="pw-current"
              label="Kata Sandi Saat Ini"
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
            <Input
              id="pw-new"
              label="Kata Sandi Baru"
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minimal 8 karakter"
            />
            <div className="flex justify-end pt-1">
              <Button type="submit" variant="dark" loading={savingPassword}>
                Simpan Kata Sandi Baru
              </Button>
            </div>
          </form>
        </Card>
      </div>

      <Card className="p-4 sm:p-6">
        <div className="flex flex-col justify-between gap-3 border-b border-brand-border pb-3 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2">
            <Laptop className="h-4 w-4 text-brand-muted" />
            <h2 className="text-sm font-semibold text-brand-ink">
              Perangkat yang Sedang Masuk ({sessions.length})
            </h2>
          </div>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => void logoutAll()}
            className="text-[#9F1239] hover:bg-brand-surface"
          >
            <LogOut className="h-3.5 w-3.5" />
            Keluar dari Semua Perangkat
          </Button>
        </div>

        {loadingSessions ? (
          <div className="mt-4 space-y-2">
            <Skeleton className="h-14" />
            <Skeleton className="h-14" />
          </div>
        ) : sessions.length === 0 ? (
          <p className="mt-4 text-xs text-brand-muted">
            Tidak ada perangkat lain yang sedang masuk.
          </p>
        ) : (
          <div className="mt-4 divide-y divide-brand-border">
            {sessions.map((sess) => (
              <div
                key={sess.id}
                className="flex flex-col justify-between gap-3 py-3 sm:flex-row sm:items-center"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="break-words text-xs font-medium text-brand-ink">
                      {sess.user_agent ?? "Browser Web"}
                    </p>
                    {sess.is_current && (
                      <Badge tone="success">Perangkat Ini</Badge>
                    )}
                  </div>
                  <p className="mt-1 break-words text-[11px] text-brand-muted">
                    Alamat: {sess.ip_address ?? "-"} · Terakhir aktif:{" "}
                    {new Date(sess.last_seen_at).toLocaleString("id-ID")} ·
                    Berlaku hingga:{" "}
                    {new Date(sess.expires_at).toLocaleDateString("id-ID")}
                  </p>
                </div>

                {!sess.is_current && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => void handleRevokeSession(sess.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Keluarkan
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card className="border-[#9F1239]/25 p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#9F1239]">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              Hapus Akun Permanen
            </div>
            <p className="mt-1 text-xs leading-relaxed text-brand-muted">
              Menonaktifkan akun secara permanen, mencabut seluruh sesi aktif, dan
              menganonimkan nama serta alamat email profil Anda. Jika Anda menjadi
              Pemilik workspace organisasi yang masih memiliki anggota lain,
              keluarkan anggota terlebih dahulu.
            </p>
          </div>
          <Button
            size="sm"
            variant="danger"
            onClick={() => {
              setDeletePassword("");
              setDeleteModalOpen(true);
            }}
            className="shrink-0 self-start sm:self-center"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Hapus Akun
          </Button>
        </div>
      </Card>

      <Modal
        open={deleteModalOpen}
        onClose={() => setDeleteModalOpen(false)}
        title="Konfirmasi Hapus Akun Permanen"
        description="Tindakan ini tidak dapat dibatalkan setelah diproses."
      >
        <form onSubmit={handleConfirmDeleteAccount} className="space-y-4">
          <Input
            id="delete-account-password"
            label="Masukkan Kata Sandi Akun Anda"
            type="password"
            required
            value={deletePassword}
            onChange={(e) => setDeletePassword(e.target.value)}
            placeholder="Konfirmasi kata sandi saat ini"
          />
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => setDeleteModalOpen(false)}
            >
              Batal
            </Button>
            <Button type="submit" variant="danger" loading={deletingAccount}>
              Ya, Hapus Akun Saya
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
