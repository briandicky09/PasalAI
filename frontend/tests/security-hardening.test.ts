import { describe, expect, it } from "vitest";

import nextConfig, {
  buildContentSecurityPolicy,
  buildSecurityHeaders,
} from "../next.config";
import { getSafeHttpUrl, getSafeNextPath } from "@/lib/utils/safe-url";

describe("Phase 7 Frontend Security Hardening", () => {
  it("menolak path open redirect berbahaya dan menormalkan nextPath yang valid", () => {
    expect(getSafeNextPath("/app/dokumen")).toBe("/app/dokumen");
    expect(getSafeNextPath("https://evil.example/phish")).toBe("/app");
    expect(getSafeNextPath("//evil.example/phish")).toBe("/app");
    expect(getSafeNextPath("/\\evil.example")).toBe("/app");
    expect(getSafeNextPath("javascript:alert(1)")).toBe("/app");
    expect(getSafeNextPath("/app\r\nSet-Cookie: a=b")).toBe("/app");
    expect(getSafeNextPath("")).toBe("/app");
  });

  it("hanya menerima protokol http(s) untuk URL dokumen eksternal / presigned URL", () => {
    expect(
      getSafeHttpUrl("https://minio.local/pasalai/doc.pdf?X-Amz-Signature=abc")
    ).toBe("https://minio.local/pasalai/doc.pdf?X-Amz-Signature=abc");
    expect(getSafeHttpUrl("http://localhost:9000/pasalai/doc.pdf")).toBe(
      "http://localhost:9000/pasalai/doc.pdf"
    );
    expect(getSafeHttpUrl("javascript:alert(document.cookie)")).toBeNull();
    expect(getSafeHttpUrl("data:text/html,<script>alert(1)</script>")).toBeNull();
    expect(getSafeHttpUrl("vbscript:msgbox(1)")).toBeNull();
    expect(getSafeHttpUrl("//evil.example/doc.pdf")).toBeNull();
    expect(getSafeHttpUrl("/relative-path.pdf")).toBeNull();
  });

  it("mengaktifkan header keamanan HTTP wajib serta no-store pada rute privat", async () => {
    expect(nextConfig.poweredByHeader).toBe(false);

    const securityHeaders = buildSecurityHeaders();
    const byKey = new Map(securityHeaders.map((h) => [h.key, h.value]));

    expect(byKey.get("X-Content-Type-Options")).toBe("nosniff");
    expect(byKey.get("X-Frame-Options")).toBe("DENY");
    expect(byKey.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(byKey.get("Permissions-Policy")).toContain("camera=()");
    expect(byKey.get("Content-Security-Policy")).toContain("frame-ancestors 'none'");
    expect(byKey.get("Content-Security-Policy")).toContain("object-src 'none'");

    const headerRules = await nextConfig.headers?.();
    const sources = new Set(headerRules?.map((rule) => rule.source));
    expect(sources.has("/:path*")).toBe(true);
    expect(sources.has("/app/:path*")).toBe(true);
    expect(sources.has("/ops/:path*")).toBe(true);
  });

  it("menghapus localhost/127.0.0.1 dari CSP production sambil mempertahankan worker PDF", () => {
    const prodCsp = buildContentSecurityPolicy("production");
    expect(prodCsp).not.toContain("localhost");
    expect(prodCsp).not.toContain("127.0.0.1");
    expect(prodCsp).toContain("worker-src 'self' blob:");
    expect(prodCsp).toContain("frame-ancestors 'none'");

    const devCsp = buildContentSecurityPolicy("development");
    expect(devCsp).toContain("http://localhost:8000");
  });
});
