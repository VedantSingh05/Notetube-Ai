import {
  YoutubeTranscript,
  YoutubeTranscriptNotAvailableLanguageError,
  type TranscriptResponse,
} from "youtube-transcript";

function formatTimestamp(totalSeconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safeSeconds / 3600);
  const mins = Math.floor((safeSeconds % 3600) / 60);
  const secs = safeSeconds % 60;

  if (hours > 0) {
    return `[${hours}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}]`;
  }
  return `[${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}]`;
}

/**
 * youtube-transcript returns `offset` and `duration` in milliseconds for srv3 XML
 * and in seconds for classic XML. Average caption duration > 100 reliably identifies ms.
 */
function usesMillisecondOffsets(items: TranscriptResponse[]): boolean {
  if (items.length === 0) return true;
  const totalDuration = items.reduce((sum, item) => sum + (item.duration || 0), 0);
  const avgDuration = totalDuration / items.length;
  return avgDuration > 100;
}

/**
 * Fetches and formats a YouTube video's transcript with [MM:SS] timestamps.
 * Prefers English captions when available, falling back to the default track.
 * Returns null if captions are disabled or unavailable so callers can fall back to direct video input.
 */
export async function getFormattedTranscript(
  youtubeUrlOrId: string
): Promise<string | null> {
  try {
    let items: TranscriptResponse[];
    try {
      items = await YoutubeTranscript.fetchTranscript(youtubeUrlOrId, {
        lang: "en",
      });
    } catch (err) {
      if (err instanceof YoutubeTranscriptNotAvailableLanguageError) {
        items = await YoutubeTranscript.fetchTranscript(youtubeUrlOrId);
      } else {
        throw err;
      }
    }

    if (!items || items.length === 0) {
      return null;
    }

    const isMs = usesMillisecondOffsets(items);
    const lines: string[] = [];

    for (const item of items) {
      const cleanedText = item.text.replace(/\s+/g, " ").trim();
      if (!cleanedText) continue;

      const seconds = isMs ? item.offset / 1000 : item.offset;
      lines.push(`${formatTimestamp(seconds)} ${cleanedText}`);
    }

    return lines.length > 0 ? lines.join("\n") : null;
  } catch (error) {
    console.warn(
      "Transcript unavailable, falling back to direct video input:",
      error instanceof Error ? error.message : error
    );
    return null;
  }
}
