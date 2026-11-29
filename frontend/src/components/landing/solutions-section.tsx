import * as React from "react";
import Link from "next/link";
import {
  Clock,
  FileText,
  FolderOpen,
  Layers,
  MessageSquareText,
  MoreHorizontal,
  Plus,
  ShieldCheck,
} from "lucide-react";

import { SectionReveal } from "@/components/ui/section-reveal";

function MiniRail({ activeIdx }: { activeIdx: number }): React.JSX.Element {
  const icons = [Plus, MessageSquareText, FolderOpen, MoreHorizontal, Layers, Clock];
  return (
    <div
      aria-hidden="true"
      className="flex w-10 shrink-0 flex-col items-center justify-between bg-[#0B1426] py-3.5 text-slate-400 sm:w-11"
    >
      <div className="flex flex-col items-center gap-3">
        <span className="flex h-6 w-6 items-center justify-center rounded-[4px] bg-white font-serif text-xs font-semibold text-[#0B1426]">
          P
        </span>
        <div className="mt-1 flex flex-col items-center gap-2.5">
          {icons.map((Icon, idx) => (
            <span
              key={idx}
              className={`flex h-6 w-6 items-center justify-center rounded-[4px] ${
                idx === activeIdx ? "bg-white/15 text-white" : "text-slate-400"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
            </span>
          ))}
        </div>
      </div>
      <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-white/15 text-[8px] font-semibold text-white">
        ID
      </span>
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

        <div className="mt-12 grid gap-5 lg:grid-cols-2">
          {/* Left Card: Organizations */}
          <div
            className="flex flex-col justify-between overflow-hidden rounded-[12px] pt-8 text-white sm:pt-10"
            style={{
              backgroundColor: "#0F1B2D",
              backgroundImage:
                "linear-gradient(180deg, rgba(11,20,38,0.72) 0%, rgba(11,20,38,0.28) 55%, rgba(11,20,38,0.12) 100%), url('/images/textures/canvas-slate-arch.png')",
              backgroundSize: "cover",
              backgroundPosition: "center",
            }}
          >
            <div className="px-6 sm:px-9">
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
                className="mt-6 inline-flex h-10 items-center justify-center rounded-[5px] border border-white/35 bg-white/[0.06] px-4 text-xs font-medium text-white transition-colors hover:bg-white/15"
              >
                Buat Ruang Kerja
              </Link>
            </div>

            <div className="mt-9 pl-5 sm:pl-9">
              <div className="flex min-w-0 overflow-hidden rounded-tl-[10px] border-l border-t border-white/25 bg-white shadow-2xl">
                <MiniRail activeIdx={1} />

                <div className="min-w-0 flex-1 bg-white text-brand-ink">
                  <div className="border-b border-brand-border bg-gradient-to-b from-[#EDF2F7] to-[#F7F9FC] px-4 pb-3 pt-4">
                    <p className="text-[10px] font-medium text-brand-muted">
                      Ruang Kerja · Tim Kepatuhan
                    </p>
                    <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[5px] bg-brand-navy font-serif text-xs font-semibold text-white">
                          P
                        </span>
                        <p className="truncate font-serif text-lg tracking-tight text-brand-ink sm:text-xl">
                          Kepatuhan &amp; SOP — Nusantara
                        </p>
                      </div>
                      <span className="shrink-0 rounded-[4px] border border-brand-border bg-white px-2 py-0.5 text-[10px] font-medium text-brand-ink">
                        Data Terpisah
                      </span>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[10px] font-medium">
                      {["Beranda", "Dokumen", "Asisten", "Kutipan", "Riwayat"].map(
                        (tab, idx) => (
                          <span
                            key={tab}
                            className={
                              idx === 0
                                ? "rounded-[4px] border border-brand-border bg-white px-2.5 py-1 font-semibold text-brand-ink shadow-sm"
                                : "px-2 py-1 text-brand-muted"
                            }
                          >
                            {tab}
                          </span>
                        )
                      )}
                    </div>
                  </div>

                  <div className="space-y-3.5 p-4">
                    <div className="rounded-lg border border-brand-border bg-white p-3.5">
                      <div className="flex flex-wrap gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-[5px] border border-brand-border bg-[#F8F9FB] px-2.5 py-1 text-[10px] font-medium text-brand-ink">
                          <FileText className="h-3 w-3 text-brand-muted" />
                          Aturan_Arsip_Internal.pdf
                        </span>
                        <span className="inline-flex items-center gap-1.5 rounded-[5px] border border-brand-border bg-[#F8F9FB] px-2.5 py-1 text-[10px] font-medium text-brand-ink">
                          <FileText className="h-3 w-3 text-brand-muted" />
                          Buku_Panduan_SOP.pdf
                        </span>
                      </div>

                      <p className="mt-3 text-[11px] leading-relaxed text-brand-muted">
                        Tolong cek{" "}
                        <span className="inline-flex items-center gap-1 rounded-[4px] border border-brand-border bg-[#F5F7FA] px-2 py-0.5 font-medium text-brand-ink">
                          <ShieldCheck className="h-3 w-3 text-brand-navy" />
                          Bandingkan batas simpan arsip dengan SOP penanganan
                          gangguan
                        </span>{" "}
                        di dokumen ini
                      </p>

                      <div className="mt-2.5 text-brand-muted">
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      </div>
                    </div>

                    <div>
                      <p className="text-xs font-semibold text-brand-ink">
                        Dokumen Tersimpan
                      </p>
                      <p className="text-[10px] text-brand-muted">
                        Dokumen bersama di ruang kerja ini
                      </p>
                      <div className="mt-2 grid grid-cols-2 gap-2.5">
                        <div className="rounded-t-lg border border-b-0 border-brand-border bg-[#F5F7FA] px-3 pb-3 pt-2.5">
                          <FolderOpen className="h-3.5 w-3.5 text-brand-muted" />
                          <p className="mt-1.5 truncate text-[11px] font-semibold text-brand-ink">
                            Aturan Arsip &amp; Tata Kelola
                          </p>
                          <p className="text-[10px] text-brand-muted">
                            84 halaman · 12 kutipan
                          </p>
                        </div>
                        <div className="rounded-t-lg border border-b-0 border-brand-border bg-[#F5F7FA] px-3 pb-3 pt-2.5">
                          <FolderOpen className="h-3.5 w-3.5 text-brand-muted" />
                          <p className="mt-1.5 truncate text-[11px] font-semibold text-brand-ink">
                            Buku Panduan SOP
                          </p>
                          <p className="text-[10px] text-brand-muted">
                            32 halaman · 8 kutipan
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right Card: Individuals */}
          <div
            className="flex flex-col justify-between overflow-hidden rounded-[12px] pt-8 text-white sm:pt-10"
            style={{
              backgroundColor: "#161B22",
              backgroundImage:
                "linear-gradient(180deg, rgba(20,23,28,0.74) 0%, rgba(20,23,28,0.32) 55%, rgba(20,23,28,0.14) 100%), url('/images/textures/canvas-stone-charcoal.png')",
              backgroundSize: "cover",
              backgroundPosition: "center",
            }}
          >
            <div className="px-6 sm:px-9">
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
                className="mt-6 inline-flex h-10 items-center justify-center rounded-[5px] border border-white/35 bg-white/[0.06] px-4 text-xs font-medium text-white transition-colors hover:bg-white/15"
              >
                Mulai Sekarang
              </Link>
            </div>

            <div className="mt-9 pl-5 sm:pl-9">
              <div className="flex min-w-0 overflow-hidden rounded-tl-[10px] border-l border-t border-white/25 bg-white shadow-2xl">
                <MiniRail activeIdx={2} />

                <div className="min-w-0 flex-1 bg-white p-4 text-brand-ink sm:p-5">
                  <p className="font-serif text-xl tracking-tight text-brand-ink sm:text-2xl">
                    Ringkasan Dokumen
                  </p>

                  <div className="mt-2 flex items-center gap-2 text-[11px] text-brand-muted">
                    <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[3px] bg-brand-navy font-serif text-[9px] font-semibold text-white">
                      P
                    </span>
                    <span className="truncate">
                      <strong className="font-semibold text-brand-ink">
                        PasalAI selesai membaca 10 dokumen PDF
                      </strong>{" "}
                      sejak kunjungan terakhir.
                    </span>
                  </div>

                  <div className="mt-3.5 grid grid-cols-2 gap-2.5">
                    <div className="rounded-lg bg-[#F5F7FA] p-3">
                      <p className="font-serif text-2xl font-normal text-brand-ink">
                        26
                      </p>
                      <p className="mt-0.5 text-[10px] text-brand-muted">
                        Siap digunakan
                      </p>
                    </div>
                    <div className="rounded-lg bg-[#F5F7FA] p-3">
                      <p className="font-serif text-2xl font-normal text-brand-ink">
                        9
                      </p>
                      <p className="mt-0.5 text-[10px] text-brand-muted">
                        Kutipan tersimpan
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 flex items-center gap-4 border-b border-brand-border text-[10px] font-medium">
                    <span className="border-b-2 border-brand-navy pb-1.5 font-semibold text-brand-ink">
                      Dokumen saya (17)
                    </span>
                    <span className="pb-1.5 text-brand-muted">Semua (6)</span>
                  </div>

                  <div className="mt-2.5">
                    <div className="grid grid-cols-12 pb-1.5 text-[10px] font-medium text-brand-muted">
                      <span className="col-span-7">Dokumen diperiksa</span>
                      <span className="col-span-5 text-right">Status</span>
                    </div>
                    <div className="divide-y divide-brand-border/70">
                      {[
                        {
                          name: "UU_Pelindungan_Data_Pribadi.pdf",
                          sub: "Pasal 46 · 48 halaman",
                          status: "Siap Digunakan",
                          dot: "bg-[#2F5D46]",
                        },
                        {
                          name: "Aturan_Arsip_Internal.pdf",
                          sub: "Bab III · 24 halaman",
                          status: "Siap Digunakan",
                          dot: "bg-[#2F5D46]",
                        },
                        {
                          name: "Panduan_Hak_Akses.pdf",
                          sub: "Hal. 12 & 15 gambar scan",
                          status: "Sebagian Scan",
                          dot: "bg-[#8A6D3B]",
                        },
                      ].map((row) => (
                        <div
                          key={row.name}
                          className="grid grid-cols-12 items-center gap-2 py-2"
                        >
                          <div className="col-span-7 min-w-0">
                            <p className="truncate text-[11px] font-medium text-brand-ink">
                              {row.name}
                            </p>
                            <p className="truncate text-[10px] text-brand-muted">
                              {row.sub}
                            </p>
                          </div>
                          <div className="col-span-5 flex justify-end">
                            <span className="inline-flex items-center gap-1.5 rounded-[4px] border border-brand-border bg-[#F5F7FA] px-2 py-0.5 text-[10px] font-medium text-brand-ink">
                              <span
                                className={`h-1.5 w-1.5 shrink-0 rounded-full ${row.dot}`}
                              />
                              <span className="truncate">{row.status}</span>
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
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
