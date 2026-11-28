"use client";

import * as React from "react";

import type { CitationPublic } from "@/lib/api/chat";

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
    () => content.split(/(\[c\d+\])/g),
    [content]
  );

  return (
    <div className="whitespace-pre-wrap text-sm leading-relaxed text-brand-ink">
      {segments.map((part, index) => {
        const matched = /^\[c\d+\]$/.test(part)
          ? citationByMarker.get(part)
          : undefined;
        if (!matched) {
          return <React.Fragment key={index}>{part}</React.Fragment>;
        }
        const isActive = activeMarker === matched.marker || activeMarker === part;
        return (
          <button
            key={index}
            type="button"
            onClick={() => onSelectCitation(matched)}
            title={`${matched.document_title ?? "Dokumen"} — Halaman ${matched.page_number}`}
            className={`mx-0.5 inline-flex items-center rounded px-1.5 py-0.5 text-[11px] font-semibold transition-colors ${
              isActive
                ? "bg-brand-navy text-white"
                : "bg-brand-blueSoft text-brand-blue hover:bg-blue-200/70"
            }`}
          >
            {part}
          </button>
        );
      })}
    </div>
  );
}
