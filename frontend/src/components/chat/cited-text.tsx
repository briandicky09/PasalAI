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

  const segments = React.useMemo(
    () => content.split(/(\s*\[c\d+\])/g),
    [content]
  );

  return (
    <div className="whitespace-pre-wrap text-sm leading-relaxed text-brand-ink">
      {segments.map((part, index) => {
        const token = part.trim();
        if (!/^\[c\d+\]$/.test(token)) {
          return <React.Fragment key={index}>{part}</React.Fragment>;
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
            key={index}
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
    </div>
  );
}
