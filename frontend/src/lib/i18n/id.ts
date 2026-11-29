export const GLOSSARY = {
  dashboard: "Beranda",
  workspace: "Ruang Kerja",
  documentLibrary: "Dokumen Saya",
  aiAssistant: "Asisten AI",
  chatHistory: "Riwayat Percakapan",
  uploadDocument: "Unggah Dokumen",
  processing: "Sedang Diproses",
  ingestion: "Pemrosesan Dokumen",
  indexed: "Siap Digunakan",
  failed: "Gagal Diproses",
  retry: "Coba Lagi",
  search: "Cari",
  filter: "Saring",
  settings: "Pengaturan",
  members: "Anggota",
  invitation: "Undangan",
  pending: "Menunggu",
  accepted: "Diterima",
  rejected: "Ditolak",
  owner: "Pemilik",
  admin: "Admin",
  member: "Anggota",
  citation: "Kutipan Sumber",
  source: "Sumber",
  evidence: "Bukti Pendukung",
  retrieval: "Pencarian Informasi",
  hybridSearch: "Pencarian Gabungan",
  semanticSearch: "Pencarian Berdasarkan Makna",
  reranking: "Pengurutan Ulang Hasil",
  streaming: "Menampilkan Jawaban Secara Bertahap",
} as const;

export const UI_COMMON = {
  tagline: "Pahami Setiap Dokumen. Cek Setiap Jawaban.",
  buttons: {
    addDocument: "Tambah Dokumen",
    submit: "Kirim",
    cancel: "Batal",
    delete: "Hapus",
    confirm: "Ya, Lanjutkan",
    continueAction: "Lanjutkan",
    getStarted: "Mulai Sekarang",
    learnMore: "Pelajari Lebih Lanjut",
    tryDemo: "Coba Demo",
    createWorkspace: "Buat Ruang Kerja",
    retry: "Coba Lagi",
    login: "Masuk",
    register: "Daftar Sekarang",
    logout: "Keluar",
  },
  messages: {
    processingInfo:
      "Dokumen kamu sedang diproses. Setelah selesai, kamu bisa mulai mencari informasi dan bertanya kepada AI.",
    insufficientEvidence:
      "Maaf, informasi dalam dokumen yang tersedia belum cukup untuk menjawab pertanyaan ini.",
    retrievalSuccess: "Informasi berhasil ditemukan.",
    ingestionFailed: "Dokumen gagal diproses. Silakan coba lagi.",
    manageMembersSubtitle: "Atur anggota dan hak akses di ruang kerja kamu.",
    askDocumentsPrompt:
      "Tanyakan apa saja tentang dokumen yang sudah kamu unggah.",
    confirmDeleteDocument:
      "Apakah kamu yakin ingin menghapus dokumen ini? Dokumen yang dihapus tidak dapat digunakan lagi di ruang kerja ini.",
  },
} as const;

export function formatWorkspaceRole(role: string): string {
  switch (role.toUpperCase()) {
    case "WORKSPACE_OWNER":
      return GLOSSARY.owner;
    case "WORKSPACE_ADMIN":
      return GLOSSARY.admin;
    case "WORKSPACE_MEMBER":
      return GLOSSARY.member;
    default:
      return role;
  }
}

export function formatWorkspaceType(type: string): string {
  switch (type.toUpperCase()) {
    case "PERSONAL":
      return "Pribadi";
    case "ORGANIZATION":
      return "Organisasi";
    case "DEMO":
      return "Demo";
    default:
      return type;
  }
}

export function formatDocumentStatus(status: string): string {
  switch (status.toUpperCase()) {
    case "QUEUED":
      return "Menunggu Diproses";
    case "PARSING":
      return "Membaca Dokumen";
    case "CHUNKING":
      return "Menyiapkan Bagian Dokumen";
    case "EMBEDDING":
      return "Menyiapkan Pencarian";
    case "INDEXED":
      return GLOSSARY.indexed;
    case "FAILED":
      return GLOSSARY.failed;
    default:
      return status;
  }
}

export function formatInvitationStatus(status: string): string {
  switch (status.toUpperCase()) {
    case "PENDING":
      return GLOSSARY.pending;
    case "ACCEPTED":
      return GLOSSARY.accepted;
    case "REJECTED":
      return GLOSSARY.rejected;
    case "REVOKED":
      return "Dibatalkan";
    case "EXPIRED":
      return "Kedaluwarsa";
    default:
      return status;
  }
}

export function formatAnswerStatus(status: string | null | undefined): string {
  if (!status) return "";
  switch (status.toUpperCase()) {
    case "ANSWERED":
      return "Didukung Dokumen";
    case "PARTIAL":
      return "Sebagian Terjawab";
    case "ABSTAINED":
      return "Informasi Belum Cukup";
    default:
      return status;
  }
}

export function formatChatStage(stage: string): string {
  switch (stage.toLowerCase()) {
    case "searching":
      return "Sedang mencari informasi di dokumen...";
    case "reranking":
      return "Memilih bagian dokumen yang paling sesuai...";
    case "evaluating":
      return "Memeriksa kecukupan bukti pendukung...";
    case "generating":
      return "Sedang menyusun jawaban...";
    case "verifying":
      return "Mencocokkan jawaban dengan kutipan sumber...";
    default:
      return "Sedang memproses pertanyaan kamu...";
  }
}

export function formatPlatformRole(role: string): string {
  switch (role.toUpperCase()) {
    case "USER":
      return "Pengguna";
    case "PLATFORM_OPERATOR":
      return "Operator Layanan";
    case "SUPER_ADMIN":
      return "Admin Utama";
    default:
      return role;
  }
}

export function formatAuditAction(action: string): string {
  const key = action.toUpperCase();
  const map: Record<string, string> = {
    DOCUMENT_UPLOADED: "Mengunggah dokumen",
    DOCUMENT_UPDATED: "Mengubah info dokumen",
    DOCUMENT_DELETED: "Menghapus dokumen",
    DOCUMENT_RETRIED: "Mengulang pemrosesan dokumen",
    MEMBER_INVITED: "Mengundang anggota baru",
    MEMBER_ROLE_UPDATED: "Mengubah peran anggota",
    MEMBER_REMOVED: "Mengeluarkan anggota",
    INVITATION_ACCEPTED: "Menerima undangan",
    INVITATION_REJECTED: "Menolak undangan",
    INVITATION_REVOKED: "Membatalkan undangan",
    WORKSPACE_CREATED: "Membuat ruang kerja",
    WORKSPACE_UPDATED: "Mengubah info ruang kerja",
    WORKSPACE_DELETED: "Menghapus ruang kerja",
    AI_QUERY_ANSWERED: "Menjawab pertanyaan dokumen",
    AI_QUERY_COMPLETED: "Menyelesaikan jawaban AI",
    AI_QUERY_ABSTAINED: "Pertanyaan di luar isi dokumen",
    OPS_INGESTION_JOB_RETRIED: "Mengulang antrean pemrosesan gagal",
    ADMIN_USER_STATUS_UPDATED: "Mengubah status aktif pengguna",
    ADMIN_WORKSPACE_UPDATED: "Mengubah detail ruang kerja",
  };
  return map[key] ?? action.replaceAll("_", " ").toLowerCase();
}

export function formatRetrievalMode(mode: string): string {
  switch (mode.toUpperCase()) {
    case "VECTOR_ONLY":
      return "Pencarian Makna Saja (Vector)";
    case "HYBRID_RRF":
      return "Gabungan Kata Kunci & Makna (RRF)";
    case "HYBRID_RRF_RERANK":
      return "Gabungan + Penyaringan Ulang (Rerank)";
    default:
      return mode;
  }
}

export function formatEvalCategory(category: string): string {
  switch (category.toUpperCase()) {
    case "FACTUAL":
      return "Faktual";
    case "COMPREHENSION":
      return "Pemahaman Konteks";
    case "COMPARISON":
      return "Perbandingan Lintas Bagian";
    case "OUT_OF_SCOPE":
      return "Di Luar Isi Dokumen";
    case "AMBIGUOUS":
      return "Pertanyaan Ambigu";
    default:
      return category;
  }
}
