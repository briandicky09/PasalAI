import fs from "node:fs";
import path from "node:path";
import { expect, test, type Page, type Route } from "@playwright/test";

const VIEWPORTS = [
  { name: "mobile-320", width: 320, height: 568 },
  { name: "mobile-360", width: 360, height: 800 },
  { name: "mobile-375", width: 375, height: 812 },
  { name: "mobile-390", width: 390, height: 844 },
  { name: "mobile-414", width: 414, height: 896 },
  { name: "mobile-430", width: 430, height: 932 },
  { name: "tablet-768", width: 768, height: 1024 },
  { name: "tablet-1024", width: 1024, height: 768 },
  { name: "laptop-1280", width: 1280, height: 800 },
  { name: "desktop-1366", width: 1366, height: 768 },
  { name: "desktop-1440", width: 1440, height: 900 },
  { name: "desktop-1920", width: 1920, height: 1080 },
] as const;

const REPRESENTATIVE_SHOT_VIEWPORTS = new Set([
  "mobile-320",
  "mobile-390",
  "tablet-768",
  "desktop-1440",
]);

const WORKSPACE_ID = "11111111-1111-1111-1111-111111111111";
const PERSONAL_WS_ID = "22222222-2222-2222-2222-222222222222";
const USER_ID = "33333333-3333-3333-3333-333333333333";
const DOC_1_ID = "44444444-4444-4444-4444-444444444444";
const DOC_2_ID = "55555555-5555-5555-5555-555555555555";
const SESSION_1_ID = "66666666-6666-6666-6666-666666666666";
const TRACE_1_ID = "77777777-7777-7777-7777-777777777777";
const EVAL_RUN_1 = "88888888-8888-8888-8888-888888888881";
const EVAL_RUN_2 = "88888888-8888-8888-8888-888888888882";

const LONG_WS_NAME =
  "Ruang Kerja Tim Hukum & Kepatuhan Regulasi Korporat Indonesia";
const LONG_FILENAME =
  "Peraturan_Otoritas_Jasa_Keuangan_Nomor_11_POJK_03_2022_Penyelenggaraan_Teknologi_Informasi_Bank_Umum.pdf";
const LONG_EMAIL =
  "kepala.divisi.kepatuhan.korporat@perusahaan-regulasi-indonesia.co.id";
const LONG_URL =
  "https://regulasi.contoh-korporat-indonesia.co.id/peraturan/2026/pelindungan-data-pribadi-pasal-46-ayat-1";
const MOCK_PDF_URL = "https://mock-storage.local/demo-document.pdf";

function buildMockPdfBuffer(): Buffer {
  const escapeText = (t: string) =>
    t.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
  const s1 = `BT /F1 12 Tf 64 720 Td (${escapeText("Pasal 1 Ketentuan Umum Pelindungan Data Pribadi.")}) Tj ET`;
  const s2 = `BT /F1 12 Tf 64 720 Td (${escapeText("Pasal 46 Pemberitahuan kegagalan pelindungan data maksimal 3x24 jam.")}) Tj ET`;
  const objs = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 5 0 R /Resources << /Font << /F1 7 0 R >> >> >>\nendobj\n",
    "4 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 6 0 R /Resources << /Font << /F1 7 0 R >> >> >>\nendobj\n",
    `5 0 obj\n<< /Length ${Buffer.byteLength(s1, "ascii")} >>\nstream\n${s1}\nendstream\nendobj\n`,
    `6 0 obj\n<< /Length ${Buffer.byteLength(s2, "ascii")} >>\nstream\n${s2}\nendstream\nendobj\n`,
    "7 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objs) {
    offsets.push(Buffer.byteLength(pdf, "ascii"));
    pdf += obj;
  }
  const xref = Buffer.byteLength(pdf, "ascii");
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf, "ascii");
}

const MOCK_PDF_BYTES = buildMockPdfBuffer();

function fulfillJson(route: Route, data: unknown, status = 200): Promise<void> {
  return route.fulfill({
    status,
    contentType: "application/json",
    body: JSON.stringify(data),
  });
}

async function setupApiMocks(page: Page): Promise<void> {
  await page.route("https://mock-storage.local/**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/pdf",
      headers: {
        "access-control-allow-origin": "*",
        "content-length": String(MOCK_PDF_BYTES.byteLength),
      },
      body: MOCK_PDF_BYTES,
    });
  });

  await page.route("**/api/v1/**", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const pathname = url.pathname;
    const method = req.method().toUpperCase();

    if (pathname === "/api/v1/health/ready") {
      return fulfillJson(route, {
        status: "ready",
        service: "backend",
        environment: "staging",
        version: "0.2.0",
        checks: {
          database: { healthy: true, detail: "ok" },
          pgvector: { healthy: true, detail: "ok" },
          fts_indonesian: {
            healthy: true,
            detail: "pg_catalog.indonesian tersedia",
          },
          redis: { healthy: true, detail: "ok" },
          storage: { healthy: true, detail: "ok" },
          worker: { healthy: true, detail: "Worker aktif" },
        },
      });
    }

    if (pathname === "/api/v1/auth/me") {
      return fulfillJson(route, {
        user: {
          id: USER_ID,
          email: LONG_EMAIL,
          full_name: "Budi Santoso Kepatuhan Nusantara",
          platform_role: "SUPER_ADMIN",
          is_active: true,
          created_at: "2026-11-01T08:00:00Z",
        },
        workspaces: [
          {
            id: WORKSPACE_ID,
            name: LONG_WS_NAME,
            slug: "tim-hukum-kepatuhan-regulasi-korporat",
            type: "ORGANIZATION",
            role: "WORKSPACE_OWNER",
          },
          {
            id: PERSONAL_WS_ID,
            name: "Ruang Kerja Pribadi",
            slug: "ruang-kerja-pribadi",
            type: "PERSONAL",
            role: "WORKSPACE_OWNER",
          },
        ],
        csrf_token: "mock-csrf-token",
      });
    }

    if (pathname === "/api/v1/auth/sessions") {
      return fulfillJson(route, {
        items: [
          {
            id: "sess-1",
            user_agent:
              "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
            ip_address: "103.144.12.88",
            expires_at: "2026-12-12T08:00:00Z",
            last_seen_at: "2026-12-06T03:00:00Z",
            created_at: "2026-12-01T08:00:00Z",
            is_current: true,
          },
          {
            id: "sess-2",
            user_agent:
              "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile Safari/604.1",
            ip_address: "180.244.10.22",
            expires_at: "2026-12-11T08:00:00Z",
            last_seen_at: "2026-12-05T14:20:00Z",
            created_at: "2026-12-01T09:00:00Z",
            is_current: false,
          },
        ],
      });
    }

    if (pathname === "/api/v1/demo/documents") {
      return fulfillJson(route, {
        items: [
          {
            id: DOC_1_ID,
            title:
              "Ringkasan Pelindungan Data Pribadi & Tata Kelola Insiden Keamanan Siber (Contoh Demo)",
            category: "Regulasi",
            document_number: "UU PDP No. 27",
            document_year: 2022,
            page_count: 2,
          },
          {
            id: DOC_2_ID,
            title:
              "Panduan Tata Kelola Arsip, Akses Rahasia & Kepatuhan Internal",
            category: "SOP",
            document_number: "SOP-DEMO-02",
            document_year: 2025,
            page_count: 2,
          },
        ],
      });
    }

    if (pathname === "/api/v1/demo/prompts") {
      return fulfillJson(route, {
        items: [
          {
            id: "demo-1",
            question:
              "Apa kewajiban utama Pengendali Data Pribadi ketika terjadi kegagalan pelindungan data?",
            is_out_of_scope: false,
          },
          {
            id: "demo-oos",
            question:
              "Berapa tarif pajak ekspor komoditas menurut dokumen ini?",
            is_out_of_scope: true,
          },
        ],
      });
    }

    if (pathname === "/api/v1/demo/ask" && method === "POST") {
      const cit = {
        marker: "[c1]",
        document_id: DOC_1_ID,
        document_title: "Ringkasan Pelindungan Data Pribadi (Contoh Demo)",
        chunk_id: "chunk-demo-1",
        page_number: 2,
        source_excerpt:
          "Pengendali Data Pribadi wajib menyampaikan pemberitahuan secara tertulis paling lambat 3 x 24 jam kepada Subjek Data Pribadi dan lembaga berwenang.",
        claim_text: "Wajib lapor tertulis paling lambat 3 x 24 jam",
        verification_status: "SUPPORTED",
        article_label: "Pasal 46 Ayat (1)",
        section_path: "BAB IV > Kegagalan Pelindungan Data",
        bboxes: [
          { page: 2, x0: 0.08, y0: 0.12, x1: 0.9, y1: 0.22 },
        ],
      };
      const answerText =
        "**Kewajiban Utama Pemberitahuan Insiden:**\n\n" +
        "* **Batas Waktu:** Pengendali Data Pribadi wajib melapor secara tertulis paling lambat 3 × 24 jam [c1].\n" +
        `Referensi tambahan: ${LONG_URL}\n` +
        "```text\n[RINGKASAN] Notifikasi Insiden -> Subjek Data & Lembaga Pengawas <= 72 jam\n```";
      const sseBody =
        `event: stage\ndata: ${JSON.stringify({ stage: "generating" })}\n\n` +
        `event: token\ndata: ${JSON.stringify({ delta: answerText })}\n\n` +
        `event: citations\ndata: ${JSON.stringify({ citations: [cit] })}\n\n` +
        `event: verification\ndata: ${JSON.stringify({ answer_status: "ANSWERED" })}\n\n` +
        `event: done\ndata: ${JSON.stringify({ message_id: "demo-msg-1" })}\n\n`;
      return route.fulfill({
        status: 200,
        contentType: "text/event-stream",
        body: sseBody,
      });
    }

    if (pathname.endsWith("/view-url")) {
      return fulfillJson(route, {
        url: MOCK_PDF_URL,
        expires_in_seconds: 120,
        title: LONG_FILENAME,
        page_count: 2,
      });
    }

    if (
      pathname === `/api/v1/workspaces/${WORKSPACE_ID}` ||
      pathname === `/api/v1/workspaces/${PERSONAL_WS_ID}`
    ) {
      return fulfillJson(route, {
        id: WORKSPACE_ID,
        name: LONG_WS_NAME,
        slug: "tim-hukum-kepatuhan-regulasi-korporat",
        type: "ORGANIZATION",
        description:
          "Ruang kerja terisolasi untuk menyimpan peraturan, SOP operasional, dan dokumen kepatuhan.",
        my_role: "WORKSPACE_OWNER",
        created_at: "2026-11-01T08:00:00Z",
        updated_at: "2026-12-01T08:00:00Z",
      });
    }

    if (pathname.endsWith("/members")) {
      return fulfillJson(route, {
        items: [
          {
            user_id: USER_ID,
            full_name: "Budi Santoso Kepatuhan Nusantara",
            email: LONG_EMAIL,
            role: "WORKSPACE_OWNER",
            joined_at: "2026-11-01T08:00:00Z",
          },
          {
            user_id: "member-2",
            full_name: "Rina Kartika Dewi Legal Analyst",
            email: "rina.kartika.dewi.legal.analyst@perusahaan-regulasi-indonesia.co.id",
            role: "WORKSPACE_MEMBER",
            joined_at: "2026-11-15T08:00:00Z",
          },
        ],
      });
    }

    if (pathname.endsWith("/invitations")) {
      return fulfillJson(route, {
        items: [
          {
            id: "inv-1",
            workspace_id: WORKSPACE_ID,
            invited_email:
              "auditor.kepatuhan.eksternal@firma-hukum-nusantara.co.id",
            role: "WORKSPACE_ADMIN",
            status: "PENDING",
            expires_at: "2026-12-10T08:00:00Z",
            accepted_at: null,
            created_at: "2026-12-01T08:00:00Z",
          },
        ],
      });
    }

    if (pathname.endsWith("/audit-logs")) {
      return fulfillJson(route, {
        items: [
          {
            id: "audit-1",
            workspace_id: WORKSPACE_ID,
            actor_user_id: USER_ID,
            action: "DOCUMENT_UPLOADED",
            resource_type: "document",
            resource_id: DOC_1_ID,
            metadata: {},
            ip_address: "103.144.12.88",
            request_id: "req-1",
            created_at: "2026-12-05T10:00:00Z",
          },
        ],
        pagination: { page: 1, page_size: 10, total: 1 },
      });
    }

    if (/^\/api\/v1\/workspaces\/[^/]+\/documents$/.test(pathname)) {
      return fulfillJson(route, {
        items: [
          {
            id: DOC_1_ID,
            workspace_id: WORKSPACE_ID,
            title:
              "Peraturan Otoritas Jasa Keuangan Nomor 11 Tahun 2022 tentang Penyelenggaraan Teknologi Informasi Bank Umum",
            original_filename: LONG_FILENAME,
            file_size_bytes: 2_450_120,
            page_count: 2,
            category: "Regulasi Perbankan",
            document_number: "POJK No. 11/POJK.03/2022",
            document_year: 2022,
            pdf_metadata: {
              text_pages_count: 1,
              scanned_pages: [2],
              partial_scan_warning: true,
            },
            status: "INDEXED",
            failure_code: null,
            failure_message: null,
            chunk_count: 12,
            created_at: "2026-12-01T08:00:00Z",
          },
          {
            id: DOC_2_ID,
            workspace_id: WORKSPACE_ID,
            title: "Lampiran_Scan_Kontrak_Pengadaan_Tanpa_Lapisan_Teks_2026.pdf",
            original_filename:
              "Lampiran_Scan_Kontrak_Pengadaan_Tanpa_Lapisan_Teks_2026.pdf",
            file_size_bytes: 940_000,
            page_count: 4,
            category: "Kontrak",
            document_number: null,
            document_year: 2026,
            status: "FAILED",
            failure_code: "SCANNED_PDF_UNSUPPORTED",
            failure_message:
              "File PDF ini seluruhnya berupa gambar hasil pindai (scan) tanpa teks yang dapat dibaca.",
            chunk_count: 0,
            created_at: "2026-12-02T08:00:00Z",
          },
        ],
        pagination: { page: 1, page_size: 50, total: 2 },
      });
    }

    if (/^\/api\/v1\/workspaces\/[^/]+\/chat\/sessions$/.test(pathname)) {
      return fulfillJson(route, {
        items: [
          {
            id: SESSION_1_ID,
            workspace_id: WORKSPACE_ID,
            title:
              "Analisis Kewajiban Pelaporan Insiden Data Pribadi & POJK Tata Kelola TI",
            scoped_document_ids: [DOC_1_ID],
            created_at: "2026-12-04T08:00:00Z",
          },
        ],
        pagination: { page: 1, page_size: 20, total: 1 },
      });
    }

    if (
      pathname ===
      `/api/v1/workspaces/${WORKSPACE_ID}/chat/sessions/${SESSION_1_ID}` ||
      /^\/api\/v1\/workspaces\/[^/]+\/chat\/sessions\/[^/]+$/.test(pathname)
    ) {
      return fulfillJson(route, {
        session: {
          id: SESSION_1_ID,
          workspace_id: WORKSPACE_ID,
          title:
            "Analisis Kewajiban Pelaporan Insiden Data Pribadi & POJK Tata Kelola TI",
          scoped_document_ids: [DOC_1_ID],
          created_at: "2026-12-04T08:00:00Z",
        },
        messages: [
          {
            id: "msg-user-1",
            role: "USER",
            content:
              "Bagaimana prosedur pelaporan kegagalan pelindungan data dan apakah ada tautan rujukan https://contoh.regulasi.indonesia.co.id/dokumen-panjang-sekali-tanpa-spasi?",
            answer_status: null,
            abstention_reason: null,
            citations: [],
          },
          {
            id: "msg-assistant-1",
            role: "ASSISTANT",
            content:
              "**Ringkasan Ketentuan Pelaporan:**\n\n" +
              "* **Batas Waktu:** Pemberitahuan tertulis maksimal 3 × 24 jam sejak kegagalan diketahui [c1].\n" +
              `Dokumen rujukan internal: ${LONG_URL}\n` +
              "```json\n{\"status\":\"WAJIB_LAPOR\",\"batas_jam\":72,\"rujukan\":\"Pasal_46_Ayat_1_UU_PDP_2022_Pelindungan_Data_Pribadi\"}\n```",
            answer_status: "ANSWERED",
            abstention_reason: null,
            citations: [
              {
                marker: "[c1]",
                document_id: DOC_1_ID,
                document_title: LONG_FILENAME,
                chunk_id: "chunk-chat-1",
                page_number: 2,
                source_excerpt:
                  "Pasal 46 ayat (1): Dalam hal terjadi kegagalan Pelindungan Data Pribadi, Pengendali Data Pribadi wajib menyampaikan pemberitahuan secara tertulis paling lambat 3 x 24 jam.",
                claim_text: "Pemberitahuan tertulis maksimal 3 x 24 jam.",
                verification_status: "SUPPORTED",
                article_label: "Pasal 46 Ayat (1)",
                section_path: "BAB IV > Kegagalan Pelindungan Data",
                bboxes: [{ page: 2, x0: 0.08, y0: 0.12, x1: 0.9, y1: 0.22 }],
              },
            ],
          },
        ],
      });
    }

    if (pathname === "/api/v1/ops/health-summary") {
      return fulfillJson(route, {
        status_counts: { QUEUED: 1, PARSING: 0, INDEXED: 12, FAILED: 1 },
        total_jobs: 14,
        services: [
          {
            key: "database",
            label: "Neon Postgres + pgvector",
            healthy: true,
            detail: "Tersambung via ep-lingering-bar-bimpyi65-pooler.c-5.ap-southeast-1.aws.neon.tech",
          },
          {
            key: "redis",
            label: "Upstash Redis",
            healthy: true,
            detail: "TLS rediss://direct-hornet-247778.upstash.io:6379 aktif",
          },
          {
            key: "storage",
            label: "Neon Object Storage",
            healthy: true,
            detail: "Bucket pasalai-documents dapat diakses via path-style S3",
          },
        ],
        ai_providers: {
          embedding_provider: "openai_compatible",
          embedding_model: "jina-embeddings-v3",
          reranker_provider: "jina",
          reranker_model: "jina-reranker-v2-base-multilingual",
          llm_provider: "openai_compatible",
          llm_model: "gemini-3.5-flash-lite",
          pricing_configured: false,
        },
      });
    }

    if (pathname === "/api/v1/ops/ingestion-jobs") {
      return fulfillJson(route, {
        items: [
          {
            id: "job-failed-12345678",
            workspace_id: WORKSPACE_ID,
            document_id: DOC_2_ID,
            arq_job_id: "inline:job-failed-12345678",
            status: "FAILED",
            attempt_count: 1,
            max_attempts: 3,
            error_code: "SCANNED_PDF_UNSUPPORTED",
            error_detail_internal:
              "PdfParseError: 0 meaningful pages extracted across 4 pages (scanned image PDF without embedded text layer).",
            metrics: {},
            started_at: "2026-12-05T04:00:00Z",
            finished_at: "2026-12-05T04:00:01Z",
            created_at: "2026-12-05T04:00:00Z",
            updated_at: "2026-12-05T04:00:01Z",
          },
        ],
        pagination: { page: 1, page_size: 30, total: 1 },
      });
    }

    if (pathname === "/api/v1/ops/users") {
      return fulfillJson(route, {
        items: [
          {
            id: USER_ID,
            email: LONG_EMAIL,
            full_name: "Budi Santoso Kepatuhan Nusantara",
            platform_role: "SUPER_ADMIN",
            is_active: true,
            workspace_count: 2,
            created_at: "2026-11-01T08:00:00Z",
          },
          {
            id: "user-2",
            email: "operator.layanan.pasalai@perusahaan-regulasi-indonesia.co.id",
            full_name: "Operator Layanan Sistem",
            platform_role: "PLATFORM_OPERATOR",
            is_active: true,
            workspace_count: 1,
            created_at: "2026-11-10T08:00:00Z",
          },
        ],
        pagination: { page: 1, page_size: 50, total: 2 },
      });
    }

    if (pathname === "/api/v1/ops/workspaces") {
      return fulfillJson(route, {
        items: [
          {
            id: WORKSPACE_ID,
            name: LONG_WS_NAME,
            slug: "tim-hukum-kepatuhan-regulasi-korporat",
            type: "ORGANIZATION",
            is_demo: false,
            description: "Workspace kepatuhan korporat.",
            owner_email: LONG_EMAIL,
            member_count: 4,
            document_count: 5,
            indexed_document_count: 4,
            chat_session_count: 9,
            created_at: "2026-11-01T08:00:00Z",
          },
        ],
        pagination: { page: 1, page_size: 50, total: 1 },
      });
    }

    if (pathname === "/api/v1/ops/usage-summary") {
      return fulfillJson(route, {
        total_users: 14,
        active_users: 12,
        total_workspaces: 16,
        organization_workspaces: 3,
        total_documents: 28,
        indexed_documents: 25,
        failed_documents: 3,
        total_chat_sessions: 42,
        total_assistant_messages: 95,
        answered_messages: 84,
        partial_messages: 3,
        abstained_messages: 8,
        ai_telemetry: {
          sample_size: 40,
          trace_count: 40,
          avg_retrieval_ms: 412,
          avg_rerank_ms: 520,
          avg_generation_ms: 1940,
          avg_verification_ms: 140,
          avg_total_latency_ms: 3012,
          p50_latency_ms: 2850,
          p95_latency_ms: 5400,
          total_input_tokens: 48200,
          total_output_tokens: 11400,
          total_tokens: 59600,
          total_estimated_cost_usd: 0,
          cost_note: "Menggunakan endpoint free tier AI Studio & Jina.",
          by_model: [],
        },
      });
    }

    if (pathname === "/api/v1/ops/audit-logs") {
      return fulfillJson(route, {
        items: [
          {
            id: "adm-audit-1",
            workspace_id: WORKSPACE_ID,
            workspace_name: LONG_WS_NAME,
            actor_user_id: USER_ID,
            actor_email: LONG_EMAIL,
            action: "DOCUMENT_UPLOADED",
            resource_type: "document",
            resource_id: DOC_1_ID,
            metadata: {},
            ip_address: "103.144.12.88",
            request_id: "req-1",
            created_at: "2026-12-05T10:00:00Z",
          },
        ],
        pagination: { page: 1, page_size: 40, total: 1 },
      });
    }

    if (pathname === "/api/v1/ops/config") {
      return fulfillJson(route, {
        app_env: "staging",
        app_version: "0.2.0",
        max_upload_size_mb: 25,
        max_pdf_pages: 300,
        rag_vector_top_k: 20,
        rag_fts_top_k: 20,
        rag_rrf_k: 60,
        rag_rrf_top_k: 12,
        rag_rerank_top_k: 5,
        reranker_min_score: 0.3,
        embedding_provider: "openai_compatible",
        embedding_model: "jina-embeddings-v3",
        embedding_dimension: 1024,
        reranker_provider: "jina",
        reranker_model: "jina-reranker-v2-base-multilingual",
        llm_provider: "openai_compatible",
        llm_model: "gemini-3.5-flash-lite",
        llm_pricing_configured: false,
        llm_input_cost_per_1m_usd: 0,
        llm_output_cost_per_1m_usd: 0,
      });
    }

    if (pathname === "/api/v1/ops/retrieval-traces") {
      return fulfillJson(route, {
        items: [
          {
            id: TRACE_1_ID,
            workspace_id: WORKSPACE_ID,
            workspace_name: LONG_WS_NAME,
            workspace_type: "ORGANIZATION",
            message_id: "msg-assistant-1",
            original_query:
              "Berapa batas waktu pelaporan kebocoran data pribadi menurut UU PDP Pasal 46 ayat (1)?",
            retrieval_mode: "HYBRID_RRF_RERANK",
            evidence_gate_passed: true,
            top_rerank_score: 0.9412,
            answer_status: "ANSWERED",
            citation_count: 1,
            supported_citations: 1,
            unsupported_citations: 0,
            timings_ms: { retrieval_ms: 410, rerank_ms: 520 },
            can_view_content: true,
            created_at: "2026-12-05T10:30:00Z",
          },
        ],
        pagination: { page: 1, page_size: 25, total: 1 },
      });
    }

    if (pathname === `/api/v1/ops/retrieval-traces/${TRACE_1_ID}`) {
      const candidate = {
        chunk_id: "chunk-chat-1",
        document_id: DOC_1_ID,
        document_title: LONG_FILENAME,
        page_start: 2,
        article_label: "Pasal 46 Ayat (1)",
        rank: 1,
        score: 0.9412,
        excerpt:
          "Pengendali Data Pribadi wajib menyampaikan pemberitahuan secara tertulis paling lambat 3 x 24 jam.",
      };
      return fulfillJson(route, {
        id: TRACE_1_ID,
        workspace_id: WORKSPACE_ID,
        workspace_name: LONG_WS_NAME,
        workspace_type: "ORGANIZATION",
        message_id: "msg-assistant-1",
        can_view_content: true,
        privacy_notice:
          "Teks asli hanya terlihat untuk workspace yang memang mengizinkan atau audit internal terotorisasi.",
        original_query:
          "Berapa batas waktu pelaporan kebocoran data pribadi menurut UU PDP Pasal 46 ayat (1)?",
        rewritten_query: "batas waktu pelaporan kegagalan pelindungan data",
        final_answer:
          "Pengendali Data Pribadi wajib melapor tertulis paling lambat 3 × 24 jam [c1].",
        retrieval_mode: "HYBRID_RRF_RERANK",
        vector_candidates: [candidate],
        fts_candidates: [candidate],
        rrf_candidates: [candidate],
        reranked_candidates: [candidate],
        selected_chunks: [
          {
            chunk_id: "chunk-chat-1",
            document_id: DOC_1_ID,
            document_title: LONG_FILENAME,
            page_start: 2,
            page_end: 2,
            article_label: "Pasal 46 Ayat (1)",
            rank: 1,
            score: 0.9412,
            content:
              "Pasal 46 ayat (1): Dalam hal terjadi kegagalan Pelindungan Data Pribadi, Pengendali Data Pribadi wajib menyampaikan pemberitahuan secara tertulis paling lambat 3 x 24 jam.",
          },
        ],
        evidence_sufficiency: {
          passed: true,
          top_rerank_score: 0.9412,
          min_score_threshold: 0.3,
          abstention_reason: null,
        },
        citation_verification: {
          answer_status: "ANSWERED",
          supported_count: 1,
          partial_count: 0,
          unsupported_count: 0,
          citations: [
            {
              id: "cit-ver-1",
              marker: "[c1]",
              document_id: DOC_1_ID,
              document_title: LONG_FILENAME,
              chunk_id: "chunk-chat-1",
              page_number: 2,
              verification_status: "SUPPORTED",
              verification_reason: null,
              claim_text: "Wajib lapor tertulis paling lambat 3 x 24 jam.",
              source_excerpt:
                "wajib menyampaikan pemberitahuan secara tertulis paling lambat 3 x 24 jam",
            },
          ],
        },
        timings_ms: { retrieval_ms: 410, rerank_ms: 520 },
        model_name: "gemini-3.5-flash-lite",
        token_usage: {},
        created_at: "2026-12-05T10:30:00Z",
      });
    }

    if (pathname === "/api/v1/ops/eval-runs") {
      return fulfillJson(route, {
        items: [
          {
            id: EVAL_RUN_1,
            triggered_by_user_id: USER_ID,
            dataset_version: "golden-v1.0",
            retrieval_mode: "HYBRID_RRF_RERANK",
            status: "COMPLETED",
            config_snapshot: {},
            summary_metrics: {
              recall_at_5: 1.0,
              mrr: 0.9483,
              precision_at_5: 0.3638,
              ndcg_at_5: 0.9646,
            },
            case_count: 40,
            started_at: "2026-12-04T10:00:00Z",
            finished_at: "2026-12-04T10:12:00Z",
          },
          {
            id: EVAL_RUN_2,
            triggered_by_user_id: USER_ID,
            dataset_version: "golden-v1.0",
            retrieval_mode: "HYBRID_RRF",
            status: "COMPLETED",
            config_snapshot: {},
            summary_metrics: {
              recall_at_5: 0.95,
              mrr: 0.87,
              precision_at_5: 0.33,
              ndcg_at_5: 0.9,
            },
            case_count: 40,
            started_at: "2026-12-03T10:00:00Z",
            finished_at: "2026-12-03T10:08:00Z",
          },
        ],
        pagination: { page: 1, page_size: 20, total: 2 },
      });
    }

    if (pathname === "/api/v1/ops/eval-runs/compare") {
      return fulfillJson(route, {
        base_run: {
          id: EVAL_RUN_2,
          triggered_by_user_id: USER_ID,
          dataset_version: "golden-v1.0",
          retrieval_mode: "HYBRID_RRF",
          status: "COMPLETED",
          config_snapshot: {},
          summary_metrics: {},
          case_count: 40,
          started_at: "2026-12-03T10:00:00Z",
          finished_at: "2026-12-03T10:08:00Z",
        },
        target_run: {
          id: EVAL_RUN_1,
          triggered_by_user_id: USER_ID,
          dataset_version: "golden-v1.0",
          retrieval_mode: "HYBRID_RRF_RERANK",
          status: "COMPLETED",
          config_snapshot: {},
          summary_metrics: {},
          case_count: 40,
          started_at: "2026-12-04T10:00:00Z",
          finished_at: "2026-12-04T10:12:00Z",
        },
        deltas: [
          {
            metric: "recall_at_5",
            label: "Recall@5",
            base_value: 0.95,
            target_value: 1.0,
            delta: 0.05,
          },
          {
            metric: "mrr",
            label: "MRR",
            base_value: 0.87,
            target_value: 0.9483,
            delta: 0.0783,
          },
        ],
        changed_cases: [],
      });
    }

    if (pathname.startsWith("/api/v1/ops/eval-runs/")) {
      return fulfillJson(route, {
        cases: [
          {
            id: "case-1",
            case_key: "CASE-01",
            category: "FACTUAL",
            query_text:
              "Berapa batas waktu pelaporan kegagalan pelindungan data pribadi secara tertulis kepada subjek data?",
            expected_behavior: "ANSWER",
            actual_behavior: "ANSWER",
            recall_at_5: 1.0,
            mrr: 1.0,
            context_precision: 0.4,
            context_recall: 1.0,
            answer_faithfulness: 1.0,
            citation_support_rate: 1.0,
            abstention_correct: null,
            latency_ms: 2100,
            estimated_cost_usd: 0,
            details: {},
            created_at: "2026-12-04T10:01:00Z",
          },
        ],
      });
    }

    return fulfillJson(route, { status: "ok", items: [] });
  });
}

async function assertResponsiveIntegrity(
  page: Page,
  routeLabel: string,
  viewportName: string
): Promise<void> {
  const report = await page.evaluate(() => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const docScrollW = document.documentElement.scrollWidth;

    const isInsideHorizScrollContainer = (el: Element): boolean => {
      let cur: Element | null = el.parentElement;
      while (cur && cur !== document.body && cur !== document.documentElement) {
        const st = window.getComputedStyle(cur);
        if (
          (st.overflowX === "auto" || st.overflowX === "scroll") &&
          cur.scrollWidth > cur.clientWidth + 2
        ) {
          return true;
        }
        cur = cur.parentElement;
      }
      return false;
    };

    const isVisible = (el: Element): boolean => {
      const st = window.getComputedStyle(el);
      if (
        st.display === "none" ||
        st.visibility === "hidden" ||
        st.opacity === "0"
      ) {
        return false;
      }
      const rect = el.getBoundingClientRect();
      return rect.width > 0.5 && rect.height > 0.5;
    };

    const outOfBoundsControls: string[] = [];
    const clippedTexts: string[] = [];
    const navOverlaps: string[] = [];

    document
      .querySelectorAll("button, a, input, select, textarea")
      .forEach((el) => {
        if (!isVisible(el)) return;
        if (el.closest(".sr-only") || el.classList.contains("sr-only")) return;
        if (isInsideHorizScrollContainer(el)) return;
        const rect = el.getBoundingClientRect();
        if (rect.left < -2 || rect.right > vw + 2) {
          outOfBoundsControls.push(
            `${el.tagName.toLowerCase()}("${(el.textContent || "").trim().slice(0, 32)}") left=${Math.round(rect.left)} right=${Math.round(rect.right)} vw=${vw}`
          );
        }
      });

    document
      .querySelectorAll("h1, h2, h3, p, li, label, button, a, span, dt, dd")
      .forEach((el) => {
        if (!isVisible(el)) return;
        if (
          el.classList.contains("sr-only") ||
          el.closest(".sr-only") ||
          el.closest("[data-allow-truncate='true']") ||
          el.getAttribute("data-allow-truncate") === "true" ||
          isInsideHorizScrollContainer(el)
        ) {
          return;
        }
        const st = window.getComputedStyle(el);
        const clipsX =
          st.overflowX === "hidden" ||
          st.overflowX === "clip" ||
          st.textOverflow === "ellipsis";
        if (clipsX && el.scrollWidth > el.clientWidth + 2) {
          const text = (el.textContent || "").trim();
          if (text.length > 0) {
            clippedTexts.push(
              `${el.tagName.toLowerCase()}("${text.slice(0, 36)}") scrollW=${el.scrollWidth} clientW=${el.clientWidth}`
            );
          }
        }
      });

    document.querySelectorAll("header, nav").forEach((container) => {
      if (!isVisible(container)) return;
      const items = Array.from(
        container.querySelectorAll("a, button")
      ).filter((el) => isVisible(el) && el.parentElement === container);
      for (let i = 0; i < items.length; i += 1) {
        for (let j = i + 1; j < items.length; j += 1) {
          const r1 = items[i].getBoundingClientRect();
          const r2 = items[j].getBoundingClientRect();
          const overlapX =
            Math.min(r1.right, r2.right) - Math.max(r1.left, r2.left);
          const overlapY =
            Math.min(r1.bottom, r2.bottom) - Math.max(r1.top, r2.top);
          if (overlapX > 2 && overlapY > 2) {
            navOverlaps.push(
              `"${(items[i].textContent || "").trim()}" overlaps "${(items[j].textContent || "").trim()}"`
            );
          }
        }
      }
    });

    return {
      vw,
      vh,
      docScrollW,
      outOfBoundsControls,
      clippedTexts,
      navOverlaps,
    };
  });

  expect(
    report.docScrollW,
    `Horizontal overflow on ${routeLabel} @ ${viewportName} (scrollWidth=${report.docScrollW}, vw=${report.vw})`
  ).toBeLessThanOrEqual(report.vw + 1);

  expect(
    report.outOfBoundsControls,
    `Out-of-bounds controls on ${routeLabel} @ ${viewportName}: ${report.outOfBoundsControls.join("; ")}`
  ).toEqual([]);

  expect(
    report.clippedTexts,
    `Clipped text on ${routeLabel} @ ${viewportName}: ${report.clippedTexts.join("; ")}`
  ).toEqual([]);

  expect(
    report.navOverlaps,
    `Overlapping nav items on ${routeLabel} @ ${viewportName}: ${report.navOverlaps.join("; ")}`
  ).toEqual([]);
}

async function maybeCaptureScreenshot(
  page: Page,
  filename: string,
  fullPage = true
): Promise<void> {
  const dir = process.env.RESPONSIVE_SCREENSHOT_DIR;
  if (!dir) return;
  fs.mkdirSync(dir, { recursive: true });
  await page.screenshot({
    path: path.join(dir, filename),
    fullPage,
  });
}

const ROUTES: Array<{
  slug: string;
  url: string;
  waitForText?: RegExp;
  waitForHeading?: RegExp;
  expectedFinalPath?: string;
}> = [
  { slug: "home", url: "/", waitForText: /Pahami Setiap Dokumen/i },
  { slug: "demo", url: "/demo", waitForText: /Coba Demo PasalAI/i },
  { slug: "login", url: "/login", waitForText: /Masuk ke PasalAI/i },
  { slug: "register", url: "/register", waitForText: /Buat Akun PasalAI/i },
  {
    slug: "forgot-password",
    url: "/forgot-password",
    waitForText: /Lupa Kata Sandi/i,
  },
  {
    slug: "reset-password",
    url: "/reset-password?token=demo-reset-token-123456",
    waitForText: /Buat Kata Sandi Baru/i,
  },
  {
    slug: "invitations-accept",
    url: "/invitations/accept?token=demo-invite-token-123456",
    waitForText: /Undangan Ruang Kerja/i,
  },
  { slug: "app", url: "/app", waitForText: /Total Dokumen/i },
  {
    slug: "app-documents",
    url: "/app/documents",
    waitForText: /Daftar Dokumen/i,
  },
  { slug: "app-chat", url: "/app/chat", waitForHeading: /Asisten AI/i },
  {
    slug: "app-workspace",
    url: "/app/workspace",
    waitForText: /Catatan Aktivitas/i,
  },
  {
    slug: "app-settings",
    url: "/app/settings",
    waitForText: /Pengaturan Akun/i,
  },
  {
    slug: "console-redirect",
    url: "/console",
    waitForText: /Total Dokumen/i,
    expectedFinalPath: "/app",
  },
  {
    slug: "ops",
    url: "/ops",
    waitForHeading: /Kesehatan Layanan/i,
  },
  {
    slug: "ops-admin",
    url: "/ops/admin",
    waitForHeading: /Administrasi Platform/i,
  },
  {
    slug: "ops-inspector",
    url: "/ops/inspector",
    waitForHeading: /Inspektur Pencarian/i,
  },
  {
    slug: "ops-evaluation",
    url: "/ops/evaluation",
    waitForHeading: /Evaluasi Kualitas AI/i,
  },
];

test.describe("PasalAI Full Responsive UI Audit (17 Routes x 12 Viewports)", () => {
  test.setTimeout(180_000);

  test("all 17 routes pass zero-overflow, zero-clipping, and zero-overlap across all 12 viewports", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await setupApiMocks(page);

    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });

      for (const route of ROUTES) {
        await page.goto(route.url, { waitUntil: "domcontentloaded" });
        if (route.waitForHeading) {
          await expect(
            page.getByRole("heading", { name: route.waitForHeading }).first()
          ).toBeVisible({ timeout: 15_000 });
        } else if (route.waitForText) {
          await expect(page.getByText(route.waitForText).first()).toBeVisible({
            timeout: 15_000,
          });
        }
        if (route.expectedFinalPath) {
          await expect(page).toHaveURL(new RegExp(`${route.expectedFinalPath}$`));
        }
        await page.waitForTimeout(180);

        await assertResponsiveIntegrity(page, route.slug, vp.name);

        if (route.slug === "ops-admin") {
          for (const tabLabel of [
            /^Pengguna \(/i,
            /^Ruang Kerja \(/i,
            /^Catatan Audit$/i,
            /^Pengaturan Sistem$/i,
            /^Penggunaan & Biaya AI$/i,
          ]) {
            await page.getByRole("button", { name: tabLabel }).click();
            await page.waitForTimeout(80);
            await assertResponsiveIntegrity(
              page,
              `${route.slug}:${String(tabLabel)}`,
              vp.name
            );
          }
        }

        if (
          REPRESENTATIVE_SHOT_VIEWPORTS.has(vp.name) &&
          route.slug !== "console-redirect"
        ) {
          await maybeCaptureScreenshot(
            page,
            `${vp.name}__${route.slug}.png`,
            true
          );
        }
      }
    }

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test("interactive demo SSE, chat PDF modal, and mobile drawers fit cleanly without clipping", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await setupApiMocks(page);

    // 1. Mobile drawers on /, /app, and /ops @ 320x568
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto("/");
    await page.getByRole("button", { name: "Buka menu navigasi" }).click();
    await expect(
      page.getByRole("navigation", { name: "Navigasi mobile" })
    ).toBeVisible();
    await page.waitForTimeout(300);
    await assertResponsiveIntegrity(page, "home-mobile-drawer", "mobile-320");
    await maybeCaptureScreenshot(page, "mobile-320__home-drawer.png", false);
    await page.getByRole("button", { name: "Tutup menu", exact: true }).click();

    await page.goto("/app");
    await expect(page.getByText(/Total Dokumen/i)).toBeVisible();
    await page.getByRole("button", { name: "Buka menu navigasi" }).click();
    await expect(
      page.getByRole("navigation", { name: "Navigasi aplikasi" }).last()
    ).toBeVisible();
    await page.waitForTimeout(300);
    await assertResponsiveIntegrity(page, "app-mobile-drawer", "mobile-320");
    await maybeCaptureScreenshot(page, "mobile-320__app-drawer.png", false);

    // 2. Demo SSE streaming + PDF Viewer modal across mobile-320, tablet-768, desktop-1440
    for (const vp of [
      { name: "mobile-320", width: 320, height: 568 },
      { name: "tablet-768", width: 768, height: 1024 },
      { name: "desktop-1440", width: 1440, height: 900 },
    ]) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto("/demo");
      await page
        .getByRole("button", { name: /Apa kewajiban utama Pengendali Data/i })
        .click();
      await expect(page.getByText("Batas Waktu:").first()).toBeVisible({
        timeout: 15_000,
      });
      await assertResponsiveIntegrity(page, "demo-streamed-answer", vp.name);

      await page.getByRole("button", { name: /Sumber 1 — Halaman 2/i }).click();
      const dialog = page.getByRole("dialog");
      await expect(dialog).toBeVisible();
      await expect(dialog.getByText("Hal. 2 / 2")).toBeVisible({
        timeout: 15_000,
      });
      const dialogBox = await dialog.locator("> div").first().boundingBox();
      expect(dialogBox?.height ?? 0).toBeLessThanOrEqual(vp.height);
      await assertResponsiveIntegrity(page, "demo-pdf-modal", vp.name);
      await maybeCaptureScreenshot(page, `${vp.name}__demo-pdf-modal.png`, false);
      await page.getByRole("button", { name: "Tutup dialog" }).click();
    }

    // 3. Workspace Chat side-by-side PDF viewer @ desktop-1440 + modal @ mobile-320
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/app/chat");
    await expect(page.getByText("Ringkasan Ketentuan Pelaporan:")).toBeVisible();
    await page.getByRole("button", { name: /Sumber 1 — Halaman 2/i }).click();
    await expect(page.getByText("Halaman PDF Sumber")).toBeVisible();
    await expect(page.getByText("Hal. 2 / 2")).toBeVisible({ timeout: 15_000 });
    await assertResponsiveIntegrity(page, "app-chat-split-pdf", "desktop-1440");
    await maybeCaptureScreenshot(page, "desktop-1440__app-chat-pdf.png", true);

    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto("/app/chat");
    await expect(page.getByText("Ringkasan Ketentuan Pelaporan:")).toBeVisible();
    await assertResponsiveIntegrity(page, "app-chat-long-code-url", "mobile-320");
    await maybeCaptureScreenshot(page, "mobile-320__app-chat-filled.png", true);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
