import * as React from "react";
import Link from "next/link";
import {
  FileText,
  FolderOpen,
  Layers,
  MessageSquareText,
} from "lucide-react";

import { PasalAiMark } from "@/components/brand/pasalai-logo";
import { SectionReveal } from "@/components/ui/section-reveal";

function MinimalDarkRail({ activeIdx }: { activeIdx: number }): React.JSX.Element {
  const icons = [MessageSquareText, FolderOpen, Layers];
  return (
    <div
      aria-hidden="true"
      className="hidden w-11 shrink-0 flex-col items-center justify-between bg-[#0B1426] py-4 sm:flex"
    >
      <div className="flex flex-col items-center gap-4">
        <PasalAiMark variant="dark" size={20} />
        <div className="flex flex-col items-center gap-2">
          {icons.map((Icon, idx) => (
            <span
              key={idx}
              className={`flex h-7 w-7 items-center justify-center rounded-[5px] ${
                idx === activeIdx
                  ? "bg-white/15 text-white"
                  : "text-slate-400"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
            </span>
          ))}
        </div>
      </div>
      <span className="h-1.5 w-1.5 rounded-full bg-[#2F5D46]" />
    </div>
  );
}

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

        <div className="mt-12 grid gap-6 lg:grid-cols-2">
          {/* Left Card: Organizations */}
          <div
            className="flex min-w-0 flex-col justify-between overflow-hidden rounded-[12px] px-4 pt-6 text-white sm:px-9 sm:pt-10"
            style={{
              backgroundColor: "#0F1B2D",
              backgroundImage:
                "linear-gradient(180deg, rgba(11,20,38,0.72) 0%, rgba(11,20,38,0.28) 55%, rgba(11,20,38,0.12) 100%), url('/images/textures/canvas-slate-arch.png')",
              backgroundSize: "cover",
              backgroundPosition: "center",
            }}
          >
            <div>
              <h3 className="font-serif text-3xl font-normal tracking-tight text-white sm:text-[34px]">
                Untuk Tim &amp; Organisasi
              </h3>
              <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-200/90">
                Kumpulkan peraturan, SOP, dan kontrak tim di satu tempat. Pemilik
                dan Admin bisa mengatur siapa yang boleh mengunggah atau
                menghapus dokumen.
              </p>
              <Link
                href="/register"
                className="mt-6 inline-flex h-10 items-center justify-center rounded-[5px] bg-white/15 px-4 text-xs font-medium text-white transition-colors hover:bg-white/25"
              >
                Buat Ruang Kerja
              </Link>
            </div>

            <div className="mt-8 flex min-w-0 overflow-hidden rounded-t-[10px] bg-white text-brand-ink shadow-[0_20px_50px_-15px_rgba(7,15,30,0.5)] sm:bg-[#0B1426]">
              <MinimalDarkRail activeIdx={2} />

              <div className="min-w-0 flex-1 bg-white p-4 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-brand-border pb-4">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <PasalAiMark variant="dark" container="rounded" size={24} />
                    <p className="min-w-0 break-words font-serif text-lg leading-snug tracking-tight text-brand-ink sm:text-xl">
                      Ruang Kerja Tim Kepatuhan
                    </p>
                  </div>
                  <span className="shrink-0 rounded-[4px] border border-brand-border bg-[#F8FAFC] px-2.5 py-1 text-xs font-medium text-brand-ink">
                    Data Terpisah
                  </span>
                </div>

                <div className="mt-4 space-y-2.5">
                  {[
                    {
                      name: "Aturan_Arsip_Internal.pdf",
                      access: "Bisa ditanyakan semua anggota",
                      status: "Siap Digunakan",
                    },
                    {
                      name: "Buku_Panduan_SOP.pdf",
                      access: "Bisa ditanyakan semua anggota",
                      status: "Siap Digunakan",
                    },
                    {
                      name: "Panduan_Hak_Akses.pdf",
                      access: "Hapus dokumen: Pemilik & Admin",
                      status: "Siap Digunakan",
                    },
                  ].map((doc) => (
                    <div
                      key={doc.name}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-brand-border bg-[#F8FAFC] px-3.5 py-2.5"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="break-words [overflow-wrap:anywhere] text-sm font-semibold leading-snug text-brand-ink">
                          {doc.name}
                        </p>
                        <p className="mt-0.5 break-words text-xs text-brand-muted">
                          {doc.access}
                        </p>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-[4px] border border-brand-border bg-white px-2.5 py-1 text-xs font-medium text-brand-ink">
                        <span className="h-1.5 w-1.5 rounded-full bg-[#2F5D46]" />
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
            className="flex min-w-0 flex-col justify-between overflow-hidden rounded-[12px] px-4 pt-6 text-white sm:px-9 sm:pt-10"
            style={{
              backgroundColor: "#161B22",
              backgroundImage:
                "linear-gradient(180deg, rgba(20,23,28,0.74) 0%, rgba(20,23,28,0.32) 55%, rgba(20,23,28,0.14) 100%), url('/images/textures/canvas-stone-charcoal.png')",
              backgroundSize: "cover",
              backgroundPosition: "center",
            }}
          >
            <div>
              <h3 className="font-serif text-3xl font-normal tracking-tight text-white sm:text-[34px]">
                Untuk Penggunaan Pribadi
              </h3>
              <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-200/90">
                Begitu mendaftar, kamu langsung punya ruang kerja pribadi.
                Unggah PDF apa saja, ajukan pertanyaan, lalu cek halaman
                sumbernya dalam satu klik.
              </p>
              <Link
                href="/register"
                className="mt-6 inline-flex h-10 items-center justify-center rounded-[5px] bg-white/15 px-4 text-xs font-medium text-white transition-colors hover:bg-white/25"
              >
                Mulai Sekarang
              </Link>
            </div>

            <div className="mt-8 flex min-w-0 overflow-hidden rounded-t-[10px] bg-white text-brand-ink shadow-[0_20px_50px_-15px_rgba(7,15,30,0.5)] sm:bg-[#0B1426]">
              <MinimalDarkRail activeIdx={0} />

              <div className="min-w-0 flex-1 bg-white p-4 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-brand-border pb-4">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <PasalAiMark variant="dark" container="rounded" size={24} />
                    <p className="min-w-0 break-words font-serif text-lg leading-snug tracking-tight text-brand-ink sm:text-xl">
                      Ruang Kerja Pribadi
                    </p>
                  </div>
                  <span className="shrink-0 rounded-[4px] border border-brand-border bg-[#F8FAFC] px-2.5 py-1 text-xs font-medium text-brand-ink">
                    Langsung Siap
                  </span>
                </div>

                <div className="mt-4 space-y-2.5">
                  {[
                    {
                      name: "UU_Pelindungan_Data_Pribadi.pdf",
                      status: "Siap Digunakan",
                      dot: "bg-[#2F5D46]",
                    },
                    {
                      name: "Panduan_Hak_Akses.pdf",
                      status: "Sebagian Scan",
                      dot: "bg-[#8A6D3B]",
                    },
                  ].map((file) => (
                    <div
                      key={file.name}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-brand-border px-3.5 py-2.5"
                    >
                      <span className="flex min-w-0 flex-1 items-start gap-2 text-xs font-medium text-brand-ink sm:items-center sm:text-sm">
                        <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-muted sm:mt-0" />
                        <span className="min-w-0 break-words [overflow-wrap:anywhere] leading-snug">{file.name}</span>
                      </span>
                      <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-medium text-brand-ink">
                        <span className={`h-1.5 w-1.5 rounded-full ${file.dot}`} />
                        {file.status}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="mt-4 rounded-[8px] border border-brand-border bg-[#F8FAFC] p-4">
                  <p className="text-xs font-semibold text-brand-navy">
                    &ldquo;Berapa batas waktu lapor kebocoran data pribadi?&rdquo;
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed text-brand-ink sm:text-sm">
                    Paling lambat 3×24 jam kepada pemilik data dan pengawas.
                  </p>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-brand-border pt-2.5 text-xs text-brand-muted">
                    <span className="min-w-0 break-words [overflow-wrap:anywhere]">
                      UU_Pelindungan_Data_Pribadi.pdf · Pasal 46
                    </span>
                    <span className="shrink-0 font-semibold text-brand-ink">
                      Hal. 24
                    </span>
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
