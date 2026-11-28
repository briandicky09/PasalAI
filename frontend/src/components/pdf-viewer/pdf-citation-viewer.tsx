"use client";

import * as React from "react";
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  RefreshCw,
  Search,
  ZoomIn,
  ZoomOut,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { DocumentBBox } from "@/lib/api/documents";

interface PdfDocumentProxyLike {
  numPages: number;
  getPage: (pageNum: number) => Promise<PdfPageProxyLike>;
  destroy?: () => Promise<void> | void;
}

interface PdfPageProxyLike {
  getViewport: (params: { scale: number }) => {
    width: number;
    height: number;
  };
  render: (params: {
    canvas: HTMLCanvasElement;
    canvasContext?: CanvasRenderingContext2D;
    viewport: { width: number; height: number };
  }) => { promise: Promise<void>; cancel?: () => void };
  getTextContent: () => Promise<{ items: Array<{ str?: string }> }>;
}

interface PdfCitationViewerProps {
  pdfUrl: string | null;
  title: string;
  initialPage?: number;
  bboxes?: DocumentBBox[] | null;
  sourceExcerpt?: string | null;
  citationMarker?: string | null;
  articleLabel?: string | null;
  sectionPath?: string | null;
  loadingUrl?: boolean;
  onRefreshUrl?: () => Promise<void> | void;
}

function normalizeBox(box: DocumentBBox): {
  leftPct: number;
  topPct: number;
  widthPct: number;
  heightPct: number;
} | null {
  const { x0, y0, x1, y1, width, height } = box;
  const values = [x0, y0, x1, y1];
  if (values.some((v) => typeof v !== "number" || Number.isNaN(v))) {
    return null;
  }

  let left = x0;
  let top = y0;
  let right = x1;
  let bottom = y1;

  // Jika koordinat masih berupa titik PDF dengan ukuran halaman, normalisasi ke 0..1
  if (right > 1 || bottom > 1) {
    const pageW = width && width > 0 ? width : 595;
    const pageH = height && height > 0 ? height : 842;
    left = left / pageW;
    right = right / pageW;
    top = top / pageH;
    bottom = bottom / pageH;
  }

  const clampedLeft = Math.max(0, Math.min(1, left));
  const clampedTop = Math.max(0, Math.min(1, top));
  const clampedW = Math.max(0.02, Math.min(1 - clampedLeft, right - left));
  const clampedH = Math.max(0.015, Math.min(1 - clampedTop, bottom - top));

  return {
    leftPct: clampedLeft * 100,
    topPct: clampedTop * 100,
    widthPct: clampedW * 100,
    heightPct: clampedH * 100,
  };
}

export function PdfCitationViewer({
  pdfUrl,
  title,
  initialPage = 1,
  bboxes,
  sourceExcerpt,
  citationMarker,
  articleLabel,
  sectionPath,
  loadingUrl = false,
  onRefreshUrl,
}: PdfCitationViewerProps): React.JSX.Element {
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const pdfDocRef = React.useRef<PdfDocumentProxyLike | null>(null);

  const [numPages, setNumPages] = React.useState(0);
  const [pageNumber, setPageNumber] = React.useState(Math.max(1, initialPage));
  const [scale, setScale] = React.useState(1.1);
  const [loadingDoc, setLoadingDoc] = React.useState(false);
  const [renderError, setRenderError] = React.useState<string | null>(null);
  const [viewportDims, setViewportDims] = React.useState<{
    width: number;
    height: number;
  } | null>(null);

  const [searchQuery, setSearchQuery] = React.useState("");
  const [matchingPages, setMatchingPages] = React.useState<number[]>([]);
  const [searchingText, setSearchingText] = React.useState(false);

  React.useEffect(() => {
    if (initialPage >= 1) {
      setPageNumber(initialPage);
    }
  }, [initialPage, pdfUrl, citationMarker]);

  // Muat PDF dengan pdfjs-dist saat pdfUrl berubah
  React.useEffect(() => {
    if (!pdfUrl) {
      pdfDocRef.current = null;
      setNumPages(0);
      return;
    }

    let cancelled = false;
    setLoadingDoc(true);
    setRenderError(null);
    setMatchingPages([]);

    (async () => {
      try {
        const pdfjsLib = await import("pdfjs-dist");
        pdfjsLib.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

        const loadingTask = pdfjsLib.getDocument({
          url: pdfUrl,
          withCredentials: false,
        });
        const doc = (await loadingTask.promise) as unknown as PdfDocumentProxyLike;
        if (cancelled) {
          await doc.destroy?.();
          return;
        }
        pdfDocRef.current = doc;
        setNumPages(doc.numPages);
        setPageNumber((prev) =>
          Math.max(1, Math.min(doc.numPages, initialPage || prev || 1))
        );
      } catch (err) {
        if (cancelled) return;
        setRenderError(
          err instanceof Error
            ? `Gagal memuat berkas PDF (${err.message}). Tautan sementara mungkin kedaluwarsa.`
            : "Gagal memuat berkas PDF."
        );
      } finally {
        if (!cancelled) {
          setLoadingDoc(false);
        }
      }
    })();

    return () => {
      cancelled = true;
      const existing = pdfDocRef.current;
      pdfDocRef.current = null;
      void existing?.destroy?.();
    };
  }, [pdfUrl, initialPage]);

  // Render halaman aktif ke <canvas>
  React.useEffect(() => {
    const doc = pdfDocRef.current;
    const canvas = canvasRef.current;
    if (!doc || !canvas || numPages === 0) {
      return;
    }

    let cancelled = false;
    let activeRenderTask: { cancel?: () => void } | null = null;

    (async () => {
      try {
        const safePage = Math.max(1, Math.min(numPages, pageNumber));
        const page = await doc.getPage(safePage);
        if (cancelled) return;

        const viewport = page.getViewport({ scale });
        const dpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;
        setViewportDims({
          width: Math.floor(viewport.width),
          height: Math.floor(viewport.height),
        });

        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const task = page.render({
          canvas,
          canvasContext: ctx,
          viewport,
        });
        activeRenderTask = task;
        await task.promise;
      } catch (err) {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : "";
        if (!msg.toLowerCase().includes("cancel")) {
          setRenderError("Gagal merender halaman PDF ini.");
        }
      }
    })();

    return () => {
      cancelled = true;
      activeRenderTask?.cancel?.();
    };
  }, [numPages, pageNumber, scale, pdfUrl]);

  async function handleTextSearch(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    const doc = pdfDocRef.current;
    const q = searchQuery.trim().toLowerCase();
    if (!doc || !q) {
      setMatchingPages([]);
      return;
    }
    setSearchingText(true);
    const hits: number[] = [];
    try {
      const scanLimit = Math.min(doc.numPages, 60);
      for (let i = 1; i <= scanLimit; i += 1) {
        const page = await doc.getPage(i);
        const content = await page.getTextContent();
        const text = content.items
          .map((item) => item.str ?? "")
          .join(" ")
          .toLowerCase();
        if (text.includes(q)) {
          hits.push(i);
        }
      }
      setMatchingPages(hits);
      if (hits.length > 0) {
        setPageNumber(hits[0]);
      }
    } finally {
      setSearchingText(false);
    }
  }

  const activePageBoxes = React.useMemo(() => {
    if (!bboxes || bboxes.length === 0) return [];
    return bboxes
      .filter((b) => !b.page || b.page === pageNumber)
      .map((b) => normalizeBox(b))
      .filter((b): b is NonNullable<typeof b> => b !== null);
  }, [bboxes, pageNumber]);

  return (
    <div className="flex flex-col gap-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-border bg-brand-surface px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <FileText className="h-4 w-4 shrink-0 text-brand-blue" />
          <span className="truncate text-xs font-semibold text-brand-ink">
            {title}
          </span>
          {citationMarker && <Badge tone="info">{citationMarker}</Badge>}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Pagination */}
          <Button
            size="sm"
            variant="secondary"
            disabled={pageNumber <= 1 || numPages === 0}
            onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
            aria-label="Halaman sebelumnya"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </Button>
          <span className="px-2 text-xs font-medium text-brand-ink">
            Hal. {numPages > 0 ? pageNumber : "-"} / {numPages || "-"}
          </span>
          <Button
            size="sm"
            variant="secondary"
            disabled={pageNumber >= numPages || numPages === 0}
            onClick={() => setPageNumber((p) => Math.min(numPages, p + 1))}
            aria-label="Halaman berikutnya"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </Button>

          {/* Zoom Controls */}
          <div className="mx-1 h-4 w-px bg-brand-border" />
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setScale((s) => Math.max(0.75, Number((s - 0.15).toFixed(2))))}
            aria-label="Perkecil PDF"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </Button>
          <span className="w-11 text-center text-xs text-brand-muted">
            {Math.round(scale * 100)}%
          </span>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setScale((s) => Math.min(2.0, Number((s + 0.15).toFixed(2))))}
            aria-label="Perbesar PDF"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </Button>

          {pdfUrl && (
            <a
              href={pdfUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-md border border-brand-border bg-white px-2.5 py-1.5 text-xs font-medium text-brand-ink hover:bg-brand-surface"
            >
              <ExternalLink className="h-3 w-3" />
              Tab Baru
            </a>
          )}
        </div>
      </div>

      {/* In-Document Text Search */}
      <form
        onSubmit={handleTextSearch}
        className="flex flex-wrap items-center gap-2"
      >
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-brand-muted" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari kata atau nomor pasal di PDF ini..."
            className="w-full rounded-lg border border-brand-border bg-white py-1.5 pl-8 pr-3 text-xs text-brand-ink focus:border-brand-blue focus:outline-none"
          />
        </div>
        <Button
          type="submit"
          size="sm"
          variant="secondary"
          loading={searchingText}
          disabled={!pdfUrl}
        >
          Cari Teks
        </Button>
        {matchingPages.length > 0 && (
          <div className="flex flex-wrap items-center gap-1 text-xs">
            <span className="text-brand-muted">Ditemukan di hal.:</span>
            {matchingPages.slice(0, 8).map((pg) => (
              <button
                key={pg}
                type="button"
                onClick={() => setPageNumber(pg)}
                className={`rounded px-2 py-0.5 font-medium ${
                  pg === pageNumber
                    ? "bg-brand-navy text-white"
                    : "bg-brand-surface text-brand-ink hover:bg-blue-50"
                }`}
              >
                {pg}
              </button>
            ))}
          </div>
        )}
      </form>

      {/* Citation Authoritative Excerpt Verification Strip */}
      {sourceExcerpt && (
        <div className="rounded-xl border border-blue-200 bg-brand-blueSoft/70 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-brand-navy">
              Kutipan Terverifikasi dari Database{" "}
              {citationMarker ? `(${citationMarker})` : ""}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {articleLabel && <Badge tone="info">{articleLabel}</Badge>}
              {sectionPath && <Badge tone="neutral">{sectionPath}</Badge>}
            </div>
          </div>
          <blockquote className="mt-2 border-l-2 border-brand-blue pl-3 text-xs leading-relaxed text-brand-ink">
            &ldquo;{sourceExcerpt}&rdquo;
          </blockquote>
        </div>
      )}

      {/* PDF Canvas Surface */}
      <div className="relative min-h-[420px] overflow-auto rounded-xl border border-brand-border bg-slate-100 p-4">
        {loadingUrl || loadingDoc ? (
          <div className="flex h-80 flex-col items-center justify-center gap-2 text-xs text-brand-muted">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-brand-border border-t-brand-blue" />
            <span>Memuat halaman PDF berkeamanan tinggi...</span>
          </div>
        ) : renderError ? (
          <div className="flex h-80 flex-col items-center justify-center gap-3 px-4 text-center">
            <p className="max-w-md text-xs leading-relaxed text-rose-800">
              {renderError}
            </p>
            {onRefreshUrl && (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => void onRefreshUrl()}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Muat Ulang Tautan PDF
              </Button>
            )}
          </div>
        ) : !pdfUrl ? (
          <div className="flex h-80 items-center justify-center text-xs text-brand-muted">
            Pilih dokumen atau klik sitasi untuk membuka pratinjau PDF.
          </div>
        ) : (
          <div className="flex justify-center">
            <div
              className="relative inline-block bg-white shadow-md"
              style={
                viewportDims
                  ? { width: viewportDims.width, height: viewportDims.height }
                  : undefined
              }
            >
              <canvas ref={canvasRef} className="block" />
              {/* Highlight Bounding Box Overlays */}
              {activePageBoxes.map((box, idx) => (
                <div
                  key={idx}
                  aria-label="Sorotan lokasi sitasi"
                  className="pointer-events-none absolute rounded-sm border border-amber-500 bg-amber-300/30"
                  style={{
                    left: `${box.leftPct}%`,
                    top: `${box.topPct}%`,
                    width: `${box.widthPct}%`,
                    height: `${box.heightPct}%`,
                  }}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
