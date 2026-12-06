"use client";

import * as React from "react";

import type { CitationPublic } from "@/lib/api/chat";

export function extractCitationNumber(marker: string): string | null {
  const match = /^\[?c(\d+)\]?$/i.exec(marker.trim());
  return match ? match[1] : null;
}

export function formatCitationLabel(marker: string): string {
  const num = extractCitationNumber(marker);
  if (num) return `Sumber ${num}`;
  return marker.replace(/^\[|\]$/g, "").trim();
}

interface CitedAnswerTextProps {
  content: string;
  citations: CitationPublic[];
  activeMarker?: string | null;
  onSelectCitation: (citation: CitationPublic) => void;
}

function renderFormattedInlineText(
  text: string,
  keyPrefix: string
): React.ReactNode[] {
  const inlineParts = text.split(/(\*\*[^*]+?\*\*|`[^`\n]+?`)/g);
  return inlineParts.map((segment, idx) => {
    if (
      segment.startsWith("**") &&
      segment.endsWith("**") &&
      segment.length > 4
    ) {
      return (
        <strong
          key={`${keyPrefix}-b-${idx}`}
          className="font-semibold text-brand-ink"
        >
          {segment.slice(2, -2)}
        </strong>
      );
    }
    if (
      segment.startsWith("`") &&
      segment.endsWith("`") &&
      segment.length > 2
    ) {
      return (
        <code
          key={`${keyPrefix}-c-${idx}`}
          className="break-all rounded bg-white/80 px-1 py-0.5 font-mono text-[12px] text-brand-ink"
        >
          {segment.slice(1, -1)}
        </code>
      );
    }
    return (
      <React.Fragment key={`${keyPrefix}-t-${idx}`}>{segment}</React.Fragment>
    );
  });
}

export function CitedAnswerText({
  content,
  citations,
  activeMarker,
  onSelectCitation,
}: CitedAnswerTextProps): React.JSX.Element {
  const citationByMarker = React.useMemo(() => {
    const map = new Map<string, CitationPublic>();
    for (const cit of citations) {
      const normalized = cit.marker.startsWith("[")
        ? cit.marker
        : `[${cit.marker}]`;
      map.set(normalized, cit);
      map.set(cit.marker, cit);
    }
    return map;
  }, [citations]);

  const blocks = React.useMemo(
    () => content.split(/(```[\s\S]*?```)/g),
    [content]
  );

  return (
    <div className="min-w-0 whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-sm leading-relaxed text-brand-ink">
      {blocks.map((block, blockIdx) => {
        if (
          block.startsWith("```") &&
          block.endsWith("```") &&
          block.length >= 6
        ) {
          const inner = block.slice(3, -3).replace(/^[a-zA-Z0-9_-]*\n/, "");
          return (
            <pre
              key={`pre-${blockIdx}`}
              className="my-2 max-w-full overflow-x-auto whitespace-pre rounded-lg border border-brand-border bg-white p-3 font-mono text-xs leading-relaxed text-brand-ink"
            >
              <code>{inner}</code>
            </pre>
          );
        }

        const segments = block.split(/(\s*\[c\d+\])/g);
        return (
          <React.Fragment key={`blk-${blockIdx}`}>
            {segments.map((part, index) => {
              const token = part.trim();
              if (!/^\[c\d+\]$/.test(token)) {
                return renderFormattedInlineText(
                  part,
                  `blk-${blockIdx}-seg-${index}`
                );
              }
              const matched = citationByMarker.get(token);
              if (!matched) {
                return null;
              }
              const num = extractCitationNumber(token) ?? "1";
              const isActive =
                activeMarker === matched.marker || activeMarker === token;
              return (
                <button
                  key={`blk-${blockIdx}-cit-${index}`}
                  type="button"
                  onClick={() => onSelectCitation(matched)}
                  aria-label={`Sumber ${num} — Halaman ${matched.page_number}`}
                  title={`${matched.document_title ?? "Dokumen"} — Halaman ${matched.page_number}`}
                  className={`ml-1 mr-0.5 inline-flex items-center rounded-[4px] border px-1.5 py-0.5 align-baseline text-[10px] font-semibold transition-[background-color,border-color,color,transform] duration-150 ease-out active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-navy focus-visible:ring-offset-1 ${
                    isActive
                      ? "border-brand-navy bg-brand-navy text-white"
                      : "border-brand-border bg-brand-surface text-brand-ink hover:border-brand-navy hover:bg-brand-navy hover:text-white"
                  }`}
                >
                  {num}
                </button>
              );
            })}
          </React.Fragment>
        );
      })}
    </div>
  );
}
