"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import {
  AlertCircle,
  ArrowRight,
  CheckSquare,
  Clock,
  FileText,
  History,
  KeyRound,
  LayoutGrid,
  Link2,
  Loader2,
  Play,
  Plus,
  Sparkles,
  Trash2,
  Zap,
} from "lucide-react";
import { ApiKeyModal } from "@/components/ApiKeyModal";
import { NotesView } from "@/components/NotesView";
import {
  DEFAULT_GEMINI_MODEL,
  GEMINI_MODELS,
  NOTE_STYLES,
  type GeminiModelId,
  type NoteStyle,
  type SavedNoteRecord,
} from "@/lib/note-schema";
import {
  extractYouTubeVideoId,
  getYouTubeThumbnailUrl,
  toCanonicalYouTubeUrl,
} from "@/lib/youtube";

const HISTORY_STORAGE_KEY = "notetube_ai_history_v1";
const API_KEY_STORAGE_KEY = "notetube_ai_gemini_key_v1";
const SAMPLE_YOUTUBE_URL = "https://www.youtube.com/watch?v=9hE5-98ZeCg";
const STORAGE_CHANGE_EVENT = "notetube-storage-change";

type AppView = "home" | "workspace";

function useLocalStorageValue(key: string): [string | null, (value: string | null) => void] {
  const subscribe = useCallback(
    (onStoreChange: () => void) => {
      const handleStorage = (event: StorageEvent) => {
        if (event.key === null || event.key === key) {
          onStoreChange();
        }
      };
      const handleLocalChange = () => onStoreChange();

      window.addEventListener("storage", handleStorage);
      window.addEventListener(STORAGE_CHANGE_EVENT, handleLocalChange);
      return () => {
        window.removeEventListener("storage", handleStorage);
        window.removeEventListener(STORAGE_CHANGE_EVENT, handleLocalChange);
      };
    },
    [key]
  );

  const getSnapshot = useCallback(() => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }, [key]);

  const value = useSyncExternalStore(subscribe, getSnapshot, () => null);

  const setValue = useCallback(
    (nextValue: string | null) => {
      try {
        if (nextValue === null) {
          localStorage.removeItem(key);
        } else {
          localStorage.setItem(key, nextValue);
        }
        window.dispatchEvent(new Event(STORAGE_CHANGE_EVENT));
      } catch {
        // Ignore storage quota or private-mode errors
      }
    },
    [key]
  );

  return [value, setValue];
}

export default function HomePage() {
  const [view, setView] = useState<AppView>("home");
  const [urlInput, setUrlInput] = useState("");
  const [style, setStyle] = useState<NoteStyle>("comprehensive");
  const [model, setModel] = useState<GeminiModelId>(DEFAULT_GEMINI_MODEL);

  const [storedApiKey, setStoredApiKey] = useLocalStorageValue(API_KEY_STORAGE_KEY);
  const apiKey = storedApiKey ?? "";
  const [hasServerApiKey, setHasServerApiKey] = useState(false);
  const [isKeyModalOpen, setIsKeyModalOpen] = useState(false);

  const [rawHistory, setRawHistory] = useLocalStorageValue(HISTORY_STORAGE_KEY);
  const history = useMemo<SavedNoteRecord[]>(() => {
    if (!rawHistory) return [];
    try {
      const parsed = JSON.parse(rawHistory) as SavedNoteRecord[];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }, [rawHistory]);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(true);

  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [missingKeyError, setMissingKeyError] = useState(false);

  useEffect(() => {
    fetch("/api/notes")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { hasServerApiKey?: boolean } | null) => {
        if (data?.hasServerApiKey) {
          setHasServerApiKey(true);
        }
      })
      .catch(() => {});
  }, []);

  const persistHistory = (next: SavedNoteRecord[]) => {
    setRawHistory(JSON.stringify(next));
  };

  const handleSaveApiKey = (nextKey: string) => {
    setStoredApiKey(nextKey ? nextKey : null);
    setMissingKeyError(false);
  };

  const detectedVideoId = useMemo(
    () => extractYouTubeVideoId(urlInput),
    [urlInput]
  );

  const activeId =
    selectedId === "__new__"
      ? null
      : selectedId && history.some((item) => item.id === selectedId)
      ? selectedId
      : history[0]?.id ?? null;

  const activeRecord = useMemo(
    () => history.find((item) => item.id === activeId) ?? null,
    [history, activeId]
  );

  const isKeyConfigured = Boolean(apiKey.trim()) || hasServerApiKey;

  const runGeneration = async (rawUrl: string) => {
    setErrorMessage(null);
    setMissingKeyError(false);

    const videoId = extractYouTubeVideoId(rawUrl);
    if (!videoId) {
      setErrorMessage(
        "Please paste a valid public YouTube URL (e.g. youtube.com/watch?v=... or youtu.be/...)."
      );
      return;
    }

    setView("workspace");
    setIsGenerating(true);
    try {
      const response = await fetch("/api/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: toCanonicalYouTubeUrl(videoId),
          style,
          model,
          apiKey: apiKey.trim() || undefined,
        }),
      });

      const data = await response.json().catch(() => null);
      if (!response.ok || !data) {
        if (data?.code === "MISSING_API_KEY") {
          setMissingKeyError(true);
        }
        setErrorMessage(
          data?.error ??
            "Failed to generate notes. Please verify the YouTube URL and try again."
        );
        return;
      }

      const newRecord: SavedNoteRecord = {
        id: `${data.videoId}-${Date.now()}`,
        videoId: data.videoId,
        url: data.url,
        videoTitle: data.videoTitle,
        authorName: data.authorName,
        style: data.style,
        model: data.model,
        usedTranscript: data.usedTranscript,
        createdAt: data.createdAt,
        notes: data.notes,
        checkedActionIndices: [],
      };

      const nextHistory = [newRecord, ...history].slice(0, 25);
      persistHistory(nextHistory);
      setSelectedId(newRecord.id);
      setUrlInput("");
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Network error while generating notes."
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    await runGeneration(urlInput);
  };

  const handleOpenWorkspace = (presetUrl?: string) => {
    setErrorMessage(null);
    if (presetUrl) {
      setUrlInput(presetUrl);
      setSelectedId("__new__");
    }
    setView("workspace");
  };

  const handleToggleActionItem = (recordId: string, actionIndex: number) => {
    const next = history.map((item) => {
      if (item.id !== recordId) return item;
      const current = new Set(item.checkedActionIndices ?? []);
      if (current.has(actionIndex)) {
        current.delete(actionIndex);
      } else {
        current.add(actionIndex);
      }
      return {
        ...item,
        checkedActionIndices: Array.from(current),
      };
    });
    persistHistory(next);
  };

  const handleDeleteRecord = (recordId: string) => {
    const next = history.filter((item) => item.id !== recordId);
    persistHistory(next);
    if (selectedId === recordId) {
      setSelectedId(next[0]?.id ?? null);
    }
  };

  const selectedModelMeta = GEMINI_MODELS.find((m) => m.id === model);

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Navigation */}
      <header className="pixel-header sticky top-0 z-30">
        <div className="pixel-header-inner">
          <button
            type="button"
            onClick={() => {
              setErrorMessage(null);
              setView("home");
            }}
            className="flex items-center gap-3.5 text-left cursor-pointer group"
            title="Return to NoteTube AI Home"
          >
            <div className="flex h-10 w-10 items-center justify-center border-2 border-[#1D1E2C] bg-[#E63946] text-white shadow-[3px_3px_0px_#1D1E2C] group-hover:bg-[#D62839] shrink-0">
              <Play className="h-4.5 w-4.5 fill-current ml-0.5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="pixel-heading text-base sm:text-lg font-bold tracking-tight text-white group-hover:text-[#E9C46A] transition-colors">
                  NOTETUBE AI
                </span>
                <span className="pixel-badge bg-[#E9C46A]! text-[#1D1E2C]! text-[10px]! px-2! py-0.5! font-bold">
                  Gemini 4
                </span>
              </div>
              <p className="text-[11px] font-mono text-[#F4F1DE]/80 hidden sm:block mt-0.5">
                YouTube URL to structured pixel-sharp notes
              </p>
            </div>
          </button>

          <nav className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setView(view === "home" ? "workspace" : "home")}
              className={`border-2 border-[#1D1E2C] shadow-[3px_3px_0px_#1D1E2C] active:translate-x-[2px] active:translate-y-[2px] active:shadow-[1px_1px_0px_#1D1E2C] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold cursor-pointer transition-[transform,box-shadow,background-color] duration-75 ${
                view === "workspace"
                  ? "bg-[#E9C46A] text-[#1D1E2C]"
                  : "bg-white text-[#1D1E2C] hover:bg-[#FAF8F0]"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span>{view === "workspace" ? "Home" : "Workspace / Notes"}</span>
            </button>

            {history.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  if (view === "home") {
                    setShowHistory(true);
                    setView("workspace");
                  } else {
                    setShowHistory((v) => !v);
                  }
                }}
                className="pixel-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold"
              >
                <History className="h-3.5 w-3.5" />
                <span>Saved ({history.length})</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsKeyModalOpen(true)}
              className="pixel-btn-secondary inline-flex items-center gap-2 px-3 py-1.5 text-xs font-bold"
            >
              <span
                className={`h-2.5 w-2.5 border border-[#1D1E2C] ${
                  isKeyConfigured ? "bg-[#2A9D8F]" : "bg-[#E9C46A]"
                }`}
              />
              <KeyRound className="h-3.5 w-3.5" />
              <span>{isKeyConfigured ? "API Key Ready" : "Set API Key"}</span>
            </button>
          </nav>
        </div>
      </header>

      <div className="pixel-workspace flex-1">
        {view === "home" ? (
          /* Landing / Home Page View */
          <div className="space-y-8">
            <section className="pixel-panel p-6 sm:p-10">
              <div className="max-w-3xl space-y-5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="pixel-badge bg-[#457B9D]! text-white! font-bold">
                    TRANSCRIPT-FIRST ENGINE
                  </span>
                  <span className="pixel-badge bg-[#2A9D8F]! text-white! font-bold">
                    AUTO MODEL FALLBACK
                  </span>
                </div>

                <h1 className="pixel-title-lg font-bold text-[#1D1E2C]">
                  TURN ANY YOUTUBE VIDEO INTO PIXEL-SHARP NOTES
                </h1>

                <p className="pixel-body-copy text-[#1D1E2C]/85 max-w-2xl">
                  Extract captions first for fast, low-token generation with
                  automatic Gemini fallback, jumpable timestamps, structured
                  takeaways, and exportable Markdown checklists.
                </p>
              </div>

              {/* Quick Paste Bar on Landing Page */}
              <form onSubmit={handleGenerate} className="mt-7 space-y-4">
                <div className="flex flex-col sm:flex-row gap-3">
                  <div className="relative flex-1">
                    <Link2 className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#1D1E2C]/65" />
                    <input
                      type="url"
                      value={urlInput}
                      onChange={(e) => {
                        setUrlInput(e.target.value);
                        if (errorMessage) setErrorMessage(null);
                      }}
                      placeholder="Paste a YouTube URL to jump straight into notes..."
                      className="pixel-input w-full pl-10 pr-4 py-3.5 text-sm text-[#1D1E2C] placeholder:text-[#1D1E2C]/45 focus:outline-none focus:bg-[#FAF8F0]"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={!urlInput.trim()}
                    className="pixel-btn inline-flex items-center justify-center gap-2 px-6 py-3.5 text-xs sm:text-sm font-bold disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
                  >
                    <Sparkles className="h-4 w-4" />
                    Generate Notes
                  </button>
                </div>

                {detectedVideoId && (
                  <div className="pixel-panel-alt flex items-center gap-3.5 p-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={getYouTubeThumbnailUrl(detectedVideoId)}
                      alt="Detected YouTube video thumbnail"
                      className="h-14 w-24 border-2 border-[#1D1E2C] object-cover bg-white shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="pixel-heading text-xs font-bold text-[#1D1E2C]">
                        Video detected — ready to generate
                      </p>
                      <p className="text-xs font-mono text-[#457B9D] truncate mt-0.5">
                        {toCanonicalYouTubeUrl(detectedVideoId)}
                      </p>
                    </div>
                  </div>
                )}

                {errorMessage && (
                  <div className="flex flex-wrap items-center justify-between gap-3 border-2 border-[#1D1E2C] bg-[#E63946]/12 shadow-[3px_3px_0px_#1D1E2C] px-4 py-3 text-xs sm:text-sm text-[#1D1E2C]">
                    <div className="flex items-start gap-2.5">
                      <AlertCircle className="h-4.5 w-4.5 shrink-0 mt-0.5 text-[#E63946]" />
                      <span className="font-mono">{errorMessage}</span>
                    </div>
                  </div>
                )}
              </form>

              <div className="mt-6 pt-6 border-t-2 border-[#1D1E2C]/20 flex flex-wrap items-center gap-3.5">
                <button
                  type="button"
                  onClick={() => handleOpenWorkspace()}
                  className="pixel-btn inline-flex items-center gap-2 px-5 py-3 text-xs sm:text-sm font-bold"
                >
                  <span>Start Making Notes</span>
                  <ArrowRight className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={() => handleOpenWorkspace(SAMPLE_YOUTUBE_URL)}
                  className="pixel-btn-secondary inline-flex items-center gap-2 px-5 py-3 text-xs sm:text-sm font-bold bg-[#FAF8F0]!"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>Try Sample Video</span>
                </button>

                {history.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedId(history[0].id);
                      setShowHistory(true);
                      setView("workspace");
                    }}
                    className="pixel-btn-secondary inline-flex items-center gap-2 px-4 py-3 text-xs sm:text-sm font-bold"
                  >
                    <FileText className="h-4 w-4" />
                    <span>Open Saved Notes ({history.length})</span>
                  </button>
                )}
              </div>
            </section>

            {/* 3 Feature Pixel Cards */}
            <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="pixel-panel p-6 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-center gap-3 mb-4">
                    <span className="flex h-10 w-10 items-center justify-center border-2 border-[#1D1E2C] bg-[#457B9D] text-white shadow-[2px_2px_0px_#1D1E2C] shrink-0">
                      <Zap className="h-5 w-5" />
                    </span>
                    <h2 className="pixel-subsection-title font-bold text-[#1D1E2C]">
                      FAST TRANSCRIPTS
                    </h2>
                  </div>
                  <p className="pixel-body-copy text-[#1D1E2C]/85">
                    Pulls captions first to cut token usage and speed up note
                    generation, with smart direct-video and multi-model fallback.
                  </p>
                </div>
              </div>

              <div className="pixel-panel p-6 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-center gap-3 mb-4">
                    <span className="flex h-10 w-10 items-center justify-center border-2 border-[#1D1E2C] bg-[#E9C46A] text-[#1D1E2C] shadow-[2px_2px_0px_#1D1E2C] shrink-0">
                      <Clock className="h-5 w-5" />
                    </span>
                    <h2 className="pixel-subsection-title font-bold text-[#1D1E2C]">
                      TIMESTAMPS &amp; FORMATS
                    </h2>
                  </div>
                  <p className="pixel-body-copy text-[#1D1E2C]/85">
                    Switch between Study Notes, Executive Brief, How-To Guide,
                    and Quick Highlights with jumpable timestamps.
                  </p>
                </div>
              </div>

              <div className="pixel-panel p-6 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-center gap-3 mb-4">
                    <span className="flex h-10 w-10 items-center justify-center border-2 border-[#1D1E2C] bg-[#2A9D8F] text-white shadow-[2px_2px_0px_#1D1E2C] shrink-0">
                      <CheckSquare className="h-5 w-5" />
                    </span>
                    <h2 className="pixel-subsection-title font-bold text-[#1D1E2C]">
                      ACTIONABLE CHECKLIST
                    </h2>
                  </div>
                  <p className="pixel-body-copy text-[#1D1E2C]/85">
                    Turns long videos into clear takeaways, topic tags, and
                    checkable action items exportable as{" "}
                    <code className="font-bold">.md</code>.
                  </p>
                </div>
              </div>
            </section>
          </div>
        ) : (
          /* Workspace / Generator View */
          <div
            className={
              history.length > 0 && showHistory
                ? "workspace-layout"
                : "workspace-layout-single"
            }
          >
            {/* Saved Notes History Left Sidebar */}
            {history.length > 0 && showHistory && (
              <aside className="recent-notes-sidebar">
                <div className="flex items-center justify-between gap-2 pb-3 mb-3.5 border-b-2 border-[#1D1E2C]">
                  <h2 className="text-sm font-bold uppercase tracking-wider text-[#1D1E2C]">
                    RECENT NOTES
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedId("__new__");
                      setErrorMessage(null);
                    }}
                    className="pixel-btn-secondary inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold"
                  >
                    <Plus className="h-3 w-3" />
                    New
                  </button>
                </div>

                <div className="space-y-2.5 max-h-[65vh] overflow-y-auto pr-1">
                  {history.map((item) => {
                    const isActive = item.id === activeId;
                    return (
                      <div
                        key={item.id}
                        className={`group flex items-start gap-2.5 border-2 p-2.5 transition-colors ${
                          isActive
                            ? "border-[#1D1E2C] border-l-4 border-l-[#E63946] bg-white shadow-[3px_3px_0px_#1D1E2C]"
                            : "border-transparent hover:border-[#1D1E2C] hover:bg-white"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedId(item.id)}
                          className="flex flex-1 items-start gap-2.5 text-left min-w-0 cursor-pointer font-mono"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={getYouTubeThumbnailUrl(item.videoId)}
                            alt=""
                            className="h-11 w-16 shrink-0 object-cover border-2 border-[#1D1E2C] bg-[#FAF8F0]"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="font-mono text-xs font-bold text-[#1D1E2C] line-clamp-2 leading-relaxed">
                              {item.notes.title}
                            </p>
                            <p className="mt-1 font-mono text-[11px] text-[#1D1E2C]/65">
                              {new Date(item.createdAt).toLocaleDateString()}
                            </p>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteRecord(item.id)}
                          className="opacity-0 group-hover:opacity-100 focus:opacity-100 border border-transparent hover:border-[#1D1E2C] hover:bg-[#E63946] hover:text-white p-1 text-[#1D1E2C]/60 transition cursor-pointer shrink-0"
                          aria-label={`Delete ${item.notes.title}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </aside>
            )}

            {/* Main Wide Generator & Notes Column */}
            <main className="notes-main-column">
              {/* URL Input & Controls Card */}
              <section className="section-card">
                <div className="mb-5">
                  <h1 className="pixel-title-lg font-bold text-[#1D1E2C] mb-3">
                    Turn any YouTube video into structured notes
                  </h1>
                  <p className="pixel-body-copy text-[#1D1E2C]/80">
                    Paste a public YouTube link — extracts transcripts first for
                    fast, low-token notes with automatic model fallback.
                  </p>
                </div>

                <form onSubmit={handleGenerate} className="space-y-5">
                  <div className="flex flex-col sm:flex-row gap-3">
                    <div className="relative flex-1">
                      <Link2 className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#1D1E2C]/65" />
                      <input
                        type="url"
                        value={urlInput}
                        onChange={(e) => {
                          setUrlInput(e.target.value);
                          if (errorMessage) setErrorMessage(null);
                        }}
                        placeholder="https://www.youtube.com/watch?v=..."
                        className="pixel-input w-full pl-10 pr-28 py-3.5 text-sm text-[#1D1E2C] placeholder:text-[#1D1E2C]/45 focus:outline-none focus:bg-[#FAF8F0]"
                        disabled={isGenerating}
                      />
                      {!urlInput && (
                        <button
                          type="button"
                          onClick={() => setUrlInput(SAMPLE_YOUTUBE_URL)}
                          className="pixel-btn-secondary absolute right-2 top-1/2 -translate-y-1/2 px-2.5 py-1 text-[10px] font-bold"
                        >
                          Try sample
                        </button>
                      )}
                    </div>

                    <button
                      type="submit"
                      disabled={isGenerating || !urlInput.trim()}
                      className="pixel-btn inline-flex items-center justify-center gap-2 px-6 py-3.5 text-xs sm:text-sm font-bold disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
                    >
                      {isGenerating ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Analyzing...
                        </>
                      ) : (
                        <>
                          <Sparkles className="h-4 w-4" />
                          Generate Notes
                        </>
                      )}
                    </button>
                  </div>

                  {/* Live Video Thumbnail Preview when URL is pasted */}
                  {detectedVideoId && (
                    <div className="pixel-panel-alt flex items-center gap-3.5 p-3">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={getYouTubeThumbnailUrl(detectedVideoId)}
                        alt="Detected YouTube video thumbnail"
                        className="h-14 w-24 border-2 border-[#1D1E2C] object-cover bg-white shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="pixel-heading text-xs font-bold text-[#1D1E2C]">
                          YouTube video ready
                        </p>
                        <p className="text-xs font-mono text-[#457B9D] truncate mt-0.5">
                          {toCanonicalYouTubeUrl(detectedVideoId)}
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Note Style & Model Controls */}
                  <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 pt-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      {NOTE_STYLES.map((item) => {
                        const active = style === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => setStyle(item.id)}
                            title={item.description}
                            disabled={isGenerating}
                            className={`border-2 border-[#1D1E2C] px-3.5 py-2 text-xs font-bold cursor-pointer transition-[transform,box-shadow,background-color] duration-75 ${
                              active
                                ? "bg-[#E63946] text-white shadow-[3px_3px_0px_#1D1E2C]"
                                : "bg-white text-[#1D1E2C] hover:bg-[#FAF8F0] shadow-[2px_2px_0px_#1D1E2C] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none"
                            }`}
                          >
                            {item.label}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <label
                        htmlFor="gemini-model-select"
                        className="pixel-heading text-xs font-bold text-[#1D1E2C] shrink-0"
                      >
                        Model:
                      </label>
                      <select
                        id="gemini-model-select"
                        value={model}
                        onChange={(e) => setModel(e.target.value as GeminiModelId)}
                        disabled={isGenerating}
                        className="pixel-select px-3 py-2 text-xs font-bold text-[#1D1E2C] focus:outline-none cursor-pointer"
                      >
                        {GEMINI_MODELS.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.label} ({m.badge}
                            {m.requiresPaidTier ? " • Requires Paid Tier" : ""})
                          </option>
                        ))}
                      </select>
                      {selectedModelMeta?.requiresPaidTier && (
                        <span
                          title="Gemini 4 Neon has 0 free-tier RPM and requires Pay-As-You-Go billing. If unavailable, requests will automatically fall back to free-tier models."
                          className="pixel-badge bg-[#E9C46A]! text-[#1D1E2C]! text-[11px] font-bold"
                        >
                          Requires Paid Tier
                        </span>
                      )}
                    </div>
                  </div>
                </form>

                {errorMessage && (
                  <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-2 border-[#1D1E2C] bg-[#E63946]/12 shadow-[3px_3px_0px_#1D1E2C] px-4 py-3.5 text-xs sm:text-sm text-[#1D1E2C]">
                    <div className="flex items-start gap-2.5">
                      <AlertCircle className="h-4.5 w-4.5 shrink-0 mt-0.5 text-[#E63946]" />
                      <span className="font-mono leading-relaxed">
                        {errorMessage}
                      </span>
                    </div>
                    {missingKeyError && (
                      <button
                        type="button"
                        onClick={() => setIsKeyModalOpen(true)}
                        className="pixel-btn px-3 py-1.5 text-xs font-bold"
                      >
                        Add API Key
                      </button>
                    )}
                  </div>
                )}
              </section>

              {/* Loading Skeleton */}
              {isGenerating && (
                <div className="pixel-card-spacious p-10 text-center space-y-4">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center border-2 border-[#1D1E2C] bg-[#E9C46A] shadow-[3px_3px_0px_#1D1E2C]">
                    <Loader2 className="h-6 w-6 animate-spin text-[#1D1E2C]" />
                  </div>
                  <div>
                    <p className="pixel-section-title font-bold text-[#1D1E2C]">
                      Extracting transcript &amp; building notes...
                    </p>
                    <p className="pixel-body-copy text-[#1D1E2C]/75 mt-2">
                      Usually finishes in a few seconds with transcript mode.
                    </p>
                  </div>
                </div>
              )}

              {/* Active Note Result */}
              {!isGenerating && activeRecord && (
                <NotesView
                  record={activeRecord}
                  onToggleActionItem={handleToggleActionItem}
                />
              )}

              {/* Empty State */}
              {!isGenerating && !activeRecord && (
                <div className="pixel-panel-alt p-10 text-center">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center border-2 border-[#1D1E2C] bg-[#E9C46A] text-[#1D1E2C] shadow-[3px_3px_0px_#1D1E2C] mb-4">
                    <Sparkles className="h-6 w-6" />
                  </div>
                  <h2 className="pixel-section-title font-bold text-[#1D1E2C]">
                    Ready when you are
                  </h2>
                  <p className="mt-2 pixel-body-copy text-[#1D1E2C]/80 max-w-md mx-auto">
                    Paste any public YouTube link above—lectures, tutorials,
                    podcasts, or product demos—to generate clean, exportable
                    notes.
                  </p>
                </div>
              )}
            </main>
          </div>
        )}
      </div>

      <ApiKeyModal
        key={`${isKeyModalOpen}-${apiKey}`}
        isOpen={isKeyModalOpen}
        onClose={() => setIsKeyModalOpen(false)}
        apiKey={apiKey}
        onSave={handleSaveApiKey}
        hasServerApiKey={hasServerApiKey}
      />
    </div>
  );
}
