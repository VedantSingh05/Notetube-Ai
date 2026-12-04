import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  DEFAULT_GEMINI_MODEL,
  GEMINI_MODELS,
  NOTE_STYLES,
  type GeminiModelId,
} from "@/lib/note-schema";
import {
  formatUserFriendlyError,
  generateVideoNotesWithFallback,
  type VideoMetadata,
} from "@/lib/gemini-notes";
import { extractYouTubeVideoId, toCanonicalYouTubeUrl } from "@/lib/youtube";

const MODEL_IDS = GEMINI_MODELS.map((m) => m.id) as [
  GeminiModelId,
  ...GeminiModelId[],
];

const RequestBodySchema = z.object({
  url: z.string().min(1, "Please paste a YouTube video URL."),
  style: z
    .enum(["comprehensive", "executive", "tutorial", "highlights"])
    .optional()
    .default("comprehensive"),
  model: z.enum(MODEL_IDS).optional().default(DEFAULT_GEMINI_MODEL),
  apiKey: z.string().optional(),
});

async function fetchYouTubeMetadata(
  canonicalUrl: string
): Promise<VideoMetadata> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3000);
    const res = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(canonicalUrl)}&format=json`,
      { signal: controller.signal }
    );
    clearTimeout(timeout);
    if (!res.ok) return {};
    const data = (await res.json()) as VideoMetadata;
    return {
      title: typeof data.title === "string" ? data.title : undefined,
      author_name:
        typeof data.author_name === "string" ? data.author_name : undefined,
    };
  } catch {
    return {};
  }
}

export async function GET() {
  const hasServerApiKey = Boolean(process.env.GEMINI_API_KEY?.trim());
  return NextResponse.json({
    hasServerApiKey,
    models: GEMINI_MODELS,
    styles: NOTE_STYLES,
  });
}

export async function POST(req: NextRequest) {
  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const parsedRequest = RequestBodySchema.safeParse(rawBody);
  if (!parsedRequest.success) {
    return NextResponse.json(
      {
        error:
          parsedRequest.error.issues[0]?.message ?? "Invalid request payload.",
      },
      { status: 400 }
    );
  }

  const { url, style, model, apiKey } = parsedRequest.data;
  const videoId = extractYouTubeVideoId(url);
  if (!videoId) {
    return NextResponse.json(
      {
        error:
          "That doesn't look like a valid public YouTube URL. Try a youtube.com/watch?v=..., youtu.be/..., or youtube.com/shorts/... link.",
      },
      { status: 400 }
    );
  }

  const resolvedApiKey = apiKey?.trim() || process.env.GEMINI_API_KEY?.trim();
  if (!resolvedApiKey) {
    return NextResponse.json(
      {
        error:
          "No Gemini API key configured. Add GEMINI_API_KEY to .env.local or enter your API key in Settings.",
        code: "MISSING_API_KEY",
      },
      { status: 400 }
    );
  }

  const canonicalUrl = toCanonicalYouTubeUrl(videoId);
  const metadata = await fetchYouTubeMetadata(canonicalUrl);

  try {
    const result = await generateVideoNotesWithFallback({
      apiKey: resolvedApiKey,
      canonicalUrl,
      style,
      preferredModel: model,
      metadata,
    });

    return NextResponse.json({
      videoId,
      url: canonicalUrl,
      videoTitle: metadata.title,
      authorName: metadata.author_name,
      style,
      model: result.modelUsed,
      usedTranscript: result.usedTranscript,
      createdAt: new Date().toISOString(),
      notes: result.notes,
    });
  } catch (err) {
    const friendlyError = formatUserFriendlyError(err);
    return NextResponse.json(
      { error: friendlyError.message },
      { status: friendlyError.status }
    );
  }
}
