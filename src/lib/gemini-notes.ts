import { GoogleGenAI } from "@google/genai";
import {
  MODEL_FALLBACK_CHAIN,
  VideoNotesSchema,
  videoNotesJsonSchema,
  type GeminiModelId,
  type NoteStyle,
  type VideoNotes,
} from "@/lib/note-schema";
import { getFormattedTranscript } from "@/lib/transcript";

export interface VideoMetadata {
  title?: string;
  author_name?: string;
}

export interface GenerateNotesResult {
  notes: VideoNotes;
  modelUsed: GeminiModelId;
  usedTranscript: boolean;
}

export class GeminiNoteError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "GeminiNoteError";
    this.status = status;
  }
}

const STYLE_INSTRUCTIONS: Record<NoteStyle, string> = {
  comprehensive:
    "Create thorough, well-structured study notes. Break the video into clear chronological or thematic sections with specific details, examples, and definitions, plus high-value takeaways and practical action items.",
  executive:
    "Create a crisp executive brief. Focus on strategic thesis, key arguments, evidence, trade-offs, and high-impact decisions/action items while cutting fluff.",
  tutorial:
    "Create a practical step-by-step how-to guide. Highlight prerequisites, tools/commands mentioned, ordered workflow steps in key_points, pitfalls to avoid in key_takeaways, and hands-on practice tasks in action_items.",
  highlights:
    "Create fast-to-scan highlight notes. Keep sections tight and punchy with crisp bullets, memorable takeaways, and immediate next steps.",
};

function buildPrompts(
  style: NoteStyle,
  metadata: VideoMetadata,
  transcript: string | null
): { systemInstruction: string; userPrompt: string } {
  const sourceNoun = transcript ? "YouTube video transcript" : "YouTube video";

  const systemInstruction = [
    `You are an expert note-taker and educator who analyzes ${sourceNoun}s carefully and turns them into accurate, structured, high-signal notes.`,
    "Always ground every point in what is actually spoken, shown, or demonstrated in the source. Never invent timestamps or details not present in the video.",
    "Format timestamps as MM:SS or H:MM:SS when identifiable; otherwise use an empty string.",
    STYLE_INSTRUCTIONS[style],
  ].join(" ");

  const promptLines = [
    transcript
      ? "Analyze the following timestamped YouTube transcript and produce structured notes matching the requested JSON schema. Preserve accurate [MM:SS] or [H:MM:SS] section timestamps from the transcript."
      : "Watch and analyze this YouTube video and produce structured notes matching the requested JSON schema.",
    metadata.title ? `Video title: "${metadata.title}"` : "",
    metadata.author_name ? `Channel: "${metadata.author_name}"` : "",
    "Include:",
    "1. A clear title and one-line TL;DR",
    "2. A concise overview paragraph",
    "3. 3-6 topic tags",
    "4. Structured key_points sections with concrete bullets and timestamps",
    "5. High-signal key_takeaways",
    "6. Practical action_items with priority levels",
  ].filter(Boolean);

  if (transcript) {
    promptLines.push("", "--- VIDEO TRANSCRIPT ---", transcript);
  }

  return {
    systemInstruction,
    userPrompt: promptLines.join("\n"),
  };
}

function getErrorStatus(err: unknown): number | undefined {
  if (!err || typeof err !== "object") return undefined;
  const candidate = err as { status?: unknown; statusCode?: unknown; code?: unknown };
  for (const val of [candidate.status, candidate.statusCode, candidate.code]) {
    if (typeof val === "number") return val;
    if (typeof val === "string" && /^\d+$/.test(val)) return Number(val);
  }
  return undefined;
}

function getErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === "string") return err;
  return "";
}

function isRetryableModelError(err: unknown): boolean {
  const status = getErrorStatus(err);
  const msg = getErrorMessage(err);

  return (
    status === 429 ||
    status === 503 ||
    /429|503|rate limit|high demand|limit:\s*0|resource_exhausted|unavailable/i.test(
      msg
    )
  );
}

export function formatUserFriendlyError(err: unknown): GeminiNoteError {
  if (err instanceof GeminiNoteError) {
    return err;
  }

  const status = getErrorStatus(err);
  const msg = getErrorMessage(err);

  if (
    status === 401 ||
    /401|unauthenticated|api key not valid|invalid api key/i.test(msg)
  ) {
    return new GeminiNoteError(
      "Gemini API authentication failed. Please check that your API key is valid.",
      401
    );
  }

  if (
    status === 429 ||
    /429|rate limit|limit:\s*0|resource_exhausted|quota/i.test(msg)
  ) {
    return new GeminiNoteError(
      "This model is not available on your current API tier or rate limit was reached. Try switching to Gemini 4 Hydrogen or Gemini 3.5 Flash Lite.",
      429
    );
  }

  if (status === 503 || /503|high demand|unavailable/i.test(msg)) {
    return new GeminiNoteError(
      "Gemini servers are experiencing temporary high demand. Please wait a few seconds and try again.",
      503
    );
  }

  if (status === 403 || /403|permission_denied|permission denied/i.test(msg)) {
    return new GeminiNoteError(
      "Unable to access this video. Ensure the YouTube video is public and not age- or region-restricted.",
      403
    );
  }

  return new GeminiNoteError(
    "Failed to analyze the video. Please verify the YouTube URL and try again.",
    500
  );
}

export async function generateVideoNotesWithFallback(params: {
  apiKey: string;
  canonicalUrl: string;
  style: NoteStyle;
  preferredModel: GeminiModelId;
  metadata: VideoMetadata;
}): Promise<GenerateNotesResult> {
  const { apiKey, canonicalUrl, style, preferredModel, metadata } = params;

  const transcript = await getFormattedTranscript(canonicalUrl);
  const { systemInstruction, userPrompt } = buildPrompts(
    style,
    metadata,
    transcript
  );

  const modelsToTry: GeminiModelId[] = [
    preferredModel,
    ...MODEL_FALLBACK_CHAIN.filter((m) => m !== preferredModel),
  ];

  const ai = new GoogleGenAI({
    apiKey,
    apiVersion: "v1beta",
  });

  let lastError: unknown = null;

  for (const model of modelsToTry) {
    try {
      const input = transcript
        ? userPrompt
        : [
            { type: "text" as const, text: userPrompt },
            { type: "video" as const, uri: canonicalUrl },
          ];

      const interaction = await ai.interactions.create({
        model,
        system_instruction: systemInstruction,
        input,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: videoNotesJsonSchema as unknown as Record<string, unknown>,
        },
        store: false,
      });

      const outputText = interaction.output_text;
      if (!outputText) {
        throw new GeminiNoteError(
          "Gemini returned an empty response for this video. Make sure the video is public and try again.",
          502
        );
      }

      const parsedNotes = VideoNotesSchema.parse(JSON.parse(outputText));
      return {
        notes: parsedNotes,
        modelUsed: model,
        usedTranscript: Boolean(transcript),
      };
    } catch (err) {
      lastError = err;
      if (isRetryableModelError(err)) {
        const status = getErrorStatus(err) ?? "retryable error";
        console.warn(`Model ${model} unavailable (${status}). Trying next model...`);
        continue;
      }

      throw formatUserFriendlyError(err);
    }
  }

  throw formatUserFriendlyError(lastError);
}
