"use client";

import * as React from "react";
import {
  AlertTriangle,
  Copy,
  MailPlus,
  ScrollText,
  Shield,
  Trash2,
  Users,
} from "lucide-react";

import { useAuth } from "@/components/auth/auth-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Skeleton } from "@/components/ui/skeleton";
import {
  createWorkspaceInvitation,
  deleteWorkspace,
  getWorkspaceDetail,
  listWorkspaceAuditLogs,
  listWorkspaceInvitations,
  listWorkspaceMembers,
  removeWorkspaceMember,
  revokeWorkspaceInvitation,
  updateWorkspace,
  updateWorkspaceMemberRole,
  type AuditLogPublic,
  type InvitationPublic,
  type WorkspaceDetail,
  type WorkspaceMemberPublic,
} from "@/lib/api/workspaces";

export default function WorkspaceManagementPage(): React.JSX.Element {
  const { user, activeWorkspaceId, refreshSession } = useAuth();

  const [workspace, setWorkspace] = React.useState<WorkspaceDetail | null>(null);
  const [members, setMembers] = React.useState<WorkspaceMemberPublic[]>([]);
  const [invitations, setInvitations] = React.useState<InvitationPublic[]>([]);
  const [auditLogs, setAuditLogs] = React.useState<AuditLogPublic[]>([]);
  const [auditTotal, setAuditTotal] = React.useState(0);
  const [auditPage, setAuditPage] = React.useState(1);

  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  // Form update workspace
  const [wsName, setWsName] = React.useState("");
  const [wsDesc, setWsDesc] = React.useState("");
  const [savingWs, setSavingWs] = React.useState(false);

  // Form invite member
  const [inviteEmail, setInviteEmail] = React.useState("");
  const [inviteRole, setInviteRole] = React.useState<
    "WORKSPACE_MEMBER" | "WORKSPACE_ADMIN"
  >("WORKSPACE_MEMBER");
  const [inviting, setInviting] = React.useState(false);
  const [devInviteToken, setDevInviteToken] = React.useState<string | null>(null);

  // Delete modal
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [confirmName, setConfirmName] = React.useState("");
  const [deletingWs, setDeletingWs] = React.useState(false);

  const canAdmin =
    workspace?.my_role === "WORKSPACE_OWNER" ||
    workspace?.my_role === "WORKSPACE_ADMIN";
  const isOwner = workspace?.my_role === "WORKSPACE_OWNER";
  const isOrg = workspace?.type === "ORGANIZATION";

  const loadWorkspaceData = React.useCallback(async () => {
    if (!activeWorkspaceId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const detail = await getWorkspaceDetail(activeWorkspaceId);
      setWorkspace(detail);
      setWsName(detail.name);
      setWsDesc(detail.description ?? "");

      const memberList = await listWorkspaceMembers(activeWorkspaceId);
      setMembers(memberList);

      const hasAdminRole =
        detail.my_role === "WORKSPACE_OWNER" ||
        detail.my_role === "WORKSPACE_ADMIN";

      if (hasAdminRole && detail.type === "ORGANIZATION") {
        const invList = await listWorkspaceInvitations(activeWorkspaceId);
        setInvitations(invList);
      } else {
        setInvitations([]);
      }

      if (hasAdminRole) {
        const logs = await listWorkspaceAuditLogs(activeWorkspaceId, {
          page: auditPage,
          page_size: 10,
        });
        setAuditLogs(logs.items);
        setAuditTotal(logs.pagination.total);
      } else {
        setAuditLogs([]);
        setAuditTotal(0);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal memuat detail workspace dan anggota."
      );
    } finally {
      setLoading(false);
    }
  }, [activeWorkspaceId, auditPage]);

  React.useEffect(() => {
    void loadWorkspaceData();
  }, [loadWorkspaceData]);

  async function handleSaveWorkspace(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!workspace) return;
    setSavingWs(true);
    setError(null);
    setNotice(null);
    try {
      await updateWorkspace(workspace.id, {
        name: wsName.trim(),
        description: wsDesc.trim() || null,
      });
      await refreshSession();
      await loadWorkspaceData();
      setNotice("Informasi workspace berhasil diperbarui.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal memperbarui workspace."
      );
    } finally {
      setSavingWs(false);
    }
  }

  async function handleInviteMember(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!workspace || !inviteEmail.trim()) return;
    setInviting(true);
    setError(null);
    setNotice(null);
    setDevInviteToken(null);
    try {
      const res = await createWorkspaceInvitation(workspace.id, {
        email: inviteEmail.trim(),
        role: inviteRole,
      });
      setInviteEmail("");
      if (res.dev_accept_token) {
        setDevInviteToken(res.dev_accept_token);
      }
      setNotice(
        res.email_delivered
          ? `Undangan terkirim ke ${res.invitation.invited_email}.`
          : `Undangan dibuat untuk ${res.invitation.invited_email}. Gunakan tautan penerimaan di bawah bila SMTP dev tidak aktif.`
      );
      await loadWorkspaceData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal mengirim undangan anggota."
      );
    } finally {
      setInviting(false);
    }
  }

  async function handleRoleChange(
    memberUserId: string,
    newRole: "WORKSPACE_ADMIN" | "WORKSPACE_MEMBER"
  ): Promise<void> {
    if (!workspace) return;
    setError(null);
    try {
      await updateWorkspaceMemberRole(workspace.id, memberUserId, newRole);
      setNotice("Peran anggota berhasil diperbarui.");
      await loadWorkspaceData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal mengubah peran anggota."
      );
    }
  }

  async function handleRemoveMember(memberUserId: string): Promise<void> {
    if (!workspace) return;
    setError(null);
    try {
      await removeWorkspaceMember(workspace.id, memberUserId);
      setNotice("Anggota telah dihapus dari workspace.");
      await loadWorkspaceData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal mengeluarkan anggota."
      );
    }
  }

  async function handleRevokeInvitation(invitationId: string): Promise<void> {
    if (!workspace) return;
    setError(null);
    try {
      await revokeWorkspaceInvitation(workspace.id, invitationId);
      setNotice("Undangan berhasil dibatalkan.");
      await loadWorkspaceData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal membatalkan undangan."
      );
    }
  }

  async function handleDeleteWorkspace(): Promise<void> {
    if (!workspace) return;
    setDeletingWs(true);
    setError(null);
    try {
      await deleteWorkspace(workspace.id, confirmName.trim());
      setDeleteOpen(false);
      setConfirmName("");
      await refreshSession();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal menghapus workspace. Pastikan nama konfirmasi cocok."
      );
    } finally {
      setDeletingWs(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-16" />
        <Skeleton className="h-64" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 border-b border-brand-border pb-5 sm:flex-row sm:items-end">
        <div>
          <div className="flex items-center gap-2">
            <Badge tone={isOrg ? "info" : "neutral"}>
              {isOrg ? "ORGANISASI" : "PERSONAL"}
            </Badge>
            {workspace && <Badge tone="neutral">{workspace.my_role}</Badge>}
          </div>
          <h1 className="mt-2 font-serif text-3xl font-medium tracking-tight text-brand-ink">
            Workspace &amp; Tata Kelola Tim
          </h1>
          <p className="mt-1 text-sm text-brand-muted">
            Kelola keanggotaan, peran akses (RBAC), undangan, serta jejak audit
            workspace aktif.
          </p>
        </div>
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

      {devInviteToken && (
        <div className="rounded-xl border border-blue-200 bg-brand-blueSoft p-4 text-xs text-brand-ink">
          <p className="font-semibold text-brand-navy">
            Token Undangan (Mode Dev / Non-SMTP):
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <code className="break-all rounded bg-white px-2.5 py-1 text-[11px] border border-brand-border">
              {`/invitations/accept?token=${devInviteToken}`}
            </code>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                void navigator.clipboard.writeText(
                  `${window.location.origin}/invitations/accept?token=${devInviteToken}`
                );
              }}
            >
              <Copy className="h-3.5 w-3.5" />
              Salin Tautan
            </Button>
          </div>
        </div>
      )}

      {/* Workspace Information Form (Owner Only for Editing) */}
      <Card className="p-6">
        <div className="flex items-center gap-2 border-b border-brand-border pb-3">
          <Shield className="h-4 w-4 text-brand-blue" />
          <h2 className="text-sm font-semibold text-brand-ink">
            Identitas Workspace
          </h2>
        </div>

        <form onSubmit={handleSaveWorkspace} className="mt-4 grid gap-4 sm:grid-cols-2">
          <Input
            id="ws-name"
            label="Nama Workspace"
            value={wsName}
            disabled={!isOwner}
            onChange={(e) => setWsName(e.target.value)}
            required
          />
          <Input
            id="ws-slug"
            label="Slug Pengenal"
            value={workspace?.slug ?? ""}
            disabled
          />
          <div className="sm:col-span-2">
            <Textarea
              id="ws-desc"
              label="Deskripsi"
              value={wsDesc}
              disabled={!isOwner}
              onChange={(e) => setWsDesc(e.target.value)}
              placeholder="Catatan ruang lingkup regulasi atau departemen workspace"
            />
          </div>
          {isOwner && (
            <div className="flex justify-end sm:col-span-2">
              <Button type="submit" variant="dark" loading={savingWs}>
                Simpan Perubahan Workspace
              </Button>
            </div>
          )}
        </form>
      </Card>

      {/* Organization Members & Invitations */}
      {isOrg ? (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Members List */}
          <Card className="p-6 lg:col-span-7">
            <div className="flex items-center justify-between border-b border-brand-border pb-3">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-brand-blue" />
                <h2 className="text-sm font-semibold text-brand-ink">
                  Anggota Workspace ({members.length})
                </h2>
              </div>
            </div>

            <div className="mt-4 divide-y divide-brand-border">
              {members.map((member) => {
                const isMemberOwner = member.role === "WORKSPACE_OWNER";
                const isSelf = member.user_id === user?.id;
                const canModifyThisMember = canAdmin && !isMemberOwner && !isSelf;
                return (
                  <div
                    key={member.user_id}
                    className="flex flex-col justify-between gap-3 py-3.5 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-brand-ink">
                        {member.full_name}{" "}
                        {isSelf && (
                          <span className="text-xs text-brand-blue">(Anda)</span>
                        )}
                      </p>
                      <p className="truncate text-xs text-brand-muted">
                        {member.email}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      {canModifyThisMember ? (
                        <>
                          <select
                            aria-label={`Ubah peran ${member.full_name}`}
                            value={member.role}
                            onChange={(e) =>
                              void handleRoleChange(
                                member.user_id,
                                e.target.value as
                                  | "WORKSPACE_ADMIN"
                                  | "WORKSPACE_MEMBER"
                              )
                            }
                            className="rounded-lg border border-brand-border bg-white px-2.5 py-1.5 text-xs font-medium text-brand-ink"
                          >
                            <option value="WORKSPACE_MEMBER">Member</option>
                            <option value="WORKSPACE_ADMIN">Admin</option>
                          </select>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => void handleRemoveMember(member.user_id)}
                            aria-label={`Hapus ${member.full_name}`}
                            className="text-rose-700 hover:bg-rose-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </>
                      ) : (
                        <Badge tone={isMemberOwner ? "info" : "neutral"}>
                          {member.role}
                        </Badge>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>

          {/* Invite & Pending Invitations (Owner / Admin Only) */}
          <Card className="p-6 lg:col-span-5">
            <div className="flex items-center gap-2 border-b border-brand-border pb-3">
              <MailPlus className="h-4 w-4 text-brand-blue" />
              <h2 className="text-sm font-semibold text-brand-ink">
                Undang Anggota Baru
              </h2>
            </div>

            {canAdmin ? (
              <>
                <form onSubmit={handleInviteMember} className="mt-4 space-y-3">
                  <Input
                    id="invite-email"
                    label="Email Rekan Tim"
                    type="email"
                    required
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="rekan@organisasi.co.id"
                  />
                  <Select
                    id="invite-role"
                    label="Peran Awal"
                    value={inviteRole}
                    onChange={(e) =>
                      setInviteRole(
                        e.target.value as "WORKSPACE_MEMBER" | "WORKSPACE_ADMIN"
                      )
                    }
                  >
                    <option value="WORKSPACE_MEMBER">
                      WORKSPACE_MEMBER (Unggah &amp; Tanya AI)
                    </option>
                    <option value="WORKSPACE_ADMIN">
                      WORKSPACE_ADMIN (Kelola Anggota &amp; Hapus Dokumen)
                    </option>
                  </Select>
                  <Button
                    type="submit"
                    variant="dark"
                    loading={inviting}
                    className="w-full"
                  >
                    Kirim Undangan
                  </Button>
                </form>

                <div className="mt-6 border-t border-brand-border pt-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-brand-muted">
                    Daftar Undangan ({invitations.length})
                  </h3>
                  {invitations.length === 0 ? (
                    <p className="mt-2 text-xs text-brand-muted">
                      Belum ada undangan tercatat pada workspace ini.
                    </p>
                  ) : (
                    <div className="mt-3 space-y-2">
                      {invitations.map((inv) => (
                        <div
                          key={inv.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-brand-border bg-brand-surface/50 px-3 py-2.5"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-medium text-brand-ink">
                              {inv.invited_email}
                            </p>
                            <p className="text-[11px] text-brand-muted">
                              {inv.role} · Status: {inv.status}
                            </p>
                          </div>
                          {inv.status === "PENDING" && (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => void handleRevokeInvitation(inv.id)}
                            >
                              Batalkan
                            </Button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <p className="mt-4 text-xs leading-relaxed text-brand-muted">
                Hanya Workspace Owner atau Admin yang dapat mengundang anggota
                baru dan mengelola peran tim.
              </p>
            )}
          </Card>
        </div>
      ) : (
        <EmptyState
          icon={<Users className="h-5 w-5" />}
          title="Ini adalah Workspace Personal Anda"
          description="Workspace personal dibuat otomatis untuk penggunaan pribadi. Untuk berkolaborasi bersama tim, buat Workspace Organisasi dari pemilih workspace di sidebar."
        />
      )}

      {/* Audit Logs (Owner / Admin Only) */}
      {canAdmin && (
        <Card className="p-6">
          <div className="flex items-center justify-between border-b border-brand-border pb-3">
            <div className="flex items-center gap-2">
              <ScrollText className="h-4 w-4 text-brand-blue" />
              <h2 className="text-sm font-semibold text-brand-ink">
                Jejak Audit Aktivitas ({auditTotal})
              </h2>
            </div>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="secondary"
                disabled={auditPage <= 1}
                onClick={() => setAuditPage((p) => Math.max(1, p - 1))}
              >
                Sebelumnya
              </Button>
              <span className="text-xs text-brand-muted">Hal. {auditPage}</span>
              <Button
                size="sm"
                variant="secondary"
                disabled={auditPage * 10 >= auditTotal}
                onClick={() => setAuditPage((p) => p + 1)}
              >
                Berikutnya
              </Button>
            </div>
          </div>

          {auditLogs.length === 0 ? (
            <p className="mt-4 text-xs text-brand-muted">
              Belum ada catatan audit pada halaman ini.
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-brand-border text-brand-muted">
                    <th className="pb-2 font-medium">Waktu</th>
                    <th className="pb-2 font-medium">Aksi</th>
                    <th className="pb-2 font-medium">Tipe Sumber Daya</th>
                    <th className="pb-2 font-medium">Alamat IP</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-brand-border">
                  {auditLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="py-2.5 text-brand-muted">
                        {new Date(log.created_at).toLocaleString("id-ID")}
                      </td>
                      <td className="py-2.5 font-medium text-brand-ink">
                        {log.action}
                      </td>
                      <td className="py-2.5 text-brand-muted">
                        {log.resource_type ?? "-"}
                      </td>
                      <td className="py-2.5 font-mono text-[11px] text-brand-muted">
                        {log.ip_address ?? "-"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* Danger Zone: Delete Organization Workspace (Owner Only) */}
      {isOwner && isOrg && workspace && (
        <Card className="border-rose-200 bg-rose-50/40 p-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-semibold text-rose-900">
                <AlertTriangle className="h-4 w-4 text-rose-600" />
                Zona Berbahaya: Hapus Workspace Organisasi
              </h2>
              <p className="mt-1 text-xs text-rose-800">
                Menghapus workspace akan menonaktifkan seluruh dokumen, indeks,
                serta akses anggota secara permanen.
              </p>
            </div>
            <Button variant="danger" onClick={() => setDeleteOpen(true)}>
              Hapus Workspace Ini
            </Button>
          </div>
        </Card>
      )}

      <Modal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Konfirmasi Penghapusan Workspace"
        description={`Ketik ulang "${workspace?.name ?? ""}" untuk menghapus workspace organisasi ini secara permanen.`}
      >
        <div className="space-y-4">
          <Input
            id="confirm-delete-ws"
            label="Nama Workspace Konfirmasi"
            value={confirmName}
            onChange={(e) => setConfirmName(e.target.value)}
            placeholder={workspace?.name ?? ""}
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDeleteOpen(false)}>
              Batal
            </Button>
            <Button
              variant="danger"
              loading={deletingWs}
              disabled={confirmName.trim() !== (workspace?.name ?? "")}
              onClick={() => void handleDeleteWorkspace()}
            >
              Ya, Hapus Permanen
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
