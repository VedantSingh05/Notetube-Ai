"use client";

import { useState } from "react";
import { CheckCircle2, ExternalLink, KeyRound, X } from "lucide-react";

interface ApiKeyModalProps {
  isOpen: boolean;
  onClose: () => void;
  apiKey: string;
  onSave: (key: string) => void;
  hasServerApiKey: boolean;
}

export function ApiKeyModal({
  isOpen,
  onClose,
  apiKey,
  onSave,
  hasServerApiKey,
}: ApiKeyModalProps) {
  const [draft, setDraft] = useState(apiKey);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(draft.trim());
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1D1E2C]/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="api-key-modal-title"
    >
      <div className="pixel-panel w-full max-w-md p-6">
        <div className="flex items-start justify-between gap-4 pb-3 border-b-2 border-[#1D1E2C]">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center border-2 border-[#1D1E2C] bg-[#E9C46A] text-[#1D1E2C] shadow-[2px_2px_0px_#1D1E2C]">
              <KeyRound className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2
                id="api-key-modal-title"
                className="text-base font-bold text-[#1D1E2C]"
              >
                Gemini API Key
              </h2>
              <p className="font-mono text-xs text-[#1D1E2C]/75">
                Stored locally in your browser
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="pixel-btn-secondary p-1.5 text-[#1D1E2C]"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {hasServerApiKey && (
          <div className="mt-4 flex items-start gap-2.5 border-2 border-[#1D1E2C] bg-[#2A9D8F]/15 px-3 py-2.5 text-xs font-mono text-[#1D1E2C]">
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-[#2A9D8F]" />
            <span>
              A server key (<code className="font-bold">GEMINI_API_KEY</code>) is
              already configured. You can leave this blank or enter a personal
              key to override it.
            </span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="gemini-api-key-input"
              className="pixel-heading block text-xs font-bold text-[#1D1E2C] mb-1.5"
            >
              API Key
            </label>
            <input
              id="gemini-api-key-input"
              type="password"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="AIza..."
              className="pixel-input w-full px-3.5 py-2.5 text-sm text-[#1D1E2C] placeholder:text-[#1D1E2C]/45 focus:outline-none focus:bg-[#FAF8F0]"
            />
            <a
              href="https://aistudio.google.com/apikey"
              target="_blank"
              rel="noreferrer"
              className="mt-2.5 inline-flex items-center gap-1 font-mono text-xs font-bold text-[#457B9D] hover:underline"
            >
              Get a Gemini API key from Google AI Studio
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t-2 border-[#1D1E2C]">
            {draft && (
              <button
                type="button"
                onClick={() => {
                  setDraft("");
                  onSave("");
                  onClose();
                }}
                className="pixel-btn-secondary mr-auto px-3 py-2 text-xs font-bold"
              >
                Clear Key
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="pixel-btn-secondary px-3.5 py-2 text-xs font-bold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="pixel-btn px-4 py-2 text-xs font-bold"
            >
              Save Key
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
