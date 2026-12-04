# NoteTube AI — Architecture, Fixes & Implementation Guide

## Overview
**NoteTube AI** converts public YouTube videos into structured notes (Study Notes, Executive Brief, How-To Guide, and Quick Highlights) using the Gemini API.

This document outlines the root causes behind the video analysis errors (`429 Rate Limit` and `503 High Demand`) and provides complete, step-by-step code and architectural fixes to make the application reliable, fast, and free-tier friendly.

---

## 1. Root Cause Analysis

### A. `429 Rate Limit Exceeded` on `gemini-4-neon`
- **Error:** `429 Rate limit exceeded for model gemini-4-neon (limit: 0 input tokens per minute on Free Tier).`
- **Cause:** On the Google AI Studio Free Tier, heavier models like `gemini-4-neon` have a quota of **0 RPM / 0 TPM** (requests/tokens per minute). Every request sent to `gemini-4-neon` without a linked billing account fails immediately.

### B. `503 High Demand` on `gemini-4-hydrogen`
- **Error:** `503 gemini-4-hydrogen is currently experiencing high demand, spikes in demand are usually temporary.`
- **Cause:** Transient server-side load spikes on a single model endpoint, compounded by sending large raw video payloads without automatic model fallback or retry logic.

### C. High Token Consumption from Direct Video URLs
- **Cause:** Passing raw YouTube URLs directly to Gemini forces the model to process video frames and audio tracks. A single 20–30 minute video consumes tens of thousands of input tokens, rapidly exhausting the Free Tier's 250K TPM / 20 RPD (Requests Per Day) limits and increasing latency.

---

## 2. Recommended Fixes & Upgrades

### Fix 1: Switch Default Model & Add Multi-Model Fallback
Update your default model selection and implement automatic fallback across models when `429` (quota/rate limit) or `503` (temporary high demand) errors occur.

#### Recommended Fallback Order (Free Tier Friendly)
1. **`gemini-4-hydrogen`** (Balanced — primary choice, 5 RPM / 250K TPM / 20 RPD on Free Tier)
2. **`gemini-3.8-flash`** or **`gemini-3.5-flash-lite`** (Fast & reliable fallback with higher daily limits — up to 500 RPD on Flash Lite)
3. **`gemini-4-neon`** (Deep — reserve for Pay-As-You-Go billing tiers)

*(Note: Check your active quota limits anytime in [Google AI Studio Rate Limits](https://aistudio.google.com/rate-limit).)*

---

### Fix 2: Fetch YouTube Transcripts Instead of Raw Video (Architecture Upgrade)
Instead of sending raw video URLs to Gemini, extract the video's text transcript on your backend first and send only the text to Gemini.

#### Why This Matters
- **~95% fewer tokens:** A 30-minute video transcript is ~4,000–6,000 tokens instead of 100,000+ multimodal tokens.
- **Faster generation:** Text-only prompts complete in 2–4 seconds.
- **Timestamp support:** You can preserve `[MM:SS]` timestamps from the transcript so users can jump to exact moments in the video.
- **Smart fallback:** Only fall back to passing the direct YouTube URL to Gemini if a video has captions/transcripts disabled.

#### Option A: Python Backend (`youtube-transcript-api`)

**Install dependency:**
```bash
pip install youtube-transcript-api google-genai
```

**Implementation (`transcript_service.py`):**
```python
import re
from youtube_transcript_api import YouTubeTranscriptApi
from youtube_transcript_api._errors import TranscriptsDisabled, NoTranscriptFound

def extract_video_id(youtube_url: str) -> str:
    patterns = [
        r"(?:v=|\/)([0-9A-Za-z_-]{11}).*",
        r"(?:youtu\.be\/)([0-9A-Za-z_-]{11})"
    ]
    for pattern in patterns:
        match = re.search(pattern, youtube_url)
        if match:
            return match.group(1)
    raise ValueError("Invalid YouTube URL")

def get_formatted_transcript(youtube_url: str) -> str | None:
    """Fetches transcript with timestamps. Returns None if unavailable."""
    video_id = extract_video_id(youtube_url)
    try:
        ytt_api = YouTubeTranscriptApi()
        transcript = ytt_api.fetch(video_id)
        lines = []
        for entry in transcript:
            minutes = int(entry.start // 60)
            seconds = int(entry.start % 60)
            lines.append(f"[{minutes:02d}:{seconds:02d}] {entry.text}")
        return "\n".join(lines)
    except (TranscriptsDisabled, NoTranscriptFound):
        return None
```

#### Option B: Node.js / TypeScript Backend (`youtube-transcript`)

**Install dependency:**
```bash
npm install youtube-transcript @google/genai
```

**Implementation (`transcriptService.ts`):**
```typescript
import { YoutubeTranscript } from 'youtube-transcript';

export async function getFormattedTranscript(youtubeUrl: string): Promise<string | null> {
  try {
    const items = await YoutubeTranscript.fetchTranscript(youtubeUrl);
    if (!items || items.length === 0) return null;

    return items
      .map((item) => {
        const totalSeconds = Math.floor(item.offset / 1000);
        const mins = String(Math.floor(totalSeconds / 60)).padStart(2, '0');
        const secs = String(totalSeconds % 60).padStart(2, '0');
        return `[${mins}:${secs}] ${item.text}`;
      })
      .join('\n');
  } catch (error) {
    // Transcripts disabled or unavailable — caller can fallback to video URL
    console.warn('Transcript unavailable, falling back to direct video input:', error);
    return null;
  }
}
```

---

### Fix 3: Resilient API Wrapper with Automatic Model Fallback & Clean Error Handling
Wrap your Gemini API call so that `429` (rate limit) and `503` (high demand) errors automatically retry on a backup model before surfacing a clean, human-readable error message to the UI.

#### TypeScript / JavaScript Implementation (`geminiService.ts`)
```typescript
import { GoogleGenAI } from '@google/genai';
import { getFormattedTranscript } from './transcriptService';

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

const MODEL_FALLBACK_CHAIN = [
  'gemini-4-hydrogen',
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite',
];

export type NoteFormat = 'Study Notes' | 'Executive Brief' | 'How-To Guide' | 'Quick Highlights';

function buildPrompt(format: NoteFormat, transcript: string | null): string {
  const baseInstruction = `Generate structured "${format}" from the provided YouTube content.
Include:
1. High-level Overview
2. Key Points (with [MM:SS] timestamps where applicable)
3. Core Takeaways
4. Actionable Next Steps
Format output in clean Markdown.`;

  if (transcript) {
    return `${baseInstruction}\n\n--- VIDEO TRANSCRIPT ---\n${transcript}`;
  }
  return baseInstruction;
}

export async function generateVideoNotes(
  youtubeUrl: string,
  preferredModel: string,
  format: NoteFormat
) {
  const transcript = await getFormattedTranscript(youtubeUrl);
  const prompt = buildPrompt(format, transcript);

  // Build ordered list starting with user's selected model
  const modelsToTry = [
    preferredModel,
    ...MODEL_FALLBACK_CHAIN.filter((m) => m !== preferredModel),
  ];

  let lastError: any = null;

  for (const model of modelsToTry) {
    try {
      const contents = transcript
        ? prompt
        : [
            { text: prompt },
            { fileData: { fileUri: youtubeUrl, mimeType: 'video/mp4' } },
          ];

      const response = await ai.models.generateContent({
        model,
        contents,
      });

      return {
        notes: response.text,
        modelUsed: model,
        usedTranscript: Boolean(transcript),
      };
    } catch (err: any) {
      lastError = err;
      const status = err?.status || err?.code;
      const msg = String(err?.message || '');

      const isRetryable =
        status === 429 ||
        status === 503 ||
        msg.includes('429') ||
        msg.includes('503') ||
        msg.includes('Rate limit') ||
        msg.includes('high demand');

      if (isRetryable) {
        console.warn(`Model ${model} unavailable (${status}). Trying next model...`);
        continue;
      }

      // Non-retryable error (e.g., invalid URL, private video, bad API key)
      throw formatUserFriendlyError(err);
    }
  }

  throw formatUserFriendlyError(lastError);
}

function formatUserFriendlyError(err: any): Error {
  const msg = String(err?.message || '');

  if (msg.includes('429') || msg.includes('Rate limit') || msg.includes('limit: 0')) {
    return new Error(
      'This model is not available on your current API tier or rate limit was reached. Try switching to Gemini 4 Hydrogen or Gemini 3.5 Flash Lite.'
    );
  }
  if (msg.includes('503') || msg.includes('high demand')) {
    return new Error(
      'Gemini servers are experiencing temporary high demand. Please wait a few seconds and try again.'
    );
  }
  if (msg.includes('403') || msg.includes('PERMISSION_DENIED')) {
    return new Error(
      'Unable to access this video. Ensure the YouTube video is public and not age- or region-restricted.'
    );
  }
  return new Error('Failed to analyze the video. Please verify the YouTube URL and try again.');
}
```

---

### Fix 4: Frontend UI & UX Improvements
1. **Default Model Selection:** Set the initial state of the model dropdown to `gemini-4-hydrogen` instead of `gemini-4-neon`. Add a badge or tooltip next to `Gemini 4 Neon (Deep)` noting `(Requires Paid Tier)`.
2. **Display Active Metadata:** Show a subtle status pill in the output header indicating which model generated the notes and whether transcript mode was used (e.g., `Generated with Gemini 4 Hydrogen • Transcript Mode`).
3. **Graceful Error Banner:** Render `error.message` directly from the formatted error handler above instead of dumping raw JSON/API stack traces.
4. **Export Options:** Add buttons to copy Markdown to clipboard or download the generated notes directly as a `.md` file.

---

## 3. Optional: Enabling Pay-As-You-Go Billing
If you want unrestricted access to `gemini-4-neon` and higher RPM/RPD quotas:
1. Open [Google AI Studio Rate Limits](https://aistudio.google.com/rate-limit).
2. Click **Set up billing** in the top banner.
3. Link an active Google Cloud Billing account to your project (`Default Gemini Project`).

---

## 4. Implementation Checklist
- [ ] Change default model in frontend state from `gemini-4-neon` to `gemini-4-hydrogen`.
- [ ] Install `youtube-transcript` (Node.js) or `youtube-transcript-api` (Python) on the backend.
- [ ] Implement transcript extraction with `[MM:SS]` timestamps and direct-URL fallback.
- [ ] Add the `MODEL_FALLBACK_CHAIN` retry loop to handle `429` and `503` responses automatically.
- [ ] Replace raw API error strings with user-friendly error messages in the UI.
