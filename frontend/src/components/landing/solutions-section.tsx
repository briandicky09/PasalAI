import * as React from "react";
import Link from "next/link";
import { Building2, CheckCircle2, FileText, UserCheck } from "lucide-react";

import { SectionReveal } from "@/components/ui/section-reveal";

export function SolutionsSection(): React.JSX.Element {
  return (
    <section id="kegunaan" className="bg-white pb-20 pt-4 sm:pb-28">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-8">
        <SectionReveal className="mx-auto max-w-2xl text-center">
          <h2 className="font-serif text-3xl font-normal tracking-tight text-brand-ink sm:text-5xl">
            Satu Tempat untuk Semua Dokumen Penting
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-brand-muted sm:text-base">
            Satu akun bisa dipakai untuk ruang kerja pribadi maupun bergabung di
            beberapa ruang kerja tim. Data tiap ruang kerja selalu terpisah aman.
          </p>
        </SectionReveal>

        <div className="mt-12 grid gap-4 lg:grid-cols-2">
          {/* Left Card: Organizations */}
          <div
            className="flex flex-col justify-between overflow-hidden rounded-[8px] pt-8 text-white sm:pt-10"
            style={{
              backgroundColor: "#142747",
              backgroundImage:
                "radial-gradient(circle at 80% 18%, rgba(37, 99, 235, 0.25), transparent 52%), linear-gradient(160deg, #172B4D 0%, #0F1E38 100%)",
            }}
          >
            <div className="px-6 sm:px-10">
              <div className="inline-flex items-center gap-2 text-xs font-medium uppercase tracking-[0.12em] text-blue-300">
                <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                Ruang Kerja Organisasi
              </div>
              <h3 className="mt-3 font-serif text-2xl font-normal text-white sm:text-3xl">
                Untuk Tim &amp; Organisasi
              </h3>
              <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-300">
                Kumpulkan aturan kerja, SOP, dan kontrak di satu tempat. Pemilik
                dan Admin dapat mengatur siapa saja yang bisa mengunggah atau
                menghapus file.
              </p>
              <Link
                href="/register"
                className="mt-6 inline-flex h-10 items-center justify-center rounded-[5px] border border-white/30 bg-white/[0.06] px-4 text-xs font-semibold text-white transition-colors hover:bg-white/15"
              >
                Buat Ruang Kerja
              </Link>
            </div>

            <div className="mt-10 pl-6 sm:pl-10">
              <div className="rounded-tl-[8px] border-l border-t border-white/15 bg-white p-5 text-brand-ink sm:p-6">
                <div className="flex items-center justify-between gap-2 border-b border-brand-border pb-3">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-brand-muted">
                      Tim Kepatuhan · Akses Diatur
                    </p>
                    <p className="mt-0.5 font-serif text-lg text-brand-ink">
                      Dokumen Saya (Organisasi)
                    </p>
                  </div>
                  <span className="shrink-0 rounded-[4px] bg-brand-blueSoft px-2 py-1 text-[11px] font-semibold text-brand-blue">
                    Data Terpisah
                  </span>
                </div>
                <div className="mt-4 space-y-2.5">
                  {[
                    {
                      name: "Aturan Tata Kelola TI Perusahaan.pdf",
                      meta: "84 halaman · Diunggah oleh Pemilik",
                      status: "Siap Digunakan",
                    },
                    {
                      name: "SOP Penanganan Laporan Gangguan v3.1.pdf",
                      meta: "32 halaman · Diunggah oleh Anggota",
                      status: "Siap Digunakan",
                    },
                    {
                      name: "Panduan Kerja Sama Vendor 2025.pdf",
                      meta: "18 halaman · Hapus: Pemilik & Admin",
                      status: "Siap Digunakan",
                    },
                  ].map((doc) => (
                    <div
                      key={doc.name}
                      className="flex items-center justify-between gap-3 rounded-[5px] border border-brand-border bg-brand-surface/70 px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-brand-ink">
                          {doc.name}
                        </p>
                        <p className="text-[11px] text-brand-muted">{doc.meta}</p>
                      </div>
                      <span className="shrink-0 rounded-[4px] bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                        {doc.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Right Card: Individuals */}
          <div
            className="flex flex-col justify-between overflow-hidden rounded-[8px] pt-8 text-white sm:pt-10"
            style={{
              backgroundColor: "#132238",
              backgroundImage:
                "radial-gradient(circle at 20% 20%, rgba(100, 116, 139, 0.24), transparent 52%), linear-gradient(160deg, #1A2D49 0%, #0D192E 100%)",
            }}
          >
            <div className="px-6 sm:px-10">
              <div className="inline-flex items-center gap-2 text-xs font-medium uppercase tracking-[0.12em] text-blue-300">
                <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Ruang Kerja Pribadi
              </div>
              <h3 className="mt-3 font-serif text-2xl font-normal text-white sm:text-3xl">
                Untuk Penggunaan Pribadi
              </h3>
              <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-300">
                Begitu mendaftar, kamu langsung mendapat ruang kerja pribadi.
                Unggah peraturan atau PDF apa saja, ajukan pertanyaan, dan buka
                halaman sumbernya dalam satu klik.
              </p>
              <Link
                href="/register"
                className="mt-6 inline-flex h-10 items-center justify-center rounded-[5px] border border-white/30 bg-white/[0.06] px-4 text-xs font-semibold text-white transition-colors hover:bg-white/15"
              >
                Mulai Sekarang
              </Link>
            </div>

            <div className="mt-10 pl-6 sm:pl-10">
              <div className="rounded-tl-[8px] border-l border-t border-white/15 bg-white p-5 text-brand-ink sm:p-6">
                <div className="flex items-center justify-between gap-2 border-b border-brand-border pb-3">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-brand-muted">
                      Asisten AI Pribadi
                    </p>
                    <p className="mt-0.5 font-serif text-lg text-brand-ink">
                      Jawaban Lengkap dengan Kutipan Sumber
                    </p>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-[4px] bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-800">
                    <CheckCircle2 className="h-3 w-3" />
                    Didukung Dokumen
                  </span>
                </div>
                <div className="mt-4 space-y-3">
                  <div className="rounded-[5px] border border-brand-border bg-brand-surface/70 p-3.5 text-xs leading-relaxed text-brand-ink">
                    Perusahaan wajib memberitahukan kebocoran data pribadi paling
                    lambat 3×24 jam kepada pemilik data dan pihak pengawas{" "}
                    <span className="rounded bg-brand-blueSoft px-1 py-0.5 font-semibold text-brand-blue">
                      [c1]
                    </span>
                    .
                  </div>
                  <div className="flex items-center justify-between rounded-[5px] border border-blue-200 bg-brand-blueSoft/50 px-3.5 py-2.5 text-xs">
                    <span className="flex items-center gap-2 font-medium text-brand-navy">
                      <FileText className="h-3.5 w-3.5 text-brand-blue" />
                      UU Pelindungan Data Pribadi · Pasal 46
                    </span>
                    <span className="font-semibold text-brand-blue">Hal. 24</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
