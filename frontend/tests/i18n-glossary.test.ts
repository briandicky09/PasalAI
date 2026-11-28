import { describe, expect, it } from "vitest";

import {
  formatAnswerStatus,
  formatAuditAction,
  formatChatStage,
  formatDocumentStatus,
  formatInvitationStatus,
  formatWorkspaceRole,
  formatWorkspaceType,
  GLOSSARY,
} from "@/lib/i18n/id";

describe("Glossary & Display Formatters Bahasa Indonesia Sederhana", () => {
  it("memetakan peran ruang kerja dan tipe ruang kerja ke Bahasa Indonesia natural", () => {
    expect(formatWorkspaceRole("WORKSPACE_OWNER")).toBe("Pemilik");
    expect(formatWorkspaceRole("WORKSPACE_ADMIN")).toBe("Admin");
    expect(formatWorkspaceRole("WORKSPACE_MEMBER")).toBe("Anggota");
    expect(formatWorkspaceType("PERSONAL")).toBe("Pribadi");
    expect(formatWorkspaceType("ORGANIZATION")).toBe("Organisasi");
  });

  it("memetakan status dokumen, undangan, jawaban, tahap chat, dan log audit secara konsisten", () => {
    expect(formatDocumentStatus("QUEUED")).toBe("Menunggu Diproses");
    expect(formatDocumentStatus("INDEXED")).toBe("Siap Digunakan");
    expect(formatDocumentStatus("FAILED")).toBe("Gagal Diproses");

    expect(formatInvitationStatus("PENDING")).toBe("Menunggu");
    expect(formatInvitationStatus("ACCEPTED")).toBe("Diterima");
    expect(formatInvitationStatus("REJECTED")).toBe("Ditolak");

    expect(formatAnswerStatus("ANSWERED")).toBe("Didukung Dokumen");
    expect(formatAnswerStatus("ABSTAINED")).toBe("Informasi Belum Cukup");

    expect(formatChatStage("searching")).toContain("Sedang mencari informasi");
    expect(formatAuditAction("DOCUMENT_DELETED")).toBe("Menghapus dokumen");
    expect(GLOSSARY.dashboard).toBe("Beranda");
    expect(GLOSSARY.documentLibrary).toBe("Dokumen Saya");
  });
});
