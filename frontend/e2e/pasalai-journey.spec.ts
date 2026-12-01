import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect, test } from "@playwright/test";

function escapePdfText(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function buildTwoPageTestPdf(): Buffer {
  const page1Text =
    "Pasal 1 Ketentuan Umum Pelindungan Data Pribadi dan Tata Kelola Arsip Organisasi.";
  const page2Text =
    "Pasal 2 Pelaporan insiden wajib dilakukan dalam waktu 3 x 24 jam dan arsip disimpan minimal 5 tahun.";

  const stream1 = `BT /F1 12 Tf 72 720 Td (${escapePdfText(page1Text)}) Tj ET`;
  const stream2 = `BT /F1 12 Tf 72 720 Td (${escapePdfText(page2Text)}) Tj ET`;

  const objects = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 5 0 R /Resources << /Font << /F1 7 0 R >> >> >>\nendobj\n",
    "4 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 6 0 R /Resources << /Font << /F1 7 0 R >> >> >>\nendobj\n",
    `5 0 obj\n<< /Length ${Buffer.byteLength(stream1, "ascii")} >>\nstream\n${stream1}\nendstream\nendobj\n`,
    `6 0 obj\n<< /Length ${Buffer.byteLength(stream2, "ascii")} >>\nstream\n${stream2}\nendstream\nendobj\n`,
    "7 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
  ];

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, "ascii"));
    pdf += obj;
  }
  const xrefStart = Buffer.byteLength(pdf, "ascii");
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  return Buffer.from(pdf, "ascii");
}

test.describe("PasalAI Primary User & Ops E2E Journey", () => {
  test("register -> upload PDF -> wait INDEXED -> chat & citation -> PDF page 2 -> unauthorized /ops blocked -> SUPER_ADMIN /ops allowed", async ({
    page,
  }) => {
    const uniqueSuffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const userEmail = `e2e-user-${uniqueSuffix}@example.com`;
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "pasalai-pdf-"));
    const pdfPath = path.join(tempDir, "peraturan-uji-pasalai.pdf");
    fs.writeFileSync(pdfPath, buildTwoPageTestPdf());

    try {
      // 1. Register user baru -> masuk workspace pribadi /app
      await page.goto("/register");
      await page.fill("#reg-name", "Pengguna E2E");
      await page.fill("#reg-email", userEmail);
      await page.fill("#reg-password", "Password123");
      await page.getByRole("button", { name: "Daftar Sekarang" }).click();
      await page.waitForURL("**/app");
      await expect(page.getByRole("link", { name: "Dokumen Saya" }).first()).toBeVisible();

      // 2. Unggah PDF kecil 2 halaman & tunggu hingga INDEXED ("Siap Digunakan")
      await page.goto("/app/documents");
      await page.setInputFiles('input[type="file"]', pdfPath);
      await page.fill("#upload-title", "Regulasi Uji E2E Pasal 2");
      await page.getByRole("button", { name: "Unggah Dokumen" }).click();

      await expect(page.getByText("Regulasi Uji E2E Pasal 2").first()).toBeVisible();
      await expect(page.getByText("Siap Digunakan").first()).toBeVisible({
        timeout: 25_000,
      });

      // 3. Buka Asisten AI, ajukan pertanyaan, verifikasi jawaban & sitasi
      await page.goto("/app/chat");
      const questionBox = page.getByPlaceholder(
        /Tanya apa saja tentang isi dokumen/i
      );
      await questionBox.fill("Berapa lama batas waktu pelaporan insiden pada Pasal 2?");
      await page.getByRole("button", { name: "Kirim" }).click();

      await expect(
        page.getByText(/3 x 24 jam.*5 tahun/i).first()
      ).toBeVisible({ timeout: 25_000 });

      // 4. Klik sitasi [c1] -> navigasi PDF Viewer ke Halaman 2
      const citationCardBtn = page
        .getByRole("button")
        .filter({ hasText: "Regulasi Uji E2E Pasal 2" })
        .first();
      await citationCardBtn.click();

      await expect(page.getByText("Halaman PDF Sumber")).toBeVisible();
      await expect(page.getByText("Hal. 2 / 2")).toBeVisible({
        timeout: 20_000,
      });

      // 5. Pengguna biasa ditolak di /ops
      await page.goto("/ops");
      await expect(
        page.getByText("Akses Khusus Tim Operasional")
      ).toBeVisible();

      // 6. Keluar & masuk sebagai SUPER_ADMIN -> /ops & /ops/inspector terbuka
      await page.goto("/app");
      await page.getByRole("button", { name: "Keluar" }).first().click();
      await page.waitForURL("**/login**");

      await page.locator('input[type="email"]').fill("e2e-admin@example.com");
      await page.locator('input[type="password"]').fill("AdminPass123!");
      await page.getByRole("button", { name: "Masuk" }).click();
      await page.waitForURL("**/app");

      await page.goto("/ops");
      await expect(page.getByText("Pusat Operasional")).toBeVisible();
      await page.goto("/ops/inspector");
      await expect(
        page.getByText(/Inspektur Pencarian/i).first()
      ).toBeVisible();
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });
});
