"use client";

import { useState } from "react";
import {
  BookOpen,
  Check,
  CheckSquare,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Lightbulb,
  ListChecks,
  Play,
  Sparkles,
} from "lucide-react";
import {
  getGeminiModelLabel,
  NOTE_STYLES,
  notesToMarkdown,
  type SavedNoteRecord,
} from "@/lib/note-schema";
import { getYouTubeEmbedUrl, getYouTubeThumbnailUrl } from "@/lib/youtube";

interface NotesViewProps {
  record: SavedNoteRecord;
  onToggleActionItem: (recordId: string, actionIndex: number) => void;
}

const PRIORITY_BADGES: Record<"High" | "Medium" | "Low", string> = {
  High: "bg-[#E63946] text-white",
  Medium: "bg-[#E9C46A] text-[#1D1E2C]",
  Low: "bg-[#FAF8F0] text-[#1D1E2C]",
};

export function NotesView({ record, onToggleActionItem }: NotesViewProps) {
  const [copied, setCopied] = useState(false);
  const [showPlayer, setShowPlayer] = useState(false);

  const { notes } = record;
  const styleLabel =
    NOTE_STYLES.find((s) => s.id === record.style)?.label ?? record.style;
  const modelLabel = getGeminiModelLabel(record.model);
  const modeLabel =
    record.usedTranscript === true
      ? "Transcript Mode"
      : record.usedTranscript === false
      ? "Direct Video Mode"
      : null;
  const checkedSet = new Set(record.checkedActionIndices ?? []);

  const markdown = notesToMarkdown(notes, {
    url: record.url,
    style: styleLabel,
    model: record.model,
    usedTranscript: record.usedTranscript,
    createdAt: record.createdAt,
  });

  const handleCopy = async () => {
    await navigator.clipboard.writeText(markdown);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    const slug = notes.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 60);
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${slug || "youtube-notes"}.md`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <article className="flex flex-col gap-6">
      {/* Header + Video Card (Horizontal Split on Desktop) */}
      <div className="section-card">
        <div className="video-header-split">
          <div className="bg-[#1D1E2C] relative aspect-video w-full border-[3px] border-[#1D1E2C] shadow-[3px_3px_0px_#1D1E2C] overflow-hidden">
            {showPlayer ? (
              <iframe
                src={getYouTubeEmbedUrl(record.videoId)}
                title={record.videoTitle ?? notes.title}
                className="absolute inset-0 h-full w-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            ) : (
              <button
                type="button"
                onClick={() => setShowPlayer(true)}
                className="group relative h-full w-full block cursor-pointer"
                aria-label="Play YouTube video"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={getYouTubeThumbnailUrl(record.videoId)}
                  alt={record.videoTitle ?? notes.title}
                  className="h-full w-full object-cover opacity-90 group-hover:opacity-100 transition-opacity"
                />
                <div className="absolute inset-0 bg-black/25 flex items-center justify-center">
                  <span className="flex h-12 w-12 items-center justify-center border-2 border-[#1D1E2C] bg-[#E63946] text-white shadow-[4px_4px_0px_#1D1E2C] group-hover:bg-[#D62839] group-active:translate-x-[3px] group-active:translate-y-[3px] group-active:shadow-[1px_1px_0px_#1D1E2C] transition-[transform,box-shadow,background-color] duration-75">
                    <Play className="h-5 w-5 fill-current ml-0.5" />
                  </span>
                </div>
              </button>
            )}
          </div>

          <div className="min-w-0 flex flex-col justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2.5 text-xs mb-3">
                <span className="pixel-badge bg-[#E63946]! text-white! gap-1">
                  <Sparkles className="h-3 w-3" />
                  {styleLabel}
                </span>
                <span className="pixel-badge bg-[#457B9D]! text-white! text-[11px]!">
                  Generated with {modelLabel}
                  {modeLabel ? ` • ${modeLabel}` : ""}
                </span>
                {record.authorName && (
                  <span className="font-mono text-xs text-[#1D1E2C]/75 truncate max-w-[240px]">
                    {record.authorName}
                  </span>
                )}
              </div>

              <h2 className="pixel-title-lg font-bold text-[#1D1E2C] mb-3">
                {notes.title}
              </h2>

              <p className="pixel-panel-alt pixel-body-copy text-[#1D1E2C] px-4 py-3">
                <span className="pixel-heading font-bold text-[#E63946] mr-2">
                  TL;DR:
                </span>
                {notes.one_line_tldr}
              </p>

              {notes.topics.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-2">
                  {notes.topics.map((topic) => (
                    <span
                      key={topic}
                      className="pixel-badge text-[11px]!"
                    >
                      #{topic}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-4 border-t-2 border-[#1D1E2C]">
              <button
                type="button"
                onClick={handleCopy}
                className="pixel-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#2A9D8F]" />
                    Copied Markdown
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy Markdown
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleDownload}
                className="pixel-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold"
              >
                <Download className="h-3.5 w-3.5" />
                Download .md
              </button>

              <a
                href={record.url}
                target="_blank"
                rel="noreferrer"
                className="pixel-btn-secondary ml-auto inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold pixel-heading"
              >
                Watch on YouTube
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* Overview (Full Right-Column Width) */}
      <section className="section-card">
        <div className="flex items-center gap-3 mb-4 pb-3 border-b-2 border-[#1D1E2C]">
          <span className="flex h-8 w-8 items-center justify-center border-2 border-[#1D1E2C] bg-[#457B9D] text-white shrink-0">
            <BookOpen className="h-4.5 w-4.5" />
          </span>
          <h3 className="pixel-section-title font-bold text-[#1D1E2C]">
            Overview
          </h3>
        </div>
        <p className="pixel-body-copy text-[#1D1E2C]">
          {notes.overview}
        </p>
      </section>

      {/* Structured Key Points (Full Right-Column Width) */}
      {notes.key_points.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center gap-3 px-1 pb-1">
            <span className="flex h-8 w-8 items-center justify-center border-2 border-[#1D1E2C] bg-[#E63946] text-white shadow-[2px_2px_0px_#1D1E2C] shrink-0">
              <ListChecks className="h-4.5 w-4.5" />
            </span>
            <h3 className="pixel-section-title font-bold text-[#1D1E2C]">
              Key Points &amp; Breakdown
            </h3>
          </div>

          <div className="flex flex-col gap-[18px]">
            {notes.key_points.map((section, idx) => (
              <div
                key={`${section.heading}-${idx}`}
                className="section-card"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 mb-2.5">
                  <h4 className="pixel-subsection-title font-bold text-[#1D1E2C] flex items-center gap-2.5">
                    <span className="pixel-badge bg-[#E63946]! text-white! text-xs!">
                      {String(idx + 1).padStart(2, "0")}
                    </span>
                    <span>{section.heading}</span>
                  </h4>
                  {section.timestamp && (
                    <span className="pixel-badge bg-[#E9C46A]! text-[#1D1E2C]! gap-1.5 text-xs! shrink-0">
                      <Clock className="h-3.5 w-3.5" />
                      {section.timestamp}
                    </span>
                  )}
                </div>

                <p className="pixel-body-copy text-[#1D1E2C]/85 mb-4">
                  {section.summary}
                </p>

                {section.bullets.length > 0 && (
                  <ul className="space-y-2.5 border-t-2 border-[#1D1E2C]/20 pt-4">
                    {section.bullets.map((bullet, bIdx) => (
                      <li
                        key={bIdx}
                        className="flex items-start gap-3 pixel-body-copy text-[#1D1E2C]"
                      >
                        <span className="mt-2.5 h-2 w-2 shrink-0 border border-[#1D1E2C] bg-[#E63946]" />
                        <span>{bullet}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Key Takeaways & Action Items (Side-by-Side Balanced Grid on Wide Screens) */}
      <div className="takeaways-actions-grid">
        {notes.key_takeaways.length > 0 && (
          <section className="section-card">
            <div className="flex items-center gap-3 pb-3 border-b-2 border-[#1D1E2C]">
              <span className="flex h-8 w-8 items-center justify-center border-2 border-[#1D1E2C] bg-[#E9C46A] text-[#1D1E2C] shrink-0">
                <Lightbulb className="h-4.5 w-4.5" />
              </span>
              <h3 className="pixel-section-title font-bold text-[#1D1E2C]">
                Key Takeaways
              </h3>
            </div>

            <div className="takeaway-list">
              {notes.key_takeaways.map((takeaway, idx) => (
                <div
                  key={idx}
                  className="pixel-panel-alt p-4 flex items-start gap-3"
                >
                  <span
                    aria-hidden="true"
                    className="mt-1.5 h-2.5 w-2.5 shrink-0 border-2 border-[#1D1E2C] bg-[#E9C46A]"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-mono text-[15px] font-bold text-[#1D1E2C] leading-snug">
                      {takeaway.point}
                    </p>
                    <p className="mt-1.5 font-mono text-sm leading-[1.65] text-[#1D1E2C]/85">
                      {takeaway.detail}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {notes.action_items.length > 0 && (
          <section className="section-card">
            <div className="flex items-center justify-between gap-3 pb-3 border-b-2 border-[#1D1E2C]">
              <div className="flex items-center gap-3">
                <span className="flex h-8 w-8 items-center justify-center border-2 border-[#1D1E2C] bg-[#2A9D8F] text-white shrink-0">
                  <CheckSquare className="h-4.5 w-4.5" />
                </span>
                <h3 className="pixel-section-title font-bold text-[#1D1E2C]">
                  Action Items
                </h3>
              </div>
              <span className="pixel-badge bg-[#2A9D8F]! text-white! text-xs! shrink-0">
                {checkedSet.size}/{notes.action_items.length} done
              </span>
            </div>

            <div className="action-list">
              {notes.action_items.map((action, idx) => {
                const isDone = checkedSet.has(idx);
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => onToggleActionItem(record.id, idx)}
                    aria-pressed={isDone}
                    className={`action-row w-full text-left cursor-pointer font-mono transition-[transform,box-shadow,background-color] duration-75 ${
                      isDone
                        ? "bg-[#2A9D8F]/15! shadow-[2px_2px_0px_#1D1E2C]"
                        : "shadow-[3px_3px_0px_#1D1E2C] hover:bg-white! active:translate-x-[2px] active:translate-y-[2px] active:shadow-[1px_1px_0px_#1D1E2C]"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center border-2 border-[#1D1E2C] ${
                        isDone ? "bg-[#2A9D8F] text-white" : "bg-white"
                      }`}
                    >
                      {isDone && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                    </span>
                    <div className="min-w-0 flex-1 font-mono">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`font-mono text-[15px] font-bold leading-snug ${
                            isDone
                              ? "line-through text-[#1D1E2C]/60"
                              : "text-[#1D1E2C]"
                          }`}
                        >
                          {action.task}
                        </span>
                        <span
                          className={`pixel-heading border-2 border-[#1D1E2C] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                            PRIORITY_BADGES[action.priority]
                          }`}
                        >
                          {action.priority}
                        </span>
                      </div>
                      <p className="mt-1.5 font-mono text-sm text-[#1D1E2C]/85 leading-[1.65]">
                        {action.rationale}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </article>
  );
}
