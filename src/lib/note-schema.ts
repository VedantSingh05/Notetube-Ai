import { z } from "zod";

export const NOTE_STYLES = [
  {
    id: "comprehensive",
    label: "Study Notes",
    description: "Deep structured breakdown with sections, takeaways & action items",
  },
  {
    id: "executive",
    label: "Executive Brief",
    description: "High-level synthesis focused on decisions and core insights",
  },
  {
    id: "tutorial",
    label: "How-To Guide",
    description: "Step-by-step instructions, tools mentioned, and practical workflow",
  },
  {
    id: "highlights",
    label: "Quick Highlights",
    description: "Crisp, scannable bullet points for rapid review",
  },
] as const;

export type NoteStyle = (typeof NOTE_STYLES)[number]["id"];

export const GEMINI_MODELS = [
  {
    id: "gemini-4-hydrogen",
    label: "Gemini 4 Hydrogen",
    badge: "Balanced",
    requiresPaidTier: false,
  },
  {
    id: "gemini-3.8-flash",
    label: "Gemini 3.8 Flash",
    badge: "Fast",
    requiresPaidTier: false,
  },
  {
    id: "gemini-3.5-flash-lite",
    label: "Gemini 3.5 Flash Lite",
    badge: "High Quota",
    requiresPaidTier: false,
  },
  {
    id: "gemini-4-argon",
    label: "Gemini 4 Argon",
    badge: "Fast",
    requiresPaidTier: false,
  },
  {
    id: "gemini-4-neon",
    label: "Gemini 4 Neon",
    badge: "Deep",
    requiresPaidTier: true,
  },
] as const;

export type GeminiModelId = (typeof GEMINI_MODELS)[number]["id"];

export const DEFAULT_GEMINI_MODEL: GeminiModelId = "gemini-4-hydrogen";

export const MODEL_FALLBACK_CHAIN: readonly GeminiModelId[] = [
  "gemini-4-hydrogen",
  "gemini-3.8-flash",
  "gemini-3.5-flash-lite",
];

export function getGeminiModelLabel(modelId: string): string {
  return GEMINI_MODELS.find((m) => m.id === modelId)?.label ?? modelId;
}

export const KeyPointSectionSchema = z.object({
  heading: z.string(),
  timestamp: z.string().optional().default(""),
  summary: z.string(),
  bullets: z.array(z.string()),
});

export const TakeawaySchema = z.object({
  point: z.string(),
  detail: z.string(),
});

export const ActionItemSchema = z.object({
  task: z.string(),
  priority: z.enum(["High", "Medium", "Low"]),
  rationale: z.string(),
});

export const VideoNotesSchema = z.object({
  title: z.string(),
  one_line_tldr: z.string(),
  overview: z.string(),
  topics: z.array(z.string()),
  key_points: z.array(KeyPointSectionSchema),
  key_takeaways: z.array(TakeawaySchema),
  action_items: z.array(ActionItemSchema),
});

export type VideoNotes = z.infer<typeof VideoNotesSchema>;

export interface SavedNoteRecord {
  id: string;
  videoId: string;
  url: string;
  videoTitle?: string;
  authorName?: string;
  style: NoteStyle;
  model: GeminiModelId;
  usedTranscript?: boolean;
  createdAt: string;
  notes: VideoNotes;
  checkedActionIndices?: number[];
}

/**
 * JSON Schema passed directly to Gemini Interactions API `response_format`.
 */
export const videoNotesJsonSchema = {
  type: "object",
  properties: {
    title: {
      type: "string",
      description: "Clear, descriptive title summarizing the video notes.",
    },
    one_line_tldr: {
      type: "string",
      description: "A single crisp sentence capturing the essence of the video.",
    },
    overview: {
      type: "string",
      description:
        "A cohesive 2-4 sentence overview explaining the topic, context, and main thesis.",
    },
    topics: {
      type: "array",
      items: { type: "string" },
      description: "3 to 6 concise topic tags.",
    },
    key_points: {
      type: "array",
      description: "Chronological or thematic sections covering the video's main points.",
      items: {
        type: "object",
        properties: {
          heading: { type: "string", description: "Section heading." },
          timestamp: {
            type: "string",
            description: "Approximate MM:SS timestamp where this section begins, or empty string if unclear.",
          },
          summary: {
            type: "string",
            description: "1-2 sentence summary of this section.",
          },
          bullets: {
            type: "array",
            items: { type: "string" },
            description: "Specific, concrete points, facts, or steps from this section.",
          },
        },
        required: ["heading", "timestamp", "summary", "bullets"],
      },
    },
    key_takeaways: {
      type: "array",
      description: "Most important insights or lessons learned from the video.",
      items: {
        type: "object",
        properties: {
          point: { type: "string", description: "Short headline of the takeaway." },
          detail: { type: "string", description: "Why it matters or supporting detail." },
        },
        required: ["point", "detail"],
      },
    },
    action_items: {
      type: "array",
      description: "Practical, actionable next steps or exercises based on the video.",
      items: {
        type: "object",
        properties: {
          task: { type: "string", description: "Clear, actionable task." },
          priority: {
            type: "string",
            enum: ["High", "Medium", "Low"],
            description: "Suggested priority level.",
          },
          rationale: {
            type: "string",
            description: "Brief explanation of why this action helps.",
          },
        },
        required: ["task", "priority", "rationale"],
      },
    },
  },
  required: [
    "title",
    "one_line_tldr",
    "overview",
    "topics",
    "key_points",
    "key_takeaways",
    "action_items",
  ],
} as const;

export function notesToMarkdown(
  notes: VideoNotes,
  meta: {
    url: string;
    style: string;
    model: string;
    usedTranscript?: boolean;
    createdAt: string;
  }
): string {
  const lines: string[] = [];

  lines.push(`# ${notes.title}`);
  lines.push("");
  lines.push(`> **TL;DR:** ${notes.one_line_tldr}`);
  lines.push("");
  lines.push(`- **Source:** ${meta.url}`);
  lines.push(`- **Style:** ${meta.style}`);
  lines.push(`- **Model:** ${getGeminiModelLabel(meta.model)}`);
  if (meta.usedTranscript !== undefined) {
    lines.push(
      `- **Mode:** ${meta.usedTranscript ? "Transcript Mode" : "Direct Video Mode"}`
    );
  }
  lines.push(`- **Generated:** ${new Date(meta.createdAt).toLocaleString()}`);
  if (notes.topics.length > 0) {
    lines.push(`- **Topics:** ${notes.topics.map((t) => `\`${t}\``).join(" ")}`);
  }
  lines.push("");
  lines.push("## Overview");
  lines.push("");
  lines.push(notes.overview);
  lines.push("");

  if (notes.key_points.length > 0) {
    lines.push("## Key Points");
    lines.push("");
    for (const section of notes.key_points) {
      const ts = section.timestamp ? ` (${section.timestamp})` : "";
      lines.push(`### ${section.heading}${ts}`);
      lines.push("");
      lines.push(section.summary);
      lines.push("");
      for (const bullet of section.bullets) {
        lines.push(`- ${bullet}`);
      }
      lines.push("");
    }
  }

  if (notes.key_takeaways.length > 0) {
    lines.push("## Key Takeaways");
    lines.push("");
    for (const item of notes.key_takeaways) {
      lines.push(`- **${item.point}** — ${item.detail}`);
    }
    lines.push("");
  }

  if (notes.action_items.length > 0) {
    lines.push("## Action Items");
    lines.push("");
    for (const action of notes.action_items) {
      lines.push(`- [ ] **[${action.priority}]** ${action.task} — _${action.rationale}_`);
    }
    lines.push("");
  }

  return lines.join("\n");
}
