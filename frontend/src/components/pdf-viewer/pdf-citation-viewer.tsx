"use client";

import * as React from "react";
import { motion } from "framer-motion";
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

import { formatCitationLabel } from "@/components/chat/cited-text";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { DocumentBBox } from "@/lib/api/documents";
import { EASE_STANDARD, fadeIn } from "@/lib/motion/variants";
import { getSafeHttpUrl } from "@/lib/utils/safe-url";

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
  const displayMarker = citationMarker
    ? formatCitationLabel(citationMarker)
    : null;
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const scrollContainerRef = React.useRef<HTMLDivElement | null>(null);
  const autoScaledUrlRef = React.useRef<string | null>(null);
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

  const safePdfUrl = React.useMemo(() => getSafeHttpUrl(pdfUrl), [pdfUrl]);

  React.useEffect(() => {
    if (initialPage >= 1) {
      setPageNumber(initialPage);
    }
  }, [initialPage, safePdfUrl, citationMarker]);

  React.useEffect(() => {
    if (!safePdfUrl) {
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
          url: safePdfUrl,
          withCredentials: false,
        });
        const doc = (await loadingTask.promise) as unknown as PdfDocumentProxyLike;
        if (cancelled) {
          await doc.destroy?.();
          return;
        }
        pdfDocRef.current = doc;
        setNumPages(doc.numPages);
        const targetPage = Math.max(
          1,
          Math.min(doc.numPages, initialPage || 1)
        );
        setPageNumber((prev) =>
          Math.max(1, Math.min(doc.numPages, initialPage || prev || 1))
        );

        if (autoScaledUrlRef.current !== safePdfUrl) {
          const firstPage = await doc.getPage(targetPage);
          if (!cancelled) {
            const baseViewport = firstPage.getViewport({ scale: 1 });
            const containerWidth = scrollContainerRef.current?.clientWidth ?? 0;
            const fallbackWidth =
              typeof window !== "undefined"
                ? Math.max(240, window.innerWidth - 56)
                : 0;
            const availableWidth = containerWidth > 0 ? containerWidth : fallbackWidth;
            if (availableWidth > 0 && baseViewport.width > 0) {
              const fitScale = Math.max(
                0.45,
                Math.min(
                  1.1,
                  Number(((availableWidth - 20) / baseViewport.width).toFixed(2))
                )
              );
              setScale(fitScale);
            }
            autoScaledUrlRef.current = safePdfUrl;
          }
        }
      } catch {
        if (cancelled) return;
        setRenderError(
          "Dokumen PDF gagal dimuat. Tautan baca aman mungkin sudah habis masa berlakunya."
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
  }, [safePdfUrl, initialPage]);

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
          setRenderError("Halaman PDF ini tidak dapat ditampilkan.");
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
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-brand-border bg-brand-surface px-3 py-2.5 sm:px-3.5">
        <div className="flex min-w-0 flex-1 items-start gap-2 sm:items-center">
          <FileText className="mt-0.5 h-4 w-4 shrink-0 text-brand-muted sm:mt-0" />
          <span className="min-w-0 break-words text-xs font-semibold leading-snug text-brand-ink">
            {title}
          </span>
          {displayMarker && (
            <Badge tone="info" className="shrink-0">
              {displayMarker}
            </Badge>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            size="sm"
            variant="secondary"
            disabled={pageNumber <= 1 || numPages === 0}
            onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
            aria-label="Halaman sebelumnya"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </Button>
          <span className="px-1.5 text-xs font-medium text-brand-ink sm:px-2">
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

          <div className="mx-1 hidden h-4 w-px bg-brand-border sm:block" />
          <Button
            size="sm"
            variant="secondary"
            onClick={() =>
              setScale((s) => Math.max(0.45, Number((s - 0.15).toFixed(2))))
            }
            aria-label="Perkecil tampilan PDF"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </Button>
          <span className="w-11 text-center text-xs text-brand-muted">
            {Math.round(scale * 100)}%
          </span>
          <Button
            size="sm"
            variant="secondary"
            onClick={() =>
              setScale((s) => Math.min(2.0, Number((s + 0.15).toFixed(2))))
            }
            aria-label="Perbesar tampilan PDF"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </Button>

          {safePdfUrl && (
            <a
              href={safePdfUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-md border border-brand-border bg-white px-2.5 py-1.5 text-xs font-medium text-brand-ink hover:bg-brand-surface"
            >
              <ExternalLink className="h-3 w-3 shrink-0" />
              Buka di Tab Baru
            </a>
          )}
        </div>
      </div>

      <form
        onSubmit={handleTextSearch}
        className="flex flex-wrap items-center gap-2"
      >
        <div className="relative min-w-0 w-full sm:min-w-[200px] sm:flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-brand-muted" />
          <input
            id="pdf-text-search"
            name="pdf_search"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari kata atau nomor pasal di dokumen ini..."
            aria-label="Cari kata di dalam PDF"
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
          Cari
        </Button>
        {matchingPages.length > 0 && (
          <div className="flex flex-wrap items-center gap-1 text-xs">
            <span className="text-brand-muted">Ada di halaman:</span>
            {matchingPages.slice(0, 8).map((pg) => (
              <button
                key={pg}
                type="button"
                onClick={() => setPageNumber(pg)}
                className={`rounded px-2 py-0.5 font-medium ${
                  pg === pageNumber
                    ? "bg-brand-navy text-white"
                    : "bg-brand-surface text-brand-ink hover:bg-slate-200/70"
                }`}
              >
                {pg}
              </button>
            ))}
          </div>
        )}
      </form>

      {sourceExcerpt && (
        <motion.div
          key={`${citationMarker ?? "src"}-${pageNumber}`}
          variants={fadeIn}
          initial="hidden"
          animate="visible"
          className="rounded-xl border border-brand-border border-l-2 border-l-brand-navy bg-brand-surface p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-brand-navy">
              Kutipan Sumber dari Dokumen{" "}
              {displayMarker ? `(${displayMarker})` : ""}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {articleLabel && <Badge tone="info">{articleLabel}</Badge>}
              {sectionPath && <Badge tone="neutral">{sectionPath}</Badge>}
            </div>
          </div>
          <blockquote className="mt-2 break-words border-l-2 border-brand-navy pl-3 text-xs leading-relaxed text-brand-ink">
            &ldquo;{sourceExcerpt}&rdquo;
          </blockquote>
        </motion.div>
      )}

      <div
        ref={scrollContainerRef}
        className="relative min-h-[280px] overflow-auto rounded-xl border border-brand-border bg-slate-100 p-2 sm:min-h-[420px] sm:p-4"
      >
        {loadingUrl || loadingDoc ? (
          <div className="flex h-80 flex-col items-center justify-center gap-2 text-xs text-brand-muted">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-brand-border border-t-brand-navy" />
            <span>Sedang membuka dokumen PDF...</span>
          </div>
        ) : renderError ? (
          <div className="flex h-80 flex-col items-center justify-center gap-3 px-4 text-center">
            <p className="max-w-md text-xs leading-relaxed text-[#9F1239]">
              {renderError}
            </p>
            {onRefreshUrl && (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => void onRefreshUrl()}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Muat Ulang PDF
              </Button>
            )}
          </div>
        ) : !pdfUrl ? (
          <div className="flex h-80 items-center justify-center text-xs text-brand-muted">
            Pilih dokumen atau klik nomor kutipan untuk melihat halaman PDF.
          </div>
        ) : (
          <div className="w-max min-w-full">
            <div
              className="relative mx-auto bg-white shadow-md"
              style={
                viewportDims
                  ? { width: viewportDims.width, height: viewportDims.height }
                  : undefined
              }
            >
              <canvas ref={canvasRef} className="block" />
              {activePageBoxes.map((box, idx) => (
                <motion.div
                  key={`${pageNumber}-${idx}`}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.2, ease: EASE_STANDARD }}
                  aria-label="Penanda bagian yang dikutip"
                  className="pointer-events-none absolute rounded-sm border border-stone-500/70 bg-stone-400/25"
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
