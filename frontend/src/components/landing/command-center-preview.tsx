import * as React from "react";
import {
  Bell,
  Clock,
  FolderOpen,
  LayoutDashboard,
  Layers,
  MessageSquareText,
  MoreHorizontal,
  Plus,
  Search,
} from "lucide-react";

const VERIFIED_BAR_HEIGHTS = [
  14, 15, 16, 17, 19, 20, 22, 23, 25, 25, 24, 24, 23, 22, 22, 23, 25, 28, 32,
  37, 42, 46, 51, 56, 61, 66, 70, 74, 78, 82, 87, 92, 95,
];

const FEATURE_USAGE_GROUPS = [
  { label: "Asisten", org: 68, ref: 84 },
  { label: "Dokumen", org: 58, ref: 39 },
  { label: "Cari", org: 49, ref: 38 },
  { label: "PDF", org: 48, ref: 51 },
  { label: "Ruang", org: 32, ref: 28 },
  { label: "Demo", org: 23, ref: 44 },
];

const WEEKLY_ACTIVITY_HEIGHTS = [
  12, 13, 15, 17, 19, 22, 26, 31, 37, 44, 50, 56, 60, 62, 61, 60, 59, 60, 62,
  65, 68, 72, 75, 79, 82, 85, 89, 92,
];

const TOP_REFERENCED_DOCS = [
  { name: "UU_Pelindungan_Data_Pribadi.pdf", count: "31x", pct: "96%" },
  { name: "Aturan_Tata_Kelola_TI.pdf", count: "27x", pct: "84%" },
  { name: "Aturan_Arsip_Internal.pdf", count: "20x", pct: "64%" },
  { name: "Panduan_Hak_Akses.pdf", count: "19x", pct: "59%" },
  { name: "Buku_Panduan_SOP.pdf", count: "16x", pct: "51%" },
  { name: "Kontrak_Kerja_Vendor.pdf", count: "14x", pct: "44%" },
];

export function CommandCenterPreview(): React.JSX.Element {
  return (
    <div
      className="overflow-hidden rounded-[12px] p-4 sm:p-8 lg:p-12"
      style={{
        backgroundColor: "#0F1E38",
        backgroundImage:
          "linear-gradient(155deg, rgba(15,30,56,0.3) 0%, rgba(11,20,38,0.45) 100%), url('/images/textures/canvas-navy-mineral.png')",
        backgroundSize: "cover",
        backgroundPosition: "center",
      }}
    >
      <div className="flex min-w-0 overflow-hidden rounded-[10px] border border-white/25 bg-[#F8F9FB] shadow-[0_24px_60px_-15px_rgba(7,15,30,0.45)]">
        {/* Left Dark Navy Sidebar */}
        <aside
          aria-label="Sidebar Pusat Kendali PasalAI"
          className="hidden shrink-0 flex-col justify-between bg-[#0B1426] p-4 text-slate-300 lg:flex lg:w-[210px]"
        >
          <div>
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <span className="font-serif text-lg tracking-tight text-white">
                PasalAI
              </span>
              <div className="flex items-center gap-2 text-slate-400">
                <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                <Search className="h-3.5 w-3.5" aria-hidden="true" />
              </div>
            </div>

            <nav className="mt-3.5 space-y-0.5 text-[11px]">
              <div className="flex items-center gap-2 rounded-[5px] px-2.5 py-1.5 text-slate-300">
                <Plus className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                <span>Percakapan Baru</span>
              </div>
              <div className="flex items-center gap-2 rounded-[5px] px-2.5 py-1.5 text-slate-300">
                <MessageSquareText className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                <span>Asisten AI</span>
              </div>
              <div className="flex items-center gap-2 rounded-[5px] px-2.5 py-1.5 text-slate-300">
                <FolderOpen className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                <span>Dokumen Saya</span>
              </div>
              <div className="flex items-center gap-2 rounded-[5px] bg-white/10 px-2.5 py-1.5 font-medium text-white">
                <LayoutDashboard className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Pusat Kendali</span>
              </div>
              <div className="flex items-center gap-2 rounded-[5px] px-2.5 py-1.5 text-slate-300">
                <MoreHorizontal className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                <span>Fitur</span>
              </div>
            </nav>

            <div className="mt-5">
              <p className="px-2.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Terbaru
              </p>
              <div className="mt-1.5 space-y-1 text-[11px] text-slate-300">
                <div className="flex items-center gap-2 px-2.5 py-1">
                  <span className="h-1 w-1 shrink-0 rounded-full bg-slate-400" />
                  <span className="truncate">Lama Simpan Arsip 5 Tahun</span>
                </div>
                <div className="flex items-center gap-2 px-2.5 py-1">
                  <span className="h-1 w-1 shrink-0 rounded-full bg-slate-400" />
                  <span className="truncate">Batas Waktu Lapor Gangguan</span>
                </div>
                <div className="flex items-center gap-2 px-2.5 py-1">
                  <span className="h-1 w-1 shrink-0 rounded-full bg-slate-400" />
                  <span className="truncate">Alur Persetujuan Pembelian</span>
                </div>
                <div className="flex items-center gap-2 px-2.5 py-1 text-slate-400">
                  <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>Lihat Riwayat</span>
                </div>
              </div>
            </div>

            <div className="mt-5">
              <p className="px-2.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Ruang Kerja
              </p>
              <div className="mt-1.5 space-y-1 text-[11px] text-slate-300">
                {[
                  { code: "TK", name: "Tim Kepatuhan" },
                  { code: "OP", name: "Operasional & SOP" },
                  { code: "HK", name: "Divisi Hukum" },
                ].map((ws) => (
                  <div key={ws.code} className="flex items-center gap-2 px-2.5 py-1">
                    <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[3px] bg-[#172B4D] text-[8px] font-semibold text-white">
                      {ws.code}
                    </span>
                    <span className="truncate">{ws.name}</span>
                  </div>
                ))}
                <div className="flex items-center gap-2 px-2.5 py-1 text-slate-400">
                  <Layers className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>Semua Ruang</span>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-4 flex items-center gap-2 border-t border-white/10 pt-3 text-[11px] text-slate-300">
            <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/15 text-[9px] font-semibold text-white">
              DR
            </span>
            <span className="truncate">Dini Rahmawati</span>
          </div>
        </aside>

        {/* Right Analytical Dashboard */}
        <div className="min-w-0 flex-1 bg-[#F7F8FA] p-4 text-brand-ink sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-serif text-xl font-normal tracking-tight text-brand-ink sm:text-2xl">
              Pusat Kendali — Tim Kepatuhan
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-[5px] border border-brand-border bg-white px-2.5 py-1 text-[11px] font-medium text-brand-ink">
                Ringkasan
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-[5px] bg-brand-navy px-2.5 py-1 text-[11px] font-semibold text-white">
                <span className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-[2px] bg-white text-[8px] font-bold text-brand-navy">
                  P
                </span>
                Tanya PasalAI
              </span>
            </div>
          </div>

          <div className="mt-3.5 flex items-center gap-2.5 rounded-[8px] border border-brand-border bg-white px-3.5 py-2.5 text-xs text-brand-ink">
            <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[3px] bg-brand-navy font-serif text-[9px] font-semibold text-white">
              P
            </span>
            <span className="truncate">
              Ada 14 kutipan baru dari 6 dokumen PDF yang siap dicek sumbernya
            </span>
          </div>

          <div className="mt-4 grid gap-3.5 sm:grid-cols-2">
            {/* Card 1: Verified Answers */}
            <div className="rounded-[8px] border border-brand-border bg-white p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-baseline gap-1.5">
                    <span className="font-serif text-2xl font-normal text-brand-ink sm:text-[28px]">
                      94,8%
                    </span>
                    <span className="text-[11px] font-semibold text-[#2F5D46]">
                      ↑ 6%
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-brand-muted">
                    Jawaban didukung sumber dokumen
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1 text-[10px] font-medium text-brand-ink">
                  <span className="whitespace-nowrap rounded-[4px] border border-brand-border bg-[#F8F9FB] px-2 py-0.5">
                    6 bulan
                  </span>
                  <span className="whitespace-nowrap rounded-[4px] border border-brand-border bg-[#F8F9FB] px-2 py-0.5">
                    2026
                  </span>
                </div>
              </div>

              <div className="mt-4">
                <svg
                  viewBox="0 0 264 78"
                  className="h-20 w-full overflow-visible"
                  role="img"
                  aria-label="Grafik tingkat jawaban terverifikasi Januari hingga Juni"
                >
                  {VERIFIED_BAR_HEIGHTS.map((val, idx) => {
                    const h = (val / 100) * 68;
                    return (
                      <rect
                        key={idx}
                        x={idx * 8}
                        y={72 - h}
                        width={2.5}
                        height={h}
                        rx={1}
                        fill={idx > 24 ? "#172B4D" : "#94A3B8"}
                        fillOpacity={idx > 24 ? 0.78 : 0.6}
                      />
                    );
                  })}
                  <path
                    d="M 4 56 C 48 36, 98 34, 150 38 C 192 41, 226 30, 260 12"
                    fill="none"
                    stroke="#64748B"
                    strokeWidth="1.25"
                    strokeOpacity="0.55"
                  />
                </svg>
                <div className="mt-1 flex justify-between text-[10px] text-brand-muted">
                  <span>Jan</span>
                  <span>Feb</span>
                  <span>Mar</span>
                  <span>Apr</span>
                  <span>Mei</span>
                  <span>Jun</span>
                </div>
              </div>
            </div>

            {/* Card 2: Feature Usage Grouped Bars */}
            <div className="rounded-[8px] border border-brand-border bg-white p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-brand-ink">
                    Fitur yang sering dipakai
                  </p>
                  <p className="mt-0.5 text-[11px] text-brand-muted">
                    Persentase aktivitas tim minggu ini
                  </p>
                </div>
                <span className="shrink-0 whitespace-nowrap rounded-[4px] border border-brand-border bg-[#F8F9FB] px-2 py-0.5 text-[10px] font-medium text-brand-ink">
                  Minggu ini
                </span>
              </div>

              <div className="mt-4">
                <svg
                  viewBox="0 0 264 82"
                  className="h-20 w-full overflow-visible"
                  role="img"
                  aria-label="Grafik perbandingan penggunaan fitur PasalAI"
                >
                  {[12, 32, 52, 72].map((y) => (
                    <line
                      key={y}
                      x1="0"
                      y1={y}
                      x2="264"
                      y2={y}
                      stroke="#E5EAF1"
                      strokeWidth="0.75"
                    />
                  ))}
                  {FEATURE_USAGE_GROUPS.map((g, idx) => {
                    const x = 14 + idx * 42;
                    const h1 = (g.org / 100) * 64;
                    const h2 = (g.ref / 100) * 64;
                    return (
                      <g key={g.label}>
                        <rect
                          x={x}
                          y={72 - h1}
                          width={7}
                          height={h1}
                          rx={1}
                          fill="#172B4D"
                        />
                        <rect
                          x={x + 10}
                          y={72 - h2}
                          width={7}
                          height={h2}
                          rx={1}
                          fill="#CBD5E1"
                        />
                      </g>
                    );
                  })}
                </svg>
                <div className="mt-1 grid grid-cols-6 text-center text-[10px] text-brand-muted">
                  {FEATURE_USAGE_GROUPS.map((g) => (
                    <span key={g.label}>{g.label}</span>
                  ))}
                </div>
              </div>
            </div>

            {/* Card 3: Weekly Answered */}
            <div className="rounded-[8px] border border-brand-border bg-white p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-baseline gap-1.5">
                    <span className="font-serif text-2xl font-normal text-brand-ink sm:text-[28px]">
                      312
                    </span>
                    <span className="text-[11px] font-semibold text-[#2F5D46]">
                      ↑ 14%
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-brand-muted">
                    Pertanyaan terjawab minggu ini
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1 text-[10px] font-medium text-brand-ink">
                  <span className="whitespace-nowrap rounded-[4px] border border-brand-border bg-[#F8F9FB] px-2 py-0.5">
                    Mingguan
                  </span>
                  <span className="whitespace-nowrap rounded-[4px] border border-brand-border bg-[#F8F9FB] px-2 py-0.5">
                    Minggu ini
                  </span>
                </div>
              </div>

              <div className="mt-4">
                <svg
                  viewBox="0 0 260 66"
                  className="h-16 w-full overflow-visible"
                  role="img"
                  aria-label="Grafik tren pertanyaan terjawab mingguan"
                >
                  {WEEKLY_ACTIVITY_HEIGHTS.map((val, idx) => {
                    const h = (val / 100) * 60;
                    return (
                      <rect
                        key={idx}
                        x={idx * 9.2}
                        y={64 - h}
                        width={3}
                        height={h}
                        rx={1}
                        fill="#64748B"
                        fillOpacity={0.62}
                      />
                    );
                  })}
                </svg>
              </div>
            </div>

            {/* Card 4: Top Referenced Documents */}
            <div className="rounded-[8px] border border-brand-border bg-white p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-brand-ink">
                    Dokumen paling sering ditanyakan
                  </p>
                  <p className="mt-0.5 text-[11px] text-brand-muted">
                    Jumlah kutipan dipakai bulan ini
                  </p>
                </div>
                <span className="shrink-0 whitespace-nowrap rounded-[4px] border border-brand-border bg-[#F8F9FB] px-2 py-0.5 text-[10px] font-medium text-brand-ink">
                  Bulan ini
                </span>
              </div>

              <div className="mt-3.5 space-y-2">
                {TOP_REFERENCED_DOCS.map((doc, idx) => (
                  <div
                    key={doc.name}
                    className="grid grid-cols-12 items-center gap-2 text-[10px]"
                  >
                    <span className="col-span-5 truncate font-medium text-brand-ink">
                      {doc.name}
                    </span>
                    <div className="col-span-5 h-2 overflow-hidden rounded-[2px] bg-[#EEF2F6]">
                      <div
                        className="h-full rounded-[2px]"
                        style={{
                          width: doc.pct,
                          backgroundColor: idx < 3 ? "#172B4D" : "#475569",
                        }}
                      />
                    </div>
                    <span className="col-span-2 text-right text-brand-muted">
                      {doc.count}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
