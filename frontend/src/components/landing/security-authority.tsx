"use client";

import * as React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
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
import { fadeIn } from "@/lib/motion/variants";
import { cn } from "@/lib/utils/cn";

const SECURITY_CONTROLS = [
  {
    id: "workspace-isolation",
    icon: Database,
    label: "Pemisahan Data per Ruang Kerja",
    detail:
      "Setiap dokumen, hasil pencarian, dan riwayat percakapan hanya muncul di ruang kerja miliknya sendiri dan tidak pernah tercampur.",
  },
  {
    id: "rbac",
    icon: ShieldCheck,
    label: "Aturan Hak Akses Anggota Tim",
    detail:
      "Anggota tim bisa mengunggah dokumen dan bertanya ke AI, sementara menghapus dokumen dan mengatur anggota hanya boleh dilakukan Pemilik atau Admin.",
  },
  {
    id: "session-csrf",
    icon: KeyRound,
    label: "Keamanan Akun & Sesi Masuk",
    detail:
      "Sesi masuk kamu dijaga otomatis di browser sehingga aman dipakai dan kamu bisa melihat atau mengeluarkan perangkat lain kapan saja.",
  },
  {
    id: "signed-url",
    icon: FileKey2,
    label: "Tautan Baca PDF Aman (120 Detik)",
    detail:
      "File PDF disimpan tertutup dan hanya dibuka dengan tautan khusus berbatas waktu agar dokumen rahasia tidak tersebar sembarangan.",
  },
  {
    id: "audit-trail",
    icon: ScrollText,
    label: "Catatan Aktivitas Ruang Kerja",
    detail:
      "Aktivitas seperti mengunggah dokumen, menghapus file, atau mengundang anggota tercatat rapi agar mudah diperiksa oleh Pemilik dan Admin.",
  },
  {
    id: "demo-isolation",
    icon: Lock,
    label: "Halaman Demo Terpisah dari Data Pribadi",
    detail:
      "Halaman Coba Demo hanya memakai contoh dokumen umum dan sama sekali tidak terhubung ke dokumen pribadi atau dokumen tim kamu.",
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
          <div className="lg:col-span-5">
            <h2 className="font-sans text-2xl font-medium tracking-tight text-white sm:text-3xl">
              Keamanan &amp; Privasi untuk Dokumen Penting Kamu
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-slate-300 sm:text-base">
              Dirancang supaya file aturan internal, kontrak, dan dokumen
              pribadi tetap aman di dalam ruang kerjanya masing-masing—baik
              dipakai sendiri maupun bersama tim.
            </p>
            <div className="mt-7">
              <Link
                href="/register"
                className="inline-flex h-10 items-center justify-center rounded-[5px] border border-white/25 px-4 text-xs font-semibold text-white transition-colors hover:bg-white/10"
              >
                Buat Ruang Kerja
              </Link>
            </div>
          </div>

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
                        Penjelasan
                        <ChevronDown
                          className={cn(
                            "h-3.5 w-3.5 transition-transform duration-200 ease-out",
                            isOpen && "rotate-180"
                          )}
                        />
                      </span>
                    </button>

                    {isOpen && (
                      <motion.p
                        key={`${item.id}-detail`}
                        variants={fadeIn}
                        initial="hidden"
                        animate="visible"
                        className="mt-2.5 pl-7.5 text-xs leading-relaxed text-slate-300 sm:pl-8 sm:text-sm"
                      >
                        {item.detail}
                      </motion.p>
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
