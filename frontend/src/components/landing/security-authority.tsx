"use client";

import * as React from "react";
import Link from "next/link";
import {
  ChevronDown,
  Database,
  FileKey2,
  KeyRound,
  Lock,
  ScrollText,
  ShieldCheck,
} from "lucide-react";

import { SectionReveal } from "@/components/ui/section-reveal";
import { cn } from "@/lib/utils/cn";

const SECURITY_CONTROLS = [
  {
    id: "workspace-isolation",
    icon: Database,
    label: "Isolasi Data per Workspace",
    detail:
      "Setiap dokumen, chunk embedding, dan riwayat percakapan diikat ke workspace_id sejak lapisan query database.",
  },
  {
    id: "rbac",
    icon: ShieldCheck,
    label: "Kontrol Akses Berbasis Peran (RBAC)",
    detail:
      "Member dapat mengunggah dan menganalisis dokumen, sementara penghapusan dokumen dan pengelolaan tim dibatasi hanya untuk Owner dan Admin.",
  },
  {
    id: "session-csrf",
    icon: KeyRound,
    label: "Sesi Cookie HttpOnly + Proteksi CSRF",
    detail:
      "Autentikasi berjalan melalui cookie HttpOnly SameSite=Lax dengan token CSRF in-memory tanpa menyimpan kredensial di localStorage.",
  },
  {
    id: "signed-url",
    icon: FileKey2,
    label: "Tautan PDF Bertanda Tangan Sesaat (120 Detik)",
    detail:
      "Berkas PDF disimpan privat di object storage dan diakses browser melalui presigned URL berumur singkat.",
  },
  {
    id: "audit-trail",
    icon: ScrollText,
    label: "Jejak Audit Operasional",
    detail:
      "Unggahan, penghapusan, undangan anggota, serta perubahan peran terekam dalam log audit untuk tinjauan Owner dan Admin.",
  },
  {
    id: "demo-isolation",
    icon: Lock,
    label: "Demo Publik Terisolasi Penuh",
    detail:
      "Endpoint /api/v1/demo/* hanya mengakses korpus dokumen demo publik serta dibatasi rate limit tanpa akses ke data privat.",
  },
];

export function SecurityAuthority(): React.JSX.Element {
  const [expandedId, setExpandedId] = React.useState<string | null>(
    "workspace-isolation"
  );

  return (
    <section
      id="keamanan"
      className="border-t border-white/10 py-20 text-white sm:py-28"
      style={{
        backgroundColor: "#13233F",
        backgroundImage:
          "radial-gradient(rgba(255,255,255,0.04) 1px, transparent 0)",
        backgroundSize: "18px 18px",
      }}
    >
      <div className="mx-auto max-w-[1440px] px-4 sm:px-8">
        <SectionReveal className="grid gap-12 lg:grid-cols-12">
          {/* Left Column: Editorial Heading + Description + Ghost Button */}
          <div className="lg:col-span-5">
            <h2 className="font-sans text-2xl font-medium tracking-tight text-white sm:text-3xl">
              Keamanan &amp; Kontrol Tata Kelola Tingkat Organisasi
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-slate-300 sm:text-base">
              Dirancang agar regulasi internal, kontrak, dan SOP sensitif tetap
              berada dalam batas workspace masing-masing—baik pada penggunaan
              individu maupun organisasi multi-divisi.
            </p>
            <div className="mt-7">
              <Link
                href="/register"
                className="inline-flex h-10 items-center justify-center rounded-[5px] border border-white/25 px-4 text-xs font-semibold text-white transition-colors hover:bg-white/10"
              >
                Buat Workspace Aman
              </Link>
            </div>
          </div>

          {/* Right Column: Stacked Full-Width Hairline Control Rows */}
          <div className="lg:col-span-7">
            <div className="divide-y divide-white/15 border-y border-white/15">
              {SECURITY_CONTROLS.map((item) => {
                const Icon = item.icon;
                const isOpen = expandedId === item.id;
                return (
                  <div key={item.id} className="py-4">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedId((prev) =>
                          prev === item.id ? null : item.id
                        )
                      }
                      aria-expanded={isOpen}
                      className="flex w-full items-center justify-between gap-4 text-left"
                    >
                      <span className="flex items-center gap-3.5">
                        <Icon
                          className="h-4 w-4 shrink-0 text-slate-300"
                          aria-hidden="true"
                        />
                        <span className="text-sm font-semibold text-white sm:text-base">
                          {item.label}
                        </span>
                      </span>
                      <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-slate-300 hover:text-white">
                        Detail
                        <ChevronDown
                          className={cn(
                            "h-3.5 w-3.5 transition-transform duration-150",
                            isOpen && "rotate-180"
                          )}
                        />
                      </span>
                    </button>

                    {isOpen && (
                      <p className="mt-2.5 pl-7.5 text-xs leading-relaxed text-slate-300 sm:pl-8 sm:text-sm">
                        {item.detail}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </SectionReveal>
      </div>
    </section>
  );
}
