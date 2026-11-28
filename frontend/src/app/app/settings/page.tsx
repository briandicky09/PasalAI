"use client";

import * as React from "react";
import { KeyRound, Laptop, LogOut, Trash2, User } from "lucide-react";

import { useAuth } from "@/components/auth/auth-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  changePassword,
  listSessions,
  revokeSession,
  updateProfile,
  type SessionItemPublic,
} from "@/lib/api/auth";

export default function AccountSettingsPage(): React.JSX.Element {
  const { user, refreshSession, logoutAll } = useAuth();

  const [fullName, setFullName] = React.useState(user?.full_name ?? "");
  const [savingProfile, setSavingProfile] = React.useState(false);

  const [currentPassword, setCurrentPassword] = React.useState("");
  const [newPassword, setNewPassword] = React.useState("");
  const [savingPassword, setSavingPassword] = React.useState(false);

  const [sessions, setSessions] = React.useState<SessionItemPublic[]>([]);
  const [loadingSessions, setLoadingSessions] = React.useState(true);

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
        err instanceof Error ? err.message : "Gagal memuat daftar sesi aktif."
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
      setNotice("Profil akun berhasil diperbarui.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal memperbarui profil."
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
      setNotice(res.message || "Kata sandi berhasil diperbarui.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal mengganti kata sandi. Periksa kata sandi saat ini."
      );
    } finally {
      setSavingPassword(false);
    }
  }

  async function handleRevokeSession(sessionId: string): Promise<void> {
    setError(null);
    try {
      await revokeSession(sessionId);
      setNotice("Sesi perangkat berhasil dicabut.");
      await loadSessions();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mencabut sesi.");
    }
  }

  return (
    <div className="space-y-6">
      <div className="border-b border-brand-border pb-5">
        <h1 className="font-serif text-3xl font-medium tracking-tight text-brand-ink">
          Pengaturan Akun &amp; Sesi Keamanan
        </h1>
        <p className="mt-1 text-sm text-brand-muted">
          Perbarui identitas profil, kelola kata sandi, dan pantau sesi masuk
          aktif di perangkat Anda.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800"
        >
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900">
          {notice}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Profile Form */}
        <Card className="p-6">
          <div className="flex items-center gap-2 border-b border-brand-border pb-3">
            <User className="h-4 w-4 text-brand-blue" />
            <h2 className="text-sm font-semibold text-brand-ink">Profil Pengguna</h2>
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
            <div className="flex items-center justify-between pt-1">
              <span className="text-xs text-brand-muted">
                Peran Platform: {user?.platform_role ?? "USER"}
              </span>
              <Button type="submit" variant="dark" loading={savingProfile}>
                Simpan Profil
              </Button>
            </div>
          </form>
        </Card>

        {/* Change Password Form */}
        <Card className="p-6">
          <div className="flex items-center gap-2 border-b border-brand-border pb-3">
            <KeyRound className="h-4 w-4 text-brand-blue" />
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
                Perbarui Kata Sandi
              </Button>
            </div>
          </form>
        </Card>
      </div>

      {/* Active Sessions */}
      <Card className="p-6">
        <div className="flex flex-col justify-between gap-3 border-b border-brand-border pb-3 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2">
            <Laptop className="h-4 w-4 text-brand-blue" />
            <h2 className="text-sm font-semibold text-brand-ink">
              Sesi Login Aktif ({sessions.length})
            </h2>
          </div>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => void logoutAll()}
            className="text-rose-700 hover:bg-rose-50"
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
            Tidak ada data sesi aktif.
          </p>
        ) : (
          <div className="mt-4 divide-y divide-brand-border">
            {sessions.map((sess) => (
              <div
                key={sess.id}
                className="flex flex-col justify-between gap-3 py-3 sm:flex-row sm:items-center"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-xs font-medium text-brand-ink">
                      {sess.user_agent ?? "Browser / Klien Web"}
                    </p>
                    {sess.is_current && <Badge tone="success">Sesi Saat Ini</Badge>}
                  </div>
                  <p className="mt-1 text-[11px] text-brand-muted">
                    IP: {sess.ip_address ?? "-"} · Terakhir aktif:{" "}
                    {new Date(sess.last_seen_at).toLocaleString("id-ID")} · Kedaluwarsa:{" "}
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
                    Cabut Sesi
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
